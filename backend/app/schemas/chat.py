from pydantic import BaseModel, Field


class ChatStreamRequest(BaseModel):
    conversation_id: str | None = None
    message: str = Field(..., min_length=1)
