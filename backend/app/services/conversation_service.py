from datetime import datetime
from uuid import uuid4

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Conversation, Message
from app.schemas.conversation import ConversationCreate, ConversationPatch


class ConversationService:
    def __init__(self, db: AsyncSession):
        self._db = db

    async def create(self, body: ConversationCreate | None = None) -> Conversation:
        conv = Conversation(
            id=str(uuid4()),
            title=(body.title if body and body.title else "新对话"),
        )
        self._db.add(conv)
        await self._db.flush()
        return conv

    async def list_active(self, limit: int = 100) -> list[Conversation]:
        q = (
            select(Conversation)
            .where(Conversation.is_deleted.is_(False))
            .order_by(Conversation.updated_at.desc())
            .limit(limit)
        )
        r = await self._db.execute(q)
        return list(r.scalars().all())

    async def get_with_messages(self, conversation_id: str) -> Conversation | None:
        q = (
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(
                Conversation.id == conversation_id,
                Conversation.is_deleted.is_(False),
            )
        )
        r = await self._db.execute(q)
        return r.scalar_one_or_none()

    async def patch(self, conversation_id: str, body: ConversationPatch) -> Conversation | None:
        conv = await self._db.get(Conversation, conversation_id)
        if not conv or conv.is_deleted:
            return None
        if body.title is not None:
            conv.title = body.title
        conv.updated_at = datetime.utcnow()
        await self._db.flush()
        return conv

    async def soft_delete(self, conversation_id: str) -> bool:
        q = (
            update(Conversation)
            .where(Conversation.id == conversation_id)
            .values(is_deleted=True, updated_at=datetime.utcnow())
        )
        r = await self._db.execute(q)
        return r.rowcount > 0

    async def add_message(
        self,
        conversation_id: str,
        *,
        role: str,
        content: str,
        sql_query: str | None = None,
        query_result: str | None = None,
        chart_config: str | None = None,
    ) -> Message:
        msg = Message(
            id=str(uuid4()),
            conversation_id=conversation_id,
            role=role,
            content=content,
            sql_query=sql_query,
            query_result=query_result,
            chart_config=chart_config,
        )
        self._db.add(msg)
        conv = await self._db.get(Conversation, conversation_id)
        if conv:
            conv.updated_at = datetime.utcnow()
        await self._db.flush()
        return msg
