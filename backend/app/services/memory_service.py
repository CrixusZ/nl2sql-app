"""Load recent messages from app DB as LangChain chat messages (Phase 3 memory)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Message
from langchain_core.messages import AIMessage, HumanMessage


async def load_langchain_history(
    db: AsyncSession,
    conversation_id: str,
    *,
    max_messages: int = 20,
) -> list:
    """Return up to `max_messages` recent HumanMessage / AIMessage, ascending by time.

    Skips any rows with unexpected roles. Tool calls are not replayed — only prior
    user text and assistant natural-language replies (already stored in `content`).
    """
    q = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
    )
    r = await db.execute(q)
    rows = list(r.scalars().all())
    tail = rows[-max_messages:] if len(rows) > max_messages else rows

    out: list = []
    for m in tail:
        if m.role == "user":
            out.append(HumanMessage(content=m.content))
        elif m.role == "assistant":
            out.append(AIMessage(content=m.content))
    return out
