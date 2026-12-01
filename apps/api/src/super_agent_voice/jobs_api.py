"""Server-to-server job API for HQ voice (R-02.5). Fail closed: every refusal is a fixed code, never input or exception text."""
from __future__ import annotations

import hmac
import json
import logging
import re

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import ledger, policy
from .config import VoiceConfig

# Ids and outcome codes only, never instruction, heard, brief or token (REQ-12).
log = logging.getLogger("super_agent_voice")
_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")
_BRIEF_MAX = 300
_FIXED = {"failed": "The job failed.", "cancelled": "The job was cancelled."}
_UNREADABLE = "The job finished but returned no readable result."


def _no(status: int, code: str) -> JSONResponse:
    return JSONResponse({"refused": code}, status_code=status)


def _note(route: str, response: JSONResponse, **ids: str | None) -> JSONResponse:
    refused = json.loads(response.body).get("refused") if response.status_code >= 400 else None
    shown = "".join(f" {k}={v}" for k, v in ids.items() if v is not None and _ID.fullmatch(v))
    log.info("jobs_api: %s%s status=%d%s", route, shown, response.status_code, f" refused={refused}" if refused else "")
    return response


def _brief(job: ledger.Job) -> str | None:
    if job.state not in ledger.TERMINAL:
        return None
    if job.state != "succeeded":
        return _FIXED.get(job.state, "The job ended without a result.")
    events = ledger.list_events(job.id)
    result = (events[-1].receipt or {}).get("result") if events else None
    if not isinstance(result, str) or not result.strip():
        return _UNREADABLE
    return " ".join(result.split())[:_BRIEF_MAX]


def mount(app: FastAPI, settings: VoiceConfig, auth, service) -> None:
    def guard(request: Request) -> JSONResponse | None:
        if request.headers.get("host") != settings.allowed_host:
            return _no(403, "host_invalid")
        if "origin" in request.headers:
            return _no(403, "origin_refused")
        sent = request.headers.get("authorization", "")
        want = f"Bearer {settings.local_token}"
        if not hmac.compare_digest(sent.encode("utf-8", "surrogatepass"), want.encode()) or auth.expired():
            return _no(401, "auth_failed")
        return None

    async def body(request: Request, spec: dict[str, type]) -> dict | None:
        raw = await request.body()
        if len(raw) > settings.max_control_bytes:
            return None
        try:
            data = json.loads(raw)
        except ValueError:
            return None
        if not isinstance(data, dict) or set(data) != set(spec):
            return None
        if any(type(data[key]) is not kind for key, kind in spec.items()):
            return None
        return data

    async def session_call(request: Request, route: str, action):
        if (refusal := guard(request)) is not None:
            return _note(route, refusal)
        data = await body(request, {"session": str})
        if data is None or not _ID.fullmatch(data["session"]):
            return _note(route, _no(400, "spec_invalid"))
        return _note(route, JSONResponse(action(data["session"])), session=data["session"])

    @app.post("/sessions")
    async def open_session(request: Request):
        def go(session: str):
            service.open_session(session)
            return {"session": session}
        return await session_call(request, "POST /sessions", go)

    @app.post("/sessions/close")
    async def close_session(request: Request):
        def go(session: str):
            service.close_session(session)
            return {"ok": True}
        return await session_call(request, "POST /sessions/close", go)

    @app.post("/jobs")
    async def create_job(request: Request):
        route = "POST /jobs"
        if (refusal := guard(request)) is not None:
            return _note(route, refusal)
        data = await body(request, {
            "instruction": str, "call_key": str, "session": str, "heard": str, "offer_pending": bool,
        })
        if data is None or not _ID.fullmatch(data["call_key"]) or not _ID.fullmatch(data["session"]):
            return _note(route, _no(400, "spec_invalid"))
        ids = {"session": data["session"], "call_key": data["call_key"]}
        decision = policy.decide("delegate_task", policy.Turn(
            heard=data["heard"], read_untrusted=False, enabled=frozenset({"delegate_task"}),
            offer_pending=data["offer_pending"],
        ))
        if decision.verdict != "allow":
            return _note(route, _no(403, decision.code or "input_invalid"), **ids)
        result = service.delegate("answer", data["instruction"], data["call_key"], data["session"])
        if "refused" in result:
            return _note(route, _no(503 if result["refused"] == "delegation_unavailable" else 409, result["refused"]), **ids)
        return _note(route, JSONResponse({"job_id": result["job_id"], "state": result["state"]}, status_code=202), **ids)

    @app.get("/jobs/{job_id}")
    async def get_job(job_id: str, request: Request, session: str = ""):
        route = "GET /jobs/{id}"
        if (refusal := guard(request)) is not None:
            return _note(route, refusal)
        job = ledger.get_job(job_id) if _ID.fullmatch(job_id) else None
        if job is None or job.spec.get("session") != session:
            return _note(route, _no(404, "unknown_job"), session=session, job_id=job_id)
        reply = {"job_id": job.id, "state": job.state, "terminal": job.state in ledger.TERMINAL, "brief": _brief(job)}
        return _note(route, JSONResponse(reply), session=session, job_id=job.id)
