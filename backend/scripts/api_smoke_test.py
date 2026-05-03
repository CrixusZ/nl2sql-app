"""
NL2SQL 后端 HTTP API 冒烟测试：子进程启动 uvicorn + 临时 SQLite，不污染开发库。

用法（在 backend 目录下）:
  .venv\\Scripts\\python scripts\\api_smoke_test.py
  .venv\\Scripts\\python scripts\\api_smoke_test.py --live-llm   # 保留 .env 中的大模型 Key（慢，需网络）

默认会清空 DOUBAO/ARK 相关环境变量，使 /api/chat/stream 快速返回 error + done，仅验证 SSE 协议与路由。

HTTP 使用标准库 urllib，避免 Windows 上部分 httpx 版本与回环地址组合的连接问题。
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
import socket
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parent.parent
CHAT_STREAM_TIMEOUT = 300.0


class ApiResponse:
    def __init__(self, status_code: int, body: bytes):
        self.status_code = status_code
        self._body = body

    @property
    def text(self) -> str:
        return self._body.decode("utf-8", errors="replace")

    def json(self) -> Any:
        if not self._body.strip():
            return None
        return json.loads(self.text)


def api_request(
    base: str,
    method: str,
    path: str,
    *,
    json_body: Any = None,
    timeout: float = 30.0,
    accept: str = "application/json",
) -> ApiResponse:
    url = base + path
    data: bytes | None = None
    headers: dict[str, str] = {"Accept": accept}
    if json_body is not None:
        data = json.dumps(json_body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
            return ApiResponse(resp.status, body)
    except urllib.error.HTTPError as e:
        body = e.read() if e.fp else b""
        return ApiResponse(e.code, body)


def kill_process(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


def wait_health(base: str, deadline: float) -> None:
    while time.time() < deadline:
        try:
            r = api_request(base, "GET", "/api/health", timeout=8.0)
            if r.status_code == 200 and r.json() and r.json().get("status") == "ok":
                return
        except (urllib.error.URLError, OSError, TimeoutError, json.JSONDecodeError):
            pass
        time.sleep(0.15)
    raise RuntimeError("Timed out waiting for /api/health")


def parse_sse_blocks(raw: str) -> list[tuple[str, Any]]:
    blocks = [b.strip() for b in raw.split("\n\n") if b.strip()]
    out: list[tuple[str, Any]] = []
    for block in blocks:
        event = "message"
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if not data_lines:
            continue
        raw_data = "\n".join(data_lines)
        try:
            data: Any = json.loads(raw_data)
        except json.JSONDecodeError:
            data = raw_data
        out.append((event, data))
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="NL2SQL API smoke tests")
    parser.add_argument(
        "--live-llm",
        action="store_true",
        help="Do not blank LLM env vars (real Doubao/Ark; slow)",
    )
    parser.add_argument("--port", type=int, default=0, help="0 = pick free port")
    args = parser.parse_args()

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        db_path = Path(tmp) / "smoke_app.db"
        db_url = f"sqlite+aiosqlite:///{db_path.resolve().as_posix()}"

        env = os.environ.copy()
        env["DATABASE_URL"] = db_url
        if not args.live_llm:
            env["DOUBAO_API_KEY"] = ""
            env["ARK_ENDPOINT_ID"] = ""
            env["DOUBAO_ENDPOINT_ID"] = ""

        biz = (BACKEND_ROOT / "data" / "ecommerce.db").resolve()
        env["BUSINESS_DATABASE_PATH"] = str(biz)

        if args.port:
            port = args.port
        else:
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            s.bind(("127.0.0.1", 0))
            port = int(s.getsockname()[1])
            s.close()

        cmd = [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
        ]
        uvicorn_log = Path(tmp) / "uvicorn.log"
        log_f = open(uvicorn_log, "w", encoding="utf-8")
        proc = subprocess.Popen(
            cmd,
            cwd=str(BACKEND_ROOT),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=log_f,
        )
        base = f"http://127.0.0.1:{port}"
        failed: list[str] = []
        step = "init"

        try:
            time.sleep(2.0)
            step = "wait_health"
            wait_health(base, time.time() + 25)

            def one_shot(method: str, path: str, **kwargs: Any) -> ApiResponse:
                return api_request(base, method, path, **kwargs)

            step = "GET /api/health"
            r = one_shot("GET", "/api/health")
            if r.status_code != 200 or (r.json() or {}).get("service") != "nl2sql":
                failed.append(f"health: {r.status_code} {r.text[:200]}")

            step = "GET /api/conversations"
            r = one_shot("GET", "/api/conversations")
            if r.status_code != 200 or not isinstance(r.json(), list):
                failed.append(f"list conversations: {r.status_code}")

            step = "POST /api/conversations"
            cid: str | None = None
            r = one_shot("POST", "/api/conversations", json_body={})
            if r.status_code != 200:
                failed.append(f"create conversation: {r.status_code} {r.text}")
            else:
                conv = r.json() or {}
                cid = conv.get("id")
                if not cid or conv.get("messages") != []:
                    failed.append("create conversation: unexpected body")
                    cid = None

            if cid:
                step = f"PATCH /api/conversations/{cid}"
                r = one_shot(
                    "PATCH",
                    f"/api/conversations/{cid}",
                    json_body={"title": "API Smoke"},
                )
                if r.status_code != 200 or (r.json() or {}).get("title") != "API Smoke":
                    failed.append(f"patch conversation: {r.status_code}")

                step = f"GET /api/conversations/{cid}"
                r = one_shot("GET", f"/api/conversations/{cid}")
                if r.status_code != 200 or (r.json() or {}).get("id") != cid:
                    failed.append(f"get conversation: {r.status_code}")

                stream_timeout = CHAT_STREAM_TIMEOUT if args.live_llm else 60.0
                step = "POST /api/chat/stream"
                stream_body = json.dumps(
                    {"conversation_id": cid, "message": "ping"},
                    ensure_ascii=False,
                ).encode("utf-8")
                stream_req = urllib.request.Request(
                    f"{base}/api/chat/stream",
                    data=stream_body,
                    headers={
                        "Accept": "text/event-stream",
                        "Content-Type": "application/json",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(stream_req, timeout=stream_timeout) as sresp:
                    raw = sresp.read().decode("utf-8", errors="replace")
                    if sresp.status != 200:
                        failed.append(f"chat stream status: {sresp.status}")
                events = parse_sse_blocks(raw)
                types = [e for e, _ in events]
                if "done" not in types:
                    failed.append(f"chat stream: no done event, got {types}, body fragment {raw[:400]}")
                if not args.live_llm:
                    if "error" not in types:
                        failed.append("chat stream (no LLM): expected error event")
                else:
                    if not set(types) & {"thinking", "sql", "text", "data", "chart", "error"}:
                        failed.append("live LLM: stream had no recognized events before done")

                step = f"DELETE /api/conversations/{cid}"
                r = one_shot("DELETE", f"/api/conversations/{cid}")
                if r.status_code != 204:
                    failed.append(f"delete conversation: {r.status_code}")

                step = "GET /api/conversations (after delete)"
                r = one_shot("GET", f"/api/conversations/{cid}")
                if r.status_code != 404:
                    failed.append(f"get after delete: expected 404, got {r.status_code}")

            step = "GET /api/database/tables"
            r = one_shot("GET", "/api/database/tables")
            if r.status_code != 200 or "tables" not in (r.json() or {}):
                failed.append(f"database tables: {r.status_code}")

            r = one_shot("GET", "/api/database/tables/foo;drop")
            if r.status_code != 400:
                failed.append(f"database invalid name: expected 400, got {r.status_code}")

        except Exception as e:  # noqa: BLE001
            failed.append(f"exception at step {step}: {e!r}")
        finally:
            try:
                log_f.close()
            except Exception:  # noqa: BLE001
                pass
            kill_process(proc)
            time.sleep(0.75)

        if failed:
            print("API smoke tests FAILED:", file=sys.stderr)
            for x in failed:
                print(f"  - {x}", file=sys.stderr)
            if uvicorn_log.is_file():
                tail = uvicorn_log.read_text(encoding="utf-8", errors="replace").strip().splitlines()
                if tail:
                    print("--- uvicorn stderr (last 25 lines) ---", file=sys.stderr)
                    for line in tail[-25:]:
                        print(line, file=sys.stderr)
            return 1

    mode = "live LLM" if args.live_llm else "no LLM (fast)"
    print(f"API smoke tests OK ({mode}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
