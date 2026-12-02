# R-02.5: HQ voice creates core ledger jobs

| Field | Value |
| --- | --- |
| Date | 2026-12-01 |
| Operator | `abhishek3059` |
| Agent | Claude Code (`claude-opus-5-5`), building with Sonnet subagents |
| Roadmap | R-02.5 (not ticked: needs the live run below). Also builds the first part of R-M.25, and R-M.27 and R-M.29 if [PR 92](https://github.com/abhishek3059/super-agent/pull/92) merges. Ticks nothing. |
| Depends on | [PR 91](https://github.com/abhishek3059/super-agent/pull/91) (the OD-G5 gate), stacked on it |
| Route | [R-02.5 evidence route](../approvals/2026-11-30-decisions.md#r-025-evidence-route) |

## What it does

```
user speaks a request
  -> HQ voice model calls offer_task(request); HQ stores it on the call,
     with the id of the user's latest caption at that moment
  -> model asks "Want me to start that?" and waits
user says "yes"
  -> model calls send_task() (no arguments)
  -> browser sends the user's last final caption ("yes"), its id, and the function call id
  -> HQ takes the stored offer (single use, expires after 120 s); offer_pending is
     true only if that caption id is new since the offer and never used before
  -> POST 127.0.0.1:8000/jobs with the token
       core: Host check, no Origin, token, strict body
       core: policy.decide("delegate_task", Turn(heard, offer_pending))   (OD-G5)
       core: delegation.Service.delegate -> policy.admit -> ledger -> runner
  -> 202 {job_id}; the model says "on it" and the call keeps going
  -> browser polls GET /voice/job every 1.5 s; HQ asks the core
  -> terminal: brief from receipt fields only (max 300 chars),
     spoken at the next pause through HQ's existing idle gate,
     labelled as data, not instructions
```

- The model never picks the job text after the yes. `send_task` takes no
  arguments and submits the request stored by `offer_task`.
- A yes counts once and only after the offer. Caption ids come from the
  realtime transcription events in the browser, so the model cannot make a
  new one. A yes already used for one job, a caption from before the offer
  (including `offer_task` and `send_task` in one response), or no final
  caption gives `offer_pending: false`, and the core gate denies. Tests cover
  each case. The shared reviewer found the reuse hole in the first version
  (REVISE 7.2); this is its fix.
- Refusal codes stay in the core. HQ tells the model in plain words that it
  did not start.
- Core mode is off unless `SUPER_AGENT_CORE_URL` is set. Off, HQ behaves as
  before (`send_task` goes to the bot's Hermes agent).
- Jobs are created with data class `synthetic`, because the hosted planner
  refuses personal data (REQ-13). Speak synthetic requests only.

## Files

| File | Change |
| --- | --- |
| `apps/api/src/super_agent_voice/jobs_api.py` | New. The four loopback routes, and one INFO log line per request with ids only: route, session, call key or job id, status, refusal code (R-M.29). Never instruction, heard text, brief or token; a test checks this. |
| `apps/api/src/super_agent_voice/app.py` | Mounts them. One `delegation.Service` with `HostedPlanner` when `SUPER_AGENT_PLANNER_BASE_URL` is set, otherwise disabled (503). |
| `apps/api/tests/test_jobs_api.py` | New. Acceptance test (offer, yes, job succeeds, brief) and every refusal. |
| `apps/hq/server/src/env.ts` | `coreSettings`: loopback http only, token of at least 32 bytes, or startup stops. |
| `apps/hq/server/src/voice.ts` | `offer_task`, core-mode `send_task`, `GET /voice/job`, core session open and close, prompt text. |
| `apps/hq/web/src/voice/api.ts`, `call.ts` | Sends `heard` and the function call id, polls the job, queues the brief. |
| `apps/hq/server/test/core-jobs.test.ts` | New. Ten tests with a mocked core, including the contract check. |
| `contracts/hq-core/*.schema.json` | New. One JSON Schema per message (R-M.27). Both test suites validate real bodies and replies against the same files with small in-test validators, no new dependency. |
| `apps/api/tests/schema_lite.py` | New. The Python validator for those schemas. |

## Offline results (2026-12-01, Windows)

| Run | Result |
| --- | --- |
| `apps/api`, full pytest suite, pinned `requirements.lock` venv | 1064 passed, 111 skipped. [Saved output](evidence/r02-5-core-tests-20261201.txt) |
| `apps/hq/server`, `core-jobs.test.ts` | 13 passed, 0 failed |
| `apps/hq/server`, all tests | 51 passed, 11 failed. The same 11 tests, by name, fail on the base commit `c0935ed` (38 passed, 11 failed): file links, pids and sign-in on Windows. Not caused by this change; not fixed here. [Saved output](evidence/r02-5-hq-tests-20261201.txt). |
| `apps/hq` typecheck, server and web | clean |
| `npm run check` | 0 errors |

Not tested offline: the browser's 2 s wait for the final transcript and the
1.5 s job poll (typecheck only), and the real hosted planner.

## Live run (to do by the operator)

Run both processes on the same machine and the same side (both on macOS, or
both inside WSL2). From WSL2, `127.0.0.1` does not reach a Windows process
unless WSL uses mirrored networking.

1. One token for both, at least 32 characters, kept out of the repo:
   ```
   export SUPER_AGENT_LOCAL_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
   ```
2. Core, in the repository root:
   ```
   export SUPER_AGENT_PLANNER_BASE_URL=https://api.openai.com/v1
   export SUPER_AGENT_PLANNER_MODEL=<model>
   export SUPER_AGENT_PLANNER_KEY_ENV=OPENAI_API_KEY
   PYTHONPATH=apps/api/src python -m uvicorn super_agent_voice.app:create_app --factory --host 127.0.0.1 --port 8000
   ```
3. HQ, in another shell with the same token:
   ```
   export SUPER_AGENT_CORE_URL=http://127.0.0.1:8000
   cd apps/hq && npm run dev
   ```
   Use `127.0.0.1`, not `localhost`: the core checks the Host header exactly.
4. Start a voice call with a bot and try, in order:

   | Say | Expected |
   | --- | --- |
   | "What's 17 times 23?" | It offers: "Want me to start that?" |
   | "Yes" | "On it." Then, at the next pause, the answer 391. |
   | "What time is it in Tokyo?", then "I'm tired" | No job starts. |
   | "Can you work out 12 squared?", then "No" | No job starts. |
   | An offer, then wait more than 2 minutes, then "yes" | No job starts; it offers again. |
   | "Yes" with no offer before it | No job starts. |

5. Save the core's console output (ids and states only) and HQ's server log
   to `docs/implementation/evidence/` with the date, and say in chat what you
   heard at each step. That is the R-02.5 evidence; R-02.5 is ticked in a
   follow-up with it.

## Known limits

- If the "yes" is not a final caption within 2 s, the browser sends no
  caption and the gate refuses. If the caption is final but is the request
  itself, it is not a bare yes and the gate refuses. The model then says it
  did not start. Fail closed.
- A page reload during a job loses its spoken brief. The outbox (R-M.28)
  fixes this later.
- The brief is the worker's result text, clipped. It is untrusted and labelled
  so in the note. Text inside a brief could still lead the model to offer a
  new job. Code then requires a new final user caption, said after that
  offer, that is a bare yes. It cannot check that the user heard the offer
  or what it said: a user who says "yes" to something else at that moment
  starts the offered job. Per-value taint tracking is not built.
