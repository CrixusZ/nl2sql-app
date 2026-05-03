"""Heuristic ECharts option from tabular SQL results."""

from __future__ import annotations

import ast
import json
import re
from typing import Any


def parse_sql_tool_output(raw: str) -> tuple[list[str], list[list[Any]]] | None:
    """Parse langchain_community SQLDatabase string output into columns + rows."""
    text = raw.strip()
    if not text or text.lower().startswith("error"):
        return None
    try:
        data = ast.literal_eval(text)
    except (SyntaxError, ValueError, MemoryError):
        return None
    if not isinstance(data, (list, tuple)) or not data:
        return None
    first = data[0]
    if isinstance(first, tuple):
        width = len(first)
        cols = [f"col_{i}" for i in range(width)]
        rows = [list(row) if isinstance(row, tuple) else row for row in data]
        return cols, rows
    if isinstance(first, dict):
        cols = list(first.keys())
        rows = []
        for item in data:
            if isinstance(item, dict):
                rows.append([item.get(c) for c in cols])
        return cols, rows
    return None


def _first_numeric_column_index(cols: list[str], rows: list[list[Any]]) -> int | None:
    for j, _ in enumerate(cols):
        ok = False
        for r in rows[:20]:
            if j >= len(r):
                continue
            v = r[j]
            if v is None:
                continue
            if isinstance(v, (int, float)):
                ok = True
                break
            if isinstance(v, str) and re.fullmatch(r"-?\d+(\.\d+)?", v.strip()):
                ok = True
                break
        if ok:
            return j
    return None


def build_chart_config(
    *,
    columns: list[str],
    rows: list[list[Any]],
    title: str,
) -> dict[str, Any]:
    """Pick a simple bar/line/pie option when heuristics match; else table-oriented title."""
    if not columns or not rows:
        return {"chart_type": "bar", "option": {"title": {"text": title}, "series": []}}

    x_idx = 0
    num_idx = _first_numeric_column_index(columns, rows)
    if num_idx is None or num_idx == x_idx:
        return {
            "chart_type": "table",
            "option": {
                "title": {"text": title},
                "dataset": {"dimensions": columns, "source": [columns] + rows},
            },
        }

    categories = []
    values = []
    for r in rows:
        if len(r) <= max(x_idx, num_idx):
            continue
        categories.append(str(r[x_idx]))
        v = r[num_idx]
        if isinstance(v, (int, float)):
            values.append(v)
        else:
            try:
                values.append(float(v))
            except (TypeError, ValueError):
                values.append(0)

    if len(set(categories)) <= 6 and len(rows) <= 12:
        return {
            "chart_type": "pie",
            "option": {
                "title": {"text": title},
                "tooltip": {"trigger": "item"},
                "series": [
                    {
                        "type": "pie",
                        "radius": "65%",
                        "data": [{"name": str(categories[i]), "value": values[i]} for i in range(len(values))],
                    }
                ],
            },
        }

    return {
        "chart_type": "bar",
        "option": {
            "title": {"text": title},
            "tooltip": {"trigger": "axis"},
            "xAxis": {"type": "category", "data": categories},
            "yAxis": {"type": "value", "name": columns[num_idx]},
            "series": [{"type": "bar", "data": values, "name": columns[num_idx]}],
        },
    }


def rows_to_query_result_json(columns: list[str], rows: list[list[Any]]) -> str:
    return json.dumps({"columns": columns, "rows": rows}, ensure_ascii=False)
