from datetime import datetime

from pydantic import BaseModel, Field


class MessageOut(BaseModel):
    id: str
    role: str
    content: str
    sql_query: str | None = None
    query_result: str | None = None
    chart_config: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=255)


class ConversationPatch(BaseModel):
    title: str | None = Field(default=None, max_length=255)


class ConversationWithMessages(BaseModel):
    id: str
    title: str
    summary: str | None
    created_at: datetime
    updated_at: datetime
    messages: list[MessageOut] = []

    model_config = {"from_attributes": True}


class ConversationListItem(BaseModel):
    id: str
    title: str
    updated_at: datetime

    model_config = {"from_attributes": True}
