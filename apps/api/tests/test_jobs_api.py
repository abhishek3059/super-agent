import time

import pytest
from fastapi.testclient import TestClient

from types import SimpleNamespace

from super_agent_voice import delegation, jobs_api, ledger
from super_agent_voice.adapter import FakeVoiceAdapter
from super_agent_voice.app import create_app
from super_agent_voice.config import VoiceConfig
from super_agent_voice.planner import ScriptedModel

TOKEN = "".join(chr(97 + i) for i in range(26)) + "0123456789"
PLAN = {"steps": [{"type": "read_tool", "tool": "calculate", "args": {"expression": "2+2"}},
                  {"type": "finish", "after": [0]}]}
AUTH = {"Authorization": f"Bearer {TOKEN}"}
JOB = {"instruction": "What is 2 plus 2?", "call_key": "c1", "session": "s1", "heard": "yes", "offer_pending": True}


@pytest.fixture(autouse=True)
def store(tmp_path, monkeypatch):
    monkeypatch.setattr(ledger, "DB_PATH", tmp_path / "led" / "ledger.db")


@pytest.fixture
def make():
    made = []

    def build(service):
        made.append(service)
        app = create_app(VoiceConfig(local_token=TOKEN), FakeVoiceAdapter, job_service=service)
        return TestClient(app, base_url="http://127.0.0.1:8000")

    yield build
    for s in made:
        s.close()


def client(make, model):
    c = make(delegation.Service(model, data_class="synthetic"))
    assert c.post("/sessions", json={"session": "s1"}, headers=AUTH).status_code == 200
    return c


def post(c, **over):
    return c.post("/jobs", json={**JOB, **over}, headers=AUTH)


def poll(c, job_id, session="s1"):
    end = time.monotonic() + 5
    while time.monotonic() < end:
        r = c.get(f"/jobs/{job_id}", params={"session": session}, headers=AUTH)
        if r.json()["terminal"]:
            return r.json()
        time.sleep(0.01)
    raise AssertionError("timed out")


def test_accept_and_poll_to_brief(make):
    c = client(make, ScriptedModel([PLAN]))
    r = post(c)
    assert r.status_code == 202
    done = poll(c, r.json()["job_id"])
    assert done["state"] == "succeeded" and done["brief"] == "4"
    assert post(c).json()["job_id"] == r.json()["job_id"]  # same call_key, same job


def test_brief_is_collapsed_and_clipped(monkeypatch):
    long = SimpleNamespace(receipt={"result": "x  y\n" + "z" * 400})
    monkeypatch.setattr(ledger, "list_events", lambda _id: [long])
    job = SimpleNamespace(id="j", state="succeeded")
    assert jobs_api._brief(job) == ("x y " + "z" * 400)[:300]
    long.receipt = {"result": 5}
    assert jobs_api._brief(job) == "The job finished but returned no readable result."


def test_failed_job_brief_is_fixed(make):
    bad = {"steps": [{"type": "read_tool", "tool": "list_memory", "args": {}}, {"type": "finish", "after": [0]}]}
    c = client(make, ScriptedModel([bad]))
    done = poll(c, post(c).json()["job_id"])
    assert done["state"] == "failed" and done["brief"] == "The job failed."


def test_other_session_is_unknown(make):
    c = client(make, ScriptedModel([PLAN], texts=["4"]))
    job_id = post(c).json()["job_id"]
    r = c.get(f"/jobs/{job_id}", params={"session": "s2"}, headers=AUTH)
    assert r.status_code == 404 and r.json() == {"refused": "unknown_job"}


def test_auth_host_origin(make):
    c = client(make, ScriptedModel([]))
    assert c.post("/jobs", json=JOB).status_code == 401
    assert c.post("/jobs", json=JOB, headers={"Authorization": "Bearer nope"}).status_code == 401
    assert c.post("/jobs", json=JOB, headers={**AUTH, "Origin": "http://x"}).status_code == 403
    assert c.post("/jobs", json=JOB, headers={**AUTH, "Host": "evil:8000"}).status_code == 403


def test_body_shape(make):
    c = client(make, ScriptedModel([]))
    assert c.post("/jobs", json={**JOB, "x": 1}, headers=AUTH).status_code == 400
    assert c.post("/jobs", json={k: v for k, v in JOB.items() if k != "heard"}, headers=AUTH).status_code == 400
    assert post(c, offer_pending="true").status_code == 400
    assert c.post("/sessions", json={"session": "bad id!"}, headers=AUTH).status_code == 400


def test_gate_refusals(make):
    c = client(make, ScriptedModel([]))
    r = post(c, heard="I can't find my keys")
    assert r.status_code == 403 and r.json() == {"refused": "not_asked"}
    assert post(c, offer_pending=False).status_code == 403


def test_stale_session_and_unavailable(make):
    c = client(make, ScriptedModel([]))
    r = post(c, session="other")
    assert r.status_code == 409 and r.json() == {"refused": "session_stale"}
    off = make(delegation.Service(None))
    r = post(off)
    assert r.status_code == 503 and r.json() == {"refused": "delegation_unavailable"}
