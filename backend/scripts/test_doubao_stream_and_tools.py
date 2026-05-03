"""
Manual test: Doubao (Volcengine Ark) OpenAI-compatible API — streaming chunks + tool calls.

Prints JSON / SSE chunks so you can inspect stream ``delta`` keys and tool-call fields
(``tool_calls``, ``function.name``, ``function.arguments``, etc.).

Ark often expects the **inference endpoint ID** from the console (usually ``ep-...``)
as the ``model`` field — not only the marketing name "Doubao-Seed-2.0-pro". If you see
``InvalidEndpointOrModel.NotFound``, set env ``ARK_ENDPOINT_ID`` or ``DOUBAO_ENDPOINT_ID``.

Security: set ``DOUBAO_API_KEY`` in the environment; remove the inline default after testing.
"""
from __future__ import annotations

import json
import os
import sys
from typing import Any

import httpx

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

# ---------------------------------------------------------------------------
# Config (env overrides inline defaults)
# ---------------------------------------------------------------------------
_DEFAULT_KEY = "c663ca54-b02d-47ea-a627-2d9b8c78a521"
API_KEY = os.environ.get("DOUBAO_API_KEY", _DEFAULT_KEY)

BASE_URL = os.environ.get("DOUBAO_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3").rstrip(
    "/"
)
# Prefer endpoint id for Ark; fallback to model name (may 404 if account has no such endpoint).
MODEL = (
    os.environ.get("ARK_ENDPOINT_ID")
    or os.environ.get("DOUBAO_ENDPOINT_ID")
    or os.environ.get("DOUBAO_MODEL", "doubao-seed-2.0-pro")
)

CHAT_URL = f"{BASE_URL}/chat/completions"

TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_weather",
            "description": "Get current weather for a city.",
            "parameters": {
                "type": "object",
                "properties": {
                    "city": {"type": "string", "description": "City name in English"},
                    "unit": {
                        "type": "string",
                        "enum": ["celsius", "fahrenheit"],
                    },
                },
                "required": ["city"],
            },
        },
    }
]


def _headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
    }


def print_json(title: str, obj: Any) -> None:
    print(f"\n{'=' * 60}\n{title}\n{'=' * 60}")
    print(json.dumps(obj, ensure_ascii=False, indent=2))


def test_stream() -> None:
    """Stream one completion; log each SSE data line and summarize delta keys."""
    body: dict[str, Any] = {
        "model": MODEL,
        "messages": [{"role": "user", "content": "Count from one to three in one short sentence (streaming)."}],
        "stream": True,
        "temperature": 0.3,
    }
    print_json("Request (stream)", body)

    delta_keys_seen: set[str] = set()
    nested_under_delta: dict[str, set[str]] = {}
    raw_lines: list[str] = []

    with httpx.Client(timeout=120.0) as client:
        with client.stream("POST", CHAT_URL, headers=_headers(), json=body) as resp:
            print(f"\nHTTP {resp.status_code} {resp.reason_phrase}")
            if resp.status_code >= 400:
                detail = resp.read().decode("utf-8", errors="replace")
                print_json("Ark error (stream request)", {"body": detail[:4000]})
                resp.raise_for_status()
            for line in resp.iter_lines():
                if not line:
                    continue
                raw_lines.append(line)
                if not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if payload == "[DONE]":
                    print("\n[SSE] data: [DONE]")
                    break
                try:
                    chunk = json.loads(payload)
                except json.JSONDecodeError:
                    print(f"\n[SSE] (non-json) {line[:200]}...")
                    continue
                choices = chunk.get("choices") or []
                for i, ch in enumerate(choices):
                    delta = ch.get("delta") or {}
                    for k in delta.keys():
                        delta_keys_seen.add(k)
                        v = delta[k]
                        if isinstance(v, dict):
                            nested_under_delta.setdefault(k, set()).update(v.keys())
                        elif isinstance(v, list) and v and isinstance(v[0], dict):
                            for item in v:
                                if isinstance(item, dict):
                                    nested_under_delta.setdefault(k, set()).update(item.keys())
                    # Tool-call fragments often appear under delta.tool_calls
                    tc_list = delta.get("tool_calls")
                    if tc_list:
                        for tc in tc_list:
                            print_json("Stream chunk — delta.tool_calls item", tc)
                    # Log reasoning / extra vendor fields if present
                    extra = {k: v for k, v in delta.items() if k not in ("content", "role", "tool_calls")}
                    if extra:
                        print_json("Stream chunk — delta (vendor/extra fields)", extra)
                    content = delta.get("content")
                    if content:
                        print(content, end="", flush=True)
                # Top-level keys of chunk (first time shape)
                if len(raw_lines) <= 3:
                    print_json("Stream chunk — top-level keys example", {"keys": list(chunk.keys())})

    print("\n")
    print_json(
        "Stream summary — delta top-level keys seen",
        sorted(delta_keys_seen),
    )
    if nested_under_delta:
        print_json(
            "Stream summary — nested keys under delta[*]",
            {k: sorted(v) for k, v in sorted(nested_under_delta.items())},
        )


def test_tools_blocking() -> None:
    """Non-stream request that forces a tool call; print full JSON response."""
    body: dict[str, Any] = {
        "model": MODEL,
        "messages": [
            {
                "role": "user",
                "content": "What is the weather in Beijing in celsius? Use the get_weather tool.",
            }
        ],
        "tools": TOOLS,
        "tool_choice": "auto",
        "temperature": 0.2,
    }
    print_json("Request (tools, non-stream)", body)

    with httpx.Client(timeout=120.0) as client:
        r = client.post(CHAT_URL, headers=_headers(), json=body)
        print(f"\nHTTP {r.status_code} {r.reason_phrase}")
        text = r.text
        if r.status_code >= 400:
            print_json("Ark error (tools request)", {"body": text[:4000]})
        try:
            data = r.json()
        except json.JSONDecodeError:
            print(text[:2000])
            r.raise_for_status()
            return

        print_json("Full response JSON", data)

        if data.get("error"):
            print_json("Top-level error object (no choices)", data["error"])
            return

        ch0 = (data.get("choices") or [])
        if not ch0:
            print("\n(no choices in response)")
            return

        msg = ch0[0].get("message") or {}
        print_json("choices[0].message keys", sorted(msg.keys()))
        if msg.get("tool_calls"):
            for i, tc in enumerate(msg["tool_calls"]):
                print_json(f"choices[0].message.tool_calls[{i}]", tc)
                fn = tc.get("function") or {}
                print_json(f"  → function keys", sorted(fn.keys()))
                print(f"  → function.name = {fn.get('name')!r}")
                print(f"  → function.arguments (raw) = {fn.get('arguments')!r}")


def main() -> None:
    print(f"CHAT_URL = {CHAT_URL}")
    print(f"MODEL    = {MODEL}")
    if not os.environ.get("ARK_ENDPOINT_ID") and not os.environ.get("DOUBAO_ENDPOINT_ID"):
        print(
            "\nTip: If requests fail with InvalidEndpointOrModel, set ARK_ENDPOINT_ID=ep-... "
            "from the Ark console (Doubao-Seed-2.0-pro deployment).\n"
        )
    try:
        test_stream()
        test_tools_blocking()
    except httpx.HTTPStatusError as e:
        print(f"\nHTTP error: {e}", file=sys.stderr)
        try:
            print(e.response.text[:4000], file=sys.stderr)
        except Exception:
            pass
        raise SystemExit(1) from e


if __name__ == "__main__":
    main()
