#!/usr/bin/env python3
"""Ask the installed Codex app server to refresh its persisted model cache."""

from __future__ import annotations

import json
import selectors
import subprocess
import sys
import time
from typing import Any


def send(process: subprocess.Popen[str], payload: dict[str, Any]) -> None:
    if process.stdin is None:
        raise RuntimeError("Codex app-server stdin is unavailable")
    process.stdin.write(json.dumps(payload, separators=(",", ":")) + "\n")
    process.stdin.flush()


def wait_for_response(process: subprocess.Popen[str], request_id: int, timeout_seconds: float) -> dict[str, Any]:
    if process.stdout is None:
        raise RuntimeError("Codex app-server stdout is unavailable")
    selector = selectors.DefaultSelector()
    selector.register(process.stdout, selectors.EVENT_READ)
    deadline = time.monotonic() + timeout_seconds
    try:
        while time.monotonic() < deadline:
            ready = selector.select(max(0.0, deadline - time.monotonic()))
            if not ready:
                break
            line = process.stdout.readline()
            if not line:
                break
            payload = json.loads(line)
            if payload.get("id") == request_id:
                return payload
    finally:
        selector.close()
    raise TimeoutError(f"Timed out waiting for Codex response {request_id}")


def main() -> int:
    process = subprocess.Popen(
        ["codex", "app-server"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
    )
    try:
        send(process, {
            "method": "initialize",
            "id": 1,
            "params": {"clientInfo": {"name": "agent-console", "version": "1.0.0"}},
        })
        initialized = wait_for_response(process, request_id=1, timeout_seconds=15)
        if "error" in initialized:
            raise RuntimeError(str(initialized["error"]))

        send(process, {
            "method": "model/list",
            "id": 2,
            "params": {"includeHidden": False},
        })
        models = wait_for_response(process, request_id=2, timeout_seconds=20)
        if "error" in models:
            raise RuntimeError(str(models["error"]))
        print("Codex model cache refreshed.")
        return 0
    except (OSError, RuntimeError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"Unable to refresh Codex model cache: {exc}", file=sys.stderr)
        return 1
    finally:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()


if __name__ == "__main__":
    raise SystemExit(main())
