"""Chat model for Ark / OpenAI-compatible Doubao endpoints."""

from langchain_openai import ChatOpenAI

from app.config import settings


def get_chat_model(*, temperature: float = 0.0, max_tokens: int = 4096) -> ChatOpenAI:
    if not settings.DOUBAO_API_KEY.strip():
        raise RuntimeError("DOUBAO_API_KEY is not set")
    return ChatOpenAI(
        model=settings.doubao_inference_model,
        api_key=settings.DOUBAO_API_KEY,
        base_url=settings.DOUBAO_BASE_URL.rstrip("/"),
        temperature=temperature,
        max_tokens=max_tokens,
    )
