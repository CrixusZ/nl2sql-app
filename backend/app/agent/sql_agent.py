"""SQL Agent (LangChain create_agent + SQLDatabaseToolkit)."""

from __future__ import annotations

import re
from pathlib import Path

from langchain.agents import create_agent
from langchain_community.agent_toolkits import SQLDatabaseToolkit
from langchain_community.tools.sql_database.tool import QuerySQLDatabaseTool
from langchain_community.utilities import SQLDatabase

from app.agent.llm_factory import get_chat_model
from app.agent.prompts import build_sql_agent_system_prompt

BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent

_readonly_guard = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|PRAGMA|REPLACE|TRUNCATE)\b",
    re.IGNORECASE,
)

_sql_agent = None


def business_sqlite_uri() -> str:
    from app.config import settings

    p = Path(settings.BUSINESS_DATABASE_PATH)
    if not p.is_absolute():
        p = BACKEND_ROOT / p
    return f"sqlite:///{p.as_posix()}"


def assert_readonly_sql(query: str) -> None:
    q = (query or "").strip()
    if not q:
        raise ValueError("Empty SQL")
    if _readonly_guard.search(q):
        raise ValueError("Forbidden statement: only SELECT/WITH (read-only) queries are allowed.")
    head = q.lstrip(" \t\r\n(").upper()
    if not (head.startswith("SELECT") or head.startswith("WITH")):
        raise ValueError("Query must start with SELECT or WITH.")


class ReadOnlyQuerySQLDatabaseTool(QuerySQLDatabaseTool):
    """Same as QuerySQLDatabaseTool but rejects non read-only SQL before execution."""

    def _run(self, query: str, run_manager=None):
        assert_readonly_sql(query)
        return super()._run(query, run_manager)


def build_sql_agent(*, top_k: int = 50):
    llm = get_chat_model()
    db = SQLDatabase.from_uri(business_sqlite_uri())
    toolkit = SQLDatabaseToolkit(db=db, llm=llm)
    tools = []
    for t in toolkit.get_tools():
        if t.name == "sql_db_query":
            tools.append(ReadOnlyQuerySQLDatabaseTool(db=db))
        else:
            tools.append(t)
    system_prompt = build_sql_agent_system_prompt(db.dialect, top_k=top_k)
    return create_agent(llm, tools, system_prompt=system_prompt)


def get_sql_agent(*, top_k: int = 50):
    global _sql_agent
    if _sql_agent is None:
        _sql_agent = build_sql_agent(top_k=top_k)
    return _sql_agent


def reset_sql_agent_cache() -> None:
    global _sql_agent
    _sql_agent = None
