from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing_extensions import Self

_BACKEND_ROOT = Path(__file__).resolve().parent.parent


def _normalize_sqlite_url(url: str, root: Path) -> str:
    """把 ./data/app.db 等相对路径钉到 backend 根目录，避免在其他 cwd 下启动时读到错误/空库。"""
    if not url.startswith("sqlite+"):
        return url
    sep = ":///"
    if sep not in url:
        return url
    prefix, _, path_part = url.partition(sep)
    path_part = path_part.strip()
    if not path_part:
        return url
    raw = Path(path_part)
    resolved = raw.resolve() if raw.is_absolute() else (root / path_part).resolve()
    return f"{prefix}:///{resolved.as_posix()}"


def _resolve_under_root(path_s: str, root: Path) -> str:
    p = Path(path_s.strip())
    resolved = p.resolve() if p.is_absolute() else (root / path_s).resolve()
    return str(resolved)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "NL2SQL API"
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = False

    DATABASE_URL: str = "sqlite+aiosqlite:///./data/app.db"
    BUSINESS_DATABASE_PATH: str = str(_BACKEND_ROOT / "data" / "ecommerce.db")

    DOUBAO_API_KEY: str = ""
    DOUBAO_BASE_URL: str = "https://ark.cn-beijing.volces.com/api/v3"
    DOUBAO_MODEL: str = "doubao-seed-2-0-pro-260215"
    """Ark 控制台推理接入点 ID（推荐 `ep-...`）；与 ARK_ENDPOINT_ID 二选一。"""
    DOUBAO_ENDPOINT_ID: str = ""
    ARK_ENDPOINT_ID: str = ""

    @model_validator(mode="after")
    def _resolve_paths_from_backend_root(self) -> Self:
        """相对路径相对 backend 根目录解析；不 return 新实例以满足 pydantic-settings。"""
        resolved_db = _normalize_sqlite_url(self.DATABASE_URL, _BACKEND_ROOT)
        resolved_biz = _resolve_under_root(self.BUSINESS_DATABASE_PATH, _BACKEND_ROOT)
        object.__setattr__(self, "DATABASE_URL", resolved_db)
        object.__setattr__(self, "BUSINESS_DATABASE_PATH", resolved_biz)
        return self

    @property
    def doubao_inference_model(self) -> str:
        """传给 ChatOpenAI / 方舟 `model` 字段的值（接入点 ID 优先）。"""
        for v in (self.ARK_ENDPOINT_ID, self.DOUBAO_ENDPOINT_ID, self.DOUBAO_MODEL):
            if v and str(v).strip():
                return str(v).strip()
        return self.DOUBAO_MODEL


settings = Settings()
