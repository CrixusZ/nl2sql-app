from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.schemas import (
    ConversationCreate,
    ConversationListItem,
    ConversationPatch,
    ConversationWithMessages,
)
from app.services import ConversationService

router = APIRouter(prefix="/conversations", tags=["Conversations"])


@router.get("", response_model=list[ConversationListItem])
async def list_conversations(db: AsyncSession = Depends(get_db)):
    svc = ConversationService(db)
    rows = await svc.list_active()
    return rows


@router.post("", response_model=ConversationWithMessages)
async def create_conversation(
    body: ConversationCreate | None = None, db: AsyncSession = Depends(get_db)
):
    svc = ConversationService(db)
    conv = await svc.create(body or ConversationCreate())
    full = await svc.get_with_messages(conv.id)
    return full


@router.get("/{conversation_id}", response_model=ConversationWithMessages)
async def get_conversation(conversation_id: str, db: AsyncSession = Depends(get_db)):
    svc = ConversationService(db)
    conv = await svc.get_with_messages(conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conv


@router.patch("/{conversation_id}", response_model=ConversationWithMessages)
async def patch_conversation(
    conversation_id: str, body: ConversationPatch, db: AsyncSession = Depends(get_db)
):
    svc = ConversationService(db)
    conv = await svc.patch(conversation_id, body)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    full = await svc.get_with_messages(conversation_id)
    return full


@router.delete("/{conversation_id}", status_code=204)
async def delete_conversation(conversation_id: str, db: AsyncSession = Depends(get_db)):
    svc = ConversationService(db)
    ok = await svc.soft_delete(conversation_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return None
