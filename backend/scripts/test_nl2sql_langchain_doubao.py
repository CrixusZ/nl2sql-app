"""
实测：LangChain NL2SQL 组件 + 火山方舟豆包（OpenAI 兼容 ChatOpenAI）。

目的：固定「实际参数接口」—— Chat 模型入参、SQLDatabaseToolkit 工具名/入参结构、
create_agent 流式步骤里 AIMessage / ToolMessage 的字段形状（便于对接 SSE）。

前置：
  - backend/.env 中配置 DOUBAO_API_KEY、DOUBAO_BASE_URL；
    **model 建议使用 DOUBAO_ENDPOINT_ID / ARK_ENDPOINT_ID（ep-...）**。
  - 业务库：默认 backend/data/ecommerce.db，可先执行：
      python -m app.db.seed_ecommerce

运行（在 backend 目录）：
  .venv\\Scripts\\python scripts\\test_nl2sql_langchain_doubao.py
  .venv\\Scripts\\python scripts\\test_nl2sql_langchain_doubao.py --schemas-only

`--schemas-only`：不调用大模型、不需 API Key，只输出 ChatOpenAI 建议参数模板 + SQLDatabase + 各工具 JSON Schema。

可选环境变量：
  SQLITE_URI          覆盖 SQLite 连接串（默认由 BUSINESS_DATABASE_PATH 构造）
  NL2SQL_TEST_QUERY   覆盖默认自然语言问题
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

# backend 根目录即脚本上级上级
BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from dotenv import load_dotenv

load_dotenv(BACKEND_ROOT / ".env")

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

def _print_section(title: str) -> None:
    print(f"\n{'=' * 72}\n{title}\n{'=' * 72}")


def _msg_public_dict(msg: Any) -> dict[str, Any]:
    """尽量把 LangChain Message 转成可 JSON 的字典（不同版本字段略差）。"""
    out: dict[str, Any] = {"type": msg.__class__.__name__}
    for key in (
        "content",
        "name",
        "tool_call_id",
        "tool_calls",
        "id",
        "additional_kwargs",
        "response_metadata",
    ):
        if hasattr(msg, key):
            out[key] = getattr(msg, key)
    return out


def _tool_input_signature(tool: Any) -> dict[str, Any]:
    sig: dict[str, Any] = {"name": getattr(tool, "name", None), "description": getattr(tool, "description", None)}
    schema = getattr(tool, "args_schema", None)
    if schema is not None:
        if hasattr(schema, "model_json_schema"):
            sig["args_json_schema"] = schema.model_json_schema()
        elif hasattr(schema, "schema"):
            sig["args_json_schema"] = schema.schema()
    return sig


def main() -> None:
    parser = argparse.ArgumentParser(description="NL2SQL LangChain + Doubao integration probe")
    parser.add_argument(
        "--schemas-only",
        action="store_true",
        help="Only dump DB + tool JSON schemas (no LLM / no API key).",
    )
    args = parser.parse_args()

    base_url = os.environ.get("DOUBAO_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3").rstrip("/")
    model_name = (
        os.environ.get("ARK_ENDPOINT_ID")
        or os.environ.get("DOUBAO_ENDPOINT_ID")
        or os.environ.get("DOUBAO_MODEL", "doubao-seed-2.0-pro")
    )

    api_key = os.environ.get("DOUBAO_API_KEY", "").strip()
    if not args.schemas_only and not api_key:
        raise SystemExit(
            "请设置环境变量 DOUBAO_API_KEY（或写入 backend/.env）。\n"
            "若只需查看工具入参定义，可运行: python scripts/test_nl2sql_langchain_doubao.py --schemas-only"
        )

    raw_db = os.environ.get("BUSINESS_DATABASE_PATH", str(BACKEND_ROOT / "data" / "ecommerce.db"))
    db_path = Path(raw_db)
    if not db_path.is_absolute():
        db_path = (BACKEND_ROOT / db_path).resolve()
    sqlite_uri = os.environ.get("SQLITE_URI")
    if not sqlite_uri:
        if not db_path.is_file():
            raise SystemExit(
                f"找不到业务库文件: {db_path}\n请先执行: python -m app.db.seed_ecommerce\n"
                "或设置 SQLITE_URI / BUSINESS_DATABASE_PATH"
            )
        sqlite_uri = f"sqlite:///{db_path.as_posix()}"

    test_question = os.environ.get(
        "NL2SQL_TEST_QUERY",
        "How many tables are in the database? List their names.",
    )

    from langchain_community.agent_toolkits import SQLDatabaseToolkit
    from langchain_community.utilities import SQLDatabase
    from langchain_openai import ChatOpenAI

    _print_section("1) ChatOpenAI（方舟 OpenAI 兼容）建议构造参数")
    print(
        json.dumps(
            {
                "class": "ChatOpenAI",
                "constructor_kwargs": {
                    "model": "<Ark 推理接入点 ID ep-... 或 DOUBAO_MODEL>",
                    "api_key": "<DOUBAO_API_KEY>",
                    "base_url": base_url,
                    "temperature": 0,
                    "max_tokens": 2048,
                },
                "resolved_model": model_name,
                "api_key_set": bool(api_key) if not args.schemas_only else False,
                "note": "须使用支持 tool_calls 的聊天模型；方舟侧见 Phase 3 开发规范。",
            },
            ensure_ascii=False,
            indent=2,
        )
    )

    if args.schemas_only:
        from langchain_core.language_models.fake_chat_models import FakeListChatModel

        llm = FakeListChatModel(responses=["_unused_"])
    else:
        llm = ChatOpenAI(
            model=model_name,
            api_key=api_key,
            base_url=base_url,
            temperature=0,
            max_tokens=2048,
        )

    _print_section("2) SQLDatabase 连接")
    db = SQLDatabase.from_uri(sqlite_uri)
    print(
        json.dumps(
            {
                "uri_prefix": sqlite_uri.split("///")[0] + "///" + sqlite_uri.split("///")[-1][:40] + "...",
                "dialect": db.dialect,
                "usable_tables": db.get_usable_table_names()[:20],
                "table_count": len(db.get_usable_table_names()),
            },
            ensure_ascii=False,
            indent=2,
        )
    )

    _print_section("3) SQLDatabaseToolkit.get_tools() — 工具名与 JSON Schema（模型 function call 的入参约束）")
    toolkit = SQLDatabaseToolkit(db=db, llm=llm)
    tools = toolkit.get_tools()
    for i, t in enumerate(tools):
        print(f"\n--- tool[{i}] ---")
        print(json.dumps(_tool_input_signature(t), ensure_ascii=False, indent=2))

    _print_section("4) create_agent + stream — 每步最后一条消息的「实际字段」")
    if args.schemas_only:
        print("已跳过（未使用 --schemas-only 时才会调用豆包并跑 Agent 流）。")
        _print_section("完成（schemas-only）")
        return

    from langchain.agents import create_agent
    system_prompt = f"""You are an agent that answers questions by querying a {db.dialect} database.
Rules:
- Start by listing tables if needed, then inspect schema, then query.
- Use only SELECT; do not INSERT/UPDATE/DELETE/DROP.
- Limit result rows to at most 10 unless user asks otherwise.
- After getting data, answer concisely in the same language as the user when possible.
"""

    agent = create_agent(
        llm,
        tools,
        system_prompt=system_prompt,
    )

    print("User question:", test_question)
    stream_cfg = {"stream_mode": "values"}
    # 部分版本接受 dict 首参
    step_i = 0
    try:
        stream_iter = agent.stream({"messages": [{"role": "user", "content": test_question}]}, **stream_cfg)
    except TypeError:
        stream_iter = agent.stream({"messages": [{"role": "user", "content": test_question}]}, stream_mode="values")

    for step in stream_iter:
        step_i += 1
        msgs = step.get("messages") if isinstance(step, dict) else None
        if not msgs:
            _print_section(f"Step {step_i} (raw keys: {list(step.keys()) if isinstance(step, dict) else type(step)})")
            continue
        last = msgs[-1]
        _print_section(f"Step {step_i} — last message: {last.__class__.__name__}")
        printable = _msg_public_dict(last)
        print(json.dumps(printable, ensure_ascii=False, indent=2, default=str))

    _print_section("完成")
    print("若 tool_calls 中 name / args 与方舟原始 API 一致，则 LangChain 已代为解析 arguments。")


if __name__ == "__main__":
    main()
