import asyncio
import json

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.agent.chart_advisor import (
    build_chart_config,
    parse_sql_tool_output,
    rows_to_query_result_json,
)
from app.agent.sql_agent import get_sql_agent
from app.config import settings
from app.db.session import async_session_factory
from app.schemas import ChatStreamRequest, ConversationCreate
from app.services.conversation_service import ConversationService
from app.services.memory_service import load_langchain_history

router = APIRouter(prefix="/chat", tags=["Chat"])


def _d(obj: dict) -> str:
    return json.dumps(obj, ensure_ascii=False)


def _next_agent_step(stream_iter):
    try:
        return next(stream_iter)
    except StopIteration:
        return None


def _extract_text_from_ai_message(m) -> str:
    content = getattr(m, "content", "") or ""
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict) and block.get("type") == "text":
                parts.append(str(block.get("text", "")))
            else:
                parts.append(str(block))
        content = "".join(parts)
    if isinstance(content, str) and content.strip():
        return content.strip()
    return ""


def _final_assistant_text(messages: list) -> str:
    """优先「无 tool_calls 且有正文」的最终回复；否则取最近一条带正文的 AIMessage。"""
    last_plain: str | None = None
    last_any: str | None = None
    for m in reversed(messages or []):
        if m.__class__.__name__ != "AIMessage":
            continue
        tcs = getattr(m, "tool_calls", None) or []
        text = _extract_text_from_ai_message(m)
        if not text:
            continue
        if last_any is None:
            last_any = text
        if not tcs:
            last_plain = text
            break
    return (last_plain or last_any or "").strip()


def _sql_from_tool_call(tc) -> str | None:
    """LangChain 1.x tool_calls 项: dict 含 name / args。"""
    if isinstance(tc, dict):
        name = tc.get("name")
        args = tc.get("args") or {}
    else:
        name = getattr(tc, "name", None)
        args = getattr(tc, "args", None) or {}
    if name != "sql_db_query":
        return None
    if isinstance(args, dict):
        return args.get("query")
    return None


def _chunk_text(text: str, size: int = 32) -> list[str]:
    return [text[i : i + size] for i in range(0, len(text), size)] if text else []


@router.post("/stream")
async def chat_stream(request: ChatStreamRequest, req: Request):
    conv_id_out: dict[str, str | None] = {"id": request.conversation_id}

    async def generate():
        try:
            # 先落库用户消息再验 Key，否则前端刷新 / GET 会得到 messages: []
            conversation_id = request.conversation_id
            async with async_session_factory() as db:
                svc = ConversationService(db)
                if not conversation_id:
                    conv = await svc.create(ConversationCreate(title=request.message[:30]))
                    conversation_id = conv.id
                conv_id_out["id"] = conversation_id
                await svc.add_message(conversation_id, role="user", content=request.message)
                conv = await svc.get_with_messages(conversation_id)
                if conv and len(conv.messages) == 1:
                    s = request.message.strip()
                    if s:
                        conv.title = s[:40] + ("…" if len(s) > 40 else "")
                await db.commit()

            if not settings.DOUBAO_API_KEY.strip():
                err_msg = "DOUBAO_API_KEY 未配置，无法在服务端调用豆包。"
                yield f"event: error\ndata: {_d({'message': err_msg})}\n\n"
                async with async_session_factory() as db:
                    svc = ConversationService(db)
                    await svc.add_message(
                        conversation_id,
                        role="assistant",
                        content=f"**错误**：{err_msg}",
                    )
                    await db.commit()
                yield f"event: done\ndata: {_d({'conversation_id': conversation_id})}\n\n"
                return

            async with async_session_factory() as db:
                history = await load_langchain_history(db, conversation_id, max_messages=20)

            yield f"event: thinking\ndata: {_d({'step': '已载入会话记忆，正在调用 SQL Agent…'})}\n\n"
            if await req.is_disconnected():
                return

            agent = get_sql_agent(top_k=50)
            stream_iter = iter(agent.stream({"messages": history}, stream_mode="values"))

            state_messages: list = []
            last_sql: str | None = None
            last_tabular: tuple[list[str], list] | None = None
            step_no = 0
            stream_error_msg: str | None = None

            while True:
                try:
                    step = await asyncio.to_thread(_next_agent_step, stream_iter)
                except Exception as e:
                    stream_error_msg = str(e)
                    yield f"event: error\ndata: {_d({'message': stream_error_msg})}\n\n"
                    break
                if step is None:
                    break
                if await req.is_disconnected():
                    return
                if isinstance(step, dict) and step.get("messages") is not None:
                    state_messages = step["messages"]
                msgs = step.get("messages", []) if isinstance(step, dict) else []
                if not msgs:
                    continue
                last = msgs[-1]
                cls_name = last.__class__.__name__
                step_no += 1

                if cls_name == "AIMessage":
                    yield f"event: thinking\ndata: {_d({'step': f'模型推理第 {step_no} 步（规划或总结）'})}\n\n"
                    for tc in getattr(last, "tool_calls", None) or []:
                        sql = _sql_from_tool_call(tc)
                        if sql:
                            last_sql = sql
                            yield f"event: sql\ndata: {_d({'query': sql})}\n\n"
                elif cls_name == "ToolMessage":
                    tool_name = getattr(last, "name", None) or ""
                    raw = getattr(last, "content", "")
                    is_query_result = tool_name == "sql_db_query"
                    if (
                        not is_query_result
                        and isinstance(raw, str)
                        and raw.strip().startswith("[")
                    ):
                        is_query_result = parse_sql_tool_output(raw) is not None
                    if is_query_result and isinstance(raw, str):
                        tab = parse_sql_tool_output(raw)
                        if tab:
                            last_tabular = tab
                            cols, rows = tab
                            yield f"event: data\ndata: {_d({'columns': cols, 'rows': rows[:50]})}\n\n"
                        elif raw.strip().lower().startswith("error"):
                            yield f"event: thinking\ndata: {_d({'step': f'数据库返回: {raw[:200]}'})}\n\n"

            final_answer = _final_assistant_text(state_messages)
            if not final_answer and last_tabular:
                final_answer = "查询已完成，结果见上方数据表与图表。"
            if not final_answer and stream_error_msg:
                final_answer = f"**模型或网关错误**：{stream_error_msg}"
                err_l = stream_error_msg.lower()
                if "404" in stream_error_msg and ("endpoint" in err_l or "model" in err_l):
                    final_answer += (
                        " — 请打开火山方舟控制台，将「推理接入点」ID（`ep-…`）写入 `.env` 的 `ARK_ENDPOINT_ID` 或 "
                        "`DOUBAO_ENDPOINT_ID`；OpenAPI 的 `model` 字段一般**不能**再填展示名称（如 doubao-seed-xxx）。"
                    )
            if not final_answer:
                u = request.message.strip()
                if any(
                    k in u
                    for k in (
                        "你好",
                        "您好",
                        "你是谁",
                        "你是？",
                        "你是?",
                        "干什么",
                        "做什么",
                        "介绍一下",
                    )
                ):
                    final_answer = (
                        "我是数据分析助手，接入了示例电商库，可以把你的问题转成只读 SQL 并展示表格与图表。"
                        "你可以问：各订单状态的订单数量、销售额靠前的品类或商品等。"
                    )
                else:
                    final_answer = "未能生成文本回答；请检查问题或与数据库是否匹配。"

            for piece in _chunk_text(final_answer, 36):
                if await req.is_disconnected():
                    return
                yield f"event: text\ndata: {_d({'content': piece})}\n\n"

            chart_json_str = None
            if last_tabular:
                cols, rows = last_tabular
                chart = build_chart_config(
                    columns=cols,
                    rows=rows,
                    title=(request.message.strip()[:48] or "查询结果"),
                )
                chart_json_str = json.dumps(chart, ensure_ascii=False)
                yield f"event: chart\ndata: {chart_json_str}\n\n"

            async with async_session_factory() as db:
                svc = ConversationService(db)
                qres = None
                if last_tabular:
                    cols, rows = last_tabular
                    qres = rows_to_query_result_json(cols, rows[:50])
                await svc.add_message(
                    conversation_id,
                    role="assistant",
                    content=final_answer,
                    sql_query=last_sql,
                    query_result=qres,
                    chart_config=chart_json_str,
                )
                await db.commit()

            yield f"event: done\ndata: {_d({'conversation_id': conversation_id})}\n\n"
        except Exception as e:
            yield f"event: error\ndata: {_d({'message': str(e)})}\n\n"
            yield f"event: done\ndata: {_d({'conversation_id': conv_id_out['id']})}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
