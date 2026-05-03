"""Read-only introspection of the business SQLite DB (NL2SQL 元数据)."""

from __future__ import annotations

import asyncio
import re
import sqlite3
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.agent.sql_agent import BACKEND_ROOT
from app.config import settings

router = APIRouter(prefix="/database", tags=["Database"])


def _resolved_db_path() -> Path:
    p = Path(settings.BUSINESS_DATABASE_PATH)
    if not p.is_absolute():
        p = BACKEND_ROOT / p
    return p.resolve()


def _sync_list_tables() -> list[str]:
    path = _resolved_db_path()
    if not path.is_file():
        return []
    uri = path.as_uri() + "?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    try:
        cur = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
        return [r[0] for r in cur.fetchall()]
    finally:
        conn.close()


def _sync_table_detail(name: str) -> tuple[str | None, str]:
    path = _resolved_db_path()
    if not path.is_file():
        return None, ""
    safe = name.replace('"', "")
    uri = path.as_uri() + "?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    try:
        row = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name = ?",
            (safe,),
        ).fetchone()
        ddl = row[0] if row else None
        info_cur = conn.execute(f'PRAGMA table_info("{safe}")')
        lines = []
        for _cid, cname, ctype, notnull, default, pk in info_cur.fetchall():
            lines.append(f"{cname} {ctype or ''} pk={pk} notnull={notnull} default={default}")
        outline = "\n".join(lines) if lines else ""
        return ddl, outline
    finally:
        conn.close()


class TableListResponse(BaseModel):
    tables: list[str]


class TableDetailResponse(BaseModel):
    name: str
    ddl: str | None = None
    columns: str | None = None


@router.get("/tables", response_model=TableListResponse)
async def list_tables():
    tables = await asyncio.to_thread(_sync_list_tables)
    return TableListResponse(tables=tables)


@router.get("/tables/{name}", response_model=TableDetailResponse)
async def get_table(name: str):
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
        raise HTTPException(status_code=400, detail="Invalid table name")
    ddl, outline = await asyncio.to_thread(_sync_table_detail, name)
    if ddl is None and not outline:
        raise HTTPException(status_code=404, detail="Table not found")
    return TableDetailResponse(name=name, ddl=ddl, columns=outline or None)
