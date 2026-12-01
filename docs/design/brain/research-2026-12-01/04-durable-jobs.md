# 04 Durable execution and job management for AI agents

All pages read 2026-12-01. Repo stats from `gh api` on 2026-12-01. Page text was read through a summarising fetcher, so quotes are as the fetcher returned them; verify before quoting in a PR. UNVERIFIED = not confirmed from a primary source.

## 1. Per-system facts

### LangGraph (Python)
- Persistence: checkpointers "persist a thread's graph state as checkpoints", keyed by `thread_id`. InMemorySaver loses all checkpoints on restart. SqliteSaver is described as "Local file-based storage for development"; PostgresSaver for production. Checkpoints grow and need pruning. https://docs.langchain.com/oss/python/langgraph/persistence (2026-12-01)
- Durability modes: `sync` (persist before next step), `async` (persist while next step runs; small risk of no checkpoint on crash), `exit` (persist only when graph exits). https://reference.langchain.com/python/langgraph/types/Durability and https://docs.langchain.com/oss/python/langgraph/durable-execution (via search snippet, 2026-12-01). The durable-execution page itself could not be fetched in full: determinism and task-wrapping rules UNVERIFIED here.
- Crash resume: the checkpoint is data only. Temporal's blog: "checkpoints are not durable execution", "A LangGraph run lives in a single process, so if that process dies then the run dies with it", "The checkpoint preserves your data, not your execution." Something external must notice the failure and restart. https://temporal.io/blog/temporal-langgraph-plugin-durable-execution (2026-12-01). This is a competitor's statement; treat as a claim.
- Human in the loop: `interrupt()` saves state and surfaces a JSON-serializable payload; resume with `Command(resume=...)`, same `thread_id`. On resume "the runtime restarts the entire node from the beginning", so code before `interrupt()` re-runs and side effects there "should (ideally) be idempotent"; resume matching is index-based; no try/except around interrupt; no `while True` loops with interrupt inside one node; after a long pause re-read external state. https://docs.langchain.com/oss/python/langgraph/interrupts (2026-12-01)
- Cancel / steer / bounds: not covered in pages I could read. recursion_limit: UNVERIFIED.
- Sandbox: none (library).
- Licence MIT. 45.6k stars, pushed 2026-11-30, release tag seen: cli 0.4.44 (2026-11-25) (gh api). Weight: library, no server for the SQLite saver; langgraph-sdk/server is separate (UNVERIFIED).

### Temporal (server + Python SDK)
- Persistence: Event History. Temporal does not snapshot memory; it "restarts the Workflow code and replays the recorded history". Workflow code must be deterministic (no direct time, random). https://docs.temporal.io/workflows (2026-12-01)
- Side effects: Activities retry under a Retry Policy, backoff survives worker crash. Behaviour is at-least-once: crash after the activity finishes but before the worker reports can cause a retry. Idempotency keys are enforced by the external service, not Temporal; suggested key is Workflow Run ID + Activity ID. https://docs.temporal.io/activity-definition (2026-12-01)
- HITL: Signals; cookbook recipe "human-in-the-loop approval ... using Temporal Signals in Python"; each LLM call and I/O tool call runs as a durable activity. https://docs.temporal.io/ai-cookbook (2026-12-01)
- Cancel: graceful. Workflow gets `WorkflowExecutionCancelRequested`; "The system doesn't forcefully stop the Workflow." An activity only sees cancellation if it heartbeats; error raised "at the next available opportunity"; must re-raise `CancelledError`. https://docs.temporal.io/develop/python/cancellation (2026-12-01)
- Bounds: StartToClose timeout (at least one timeout required), heartbeat timeout. Same activity-definition page.
- Sandbox: none. Licence MIT (server and SDK). Server 24.8k stars, v1.32.2 (2026-11-02); sdk-python 1.26k stars, 1.37.0 (2026-11-24) (gh api). Weight: needs the Temporal server (separate service plus its own DB). Single-binary dev server exists: UNVERIFIED here.

### Inngest / AgentKit
- Persistence: run state kept by the Inngest service; handler is re-invoked and completed `step.run` results are returned from saved state; code outside steps re-runs on every replay. Retries per step. https://www.inngest.com/docs/learn/how-functions-are-executed (2026-12-01)
- Side effects: effectively at-least-once; the doc says make `refundOrder` idempotent because a step can succeed and fail before its result is saved.
- HITL: `waitForEvent` pauses without holding compute, returns null on timeout. Cancellation shown as an event pattern; the cancel API itself not read: UNVERIFIED.
- Licence: server is SSPL v1.0 with delayed Apache-2.0 after 3 years (https://raw.githubusercontent.com/inngest/inngest/main/LICENSE.md, 2026-12-01); GitHub shows NOASSERTION. Not OSI open source. AgentKit is Apache-2.0, 968 stars, last release 0.13.2 (2025-11-13), last push 2026-04-29 (gh api): looks quiet.
- Weight: needs Inngest server (or cloud). Not a fit for a $0 single local app unless dev server is used (UNVERIFIED).

### Restate
- Persistence: "tracks every step of your code execution in a journal"; on crash it "replays the journal, skipping completed steps". Claims invocation "runs exactly once regardless of failures"; idempotency-key header dedupes requests. https://docs.restate.dev/foundations/key-concepts (2026-12-01)
- `ctx.run`: result stored in the log; failures retried unless `TerminalError`; limits by time or attempts. The page does not say what happens on crash before journaling, so exactly-once for external side effects is UNVERIFIED. https://docs.restate.dev/develop/python/durable-steps
- HITL: suspend while waiting for input (awakeables: not read). Cancel: UNVERIFIED.
- Licence: server BUSL 1.1 (converts to Apache-2.0 after 4 years; grant forbids a "Public Restate Platform Service") https://raw.githubusercontent.com/restatedev/restate/main/LICENSE (2026-12-01); Python SDK MIT, 86 stars, v1.5.4 (2026-11-17). Server 4.8k stars, v1.8.1 (2026-10-21).
- Weight: single Rust binary, single node possible; separate process.

### DBOS (Python)
- Persistence: "Every workflow input and step output is durably stored in the system database." On restart interrupted workflows re-run with stored inputs; completed steps return stored outputs; resumes "from the last completed step". Workflow functions must be deterministic; nondeterminism goes in steps. https://docs.dbos.dev/architecture (2026-12-01)
- Side effects: "Steps should be idempotent"; an interrupted step is retried; once checkpointed never re-run. The exactly-once-transaction claim was not on the pages I read: UNVERIFIED.
- Idempotency: workflow ID acts as an idempotency key; starting an existing ID returns a handle to the existing run (or rejects with `workflow_id_reuse_policy="reject"`). https://docs.dbos.dev/python/tutorials/workflow-tutorial
- Cancel: sets status CANCELLED, stops the workflow at the start of its next step; only `preemptible` async steps stop immediately. Timeouts cancel workflow and children, count from start of run, persist across restarts. Same page.
- HITL: `DBOS.recv` waits for a message with timeout (send not read). Same page.
- SQLite: system DB "may be either Postgres or SQLite, though Postgres is recommended for production"; default is a SQLite file; notifications ignored on SQLite (polling). https://docs.dbos.dev/python/reference/configuration (2026-12-01). The README still says "built on top of Postgres", so docs and README disagree on emphasis.
- Licence MIT, 1.7k stars, 3.7.0 (2026-11-24). Weight: a library in-process, no orchestration server; Postgres or SQLite only. Dependency list UNVERIFIED.

### OpenHands
- Persistence: SDK is event-sourced; each event written to its own file under `events/`, state in `base_state.json`; resume by reusing the conversation ID and persistence dir; "state is always recoverable, even if the process crashes". https://docs.openhands.dev/sdk/guides/convo-persistence (2026-12-01). How in-flight tool calls are handled on resume: not stated (UNVERIFIED).
- Pause: `conversation.pause()` (often from another thread), then `run()` again; PauseEvent exists (search summary, https://docs.openhands.dev/sdk/guides/convo-pause-and-resume, not read directly).
- Bounds: `max_iterations` is stored in state (example sets 100). Behaviour not explained.
- Sandbox: Docker runtime and local runtime both talk to an Action Execution Server (legacy docs page, flagged legacy) https://docs.openhands.dev/openhands/usage/architecture/backend (2026-12-01).
- Licence MIT; 94.6k stars; v1.47.0 (2026-11-29). Weight: heavy (Docker for sandbox).

### Hermes Agent (NousResearch/hermes-agent)
- Exists: MIT, 267k stars, v0.23.5 (2026-11-28) (gh api). README: "Built-in cron scheduler", subagents, six terminal backends (local, Docker, SSH, Modal, Daytona, Vercel Sandbox), skills in the agentskills.io format, FTS5 session search, `/stop` or a new message interrupts. https://raw.githubusercontent.com/NousResearch/hermes-agent/main/README.md (2026-12-01)
- Cron/job model (closest thing to a job model): job definitions in `~/.hermes/cron/jobs.json`; attempts in a SQLite ledger `executions.db`, "Attempts move through `claimed`, `running`, and one immutable terminal state" (completed, failed, unknown); lock file prevents double ticks; a missed slot fires once on restart; an interrupted run "is not retried automatically. It is marked unknown, and the job stays paused" for operator review; if the store cannot be written the scheduler skips jobs; script timeout 3600 s; max parallel jobs; cron sessions cannot create cron jobs; script paths confined to the Hermes scripts directory; env sanitized of API keys; per-job `enabled_toolsets`; prompts scanned for injection. https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/docs/user-guide/features/cron.md (2026-12-01)
- Is a one-shot background job (non-cron) with steering supported? UNVERIFIED. Resumable mid-run? Not documented there.

### Small SQLite queues
- huey: MIT, 6.07k stars, 3.5.4 (2026-11-01); backends Redis, Postgres, SQLite, file, memory; zero dependencies; retries, locks, timeouts, expiration, pipelines. Revoke and crash behaviour not on the README page (UNVERIFIED). https://raw.githubusercontent.com/coleifer/huey/master/README.rst (2026-12-01)
- litequeue: MIT, 238 stars, one author, v0.14, breaking changes across 0.4/0.6/0.10/0.13, Python 3.12+, no runtime deps. `pop()` increments a `claim_id`; `done/retry/mark_failed` need the current claim so a stale worker cannot change a newer delivery; `retry_expired(threshold_seconds)` must be called by you; `put(data, idempotency_key)` replay returns the stored message, different data raises `IdempotencyConflict`. https://raw.githubusercontent.com/litements/litequeue/main/README.md (2026-12-01). GitHub shows no release object (gh api 404).
- procrastinate: MIT, 1.47k stars, 3.12.0 (2026-11-19); PostgreSQL 15+ only; retries, periodic tasks, locks. Not usable for SQLite. https://raw.githubusercontent.com/procrastinate-org/procrastinate/main/README.md (2026-12-01)

## 2. Comparison table

| System | Crash resume | Side effects | HITL | Cancel | Needs server | Licence |
|---|---|---|---|---|---|---|
| LangGraph + SqliteSaver | state only; you restart the run | node re-runs on resume, make idempotent | interrupt/Command | not read | no | MIT |
| Temporal | replay history | at-least-once activities | Signals | graceful, heartbeat | yes | MIT |
| Inngest | memoized steps | at-least-once | waitForEvent | event pattern | yes (SSPL) | SSPL |
| Restate | replay journal | "exactly once" claim, ctx.run unclear | suspend/awakeable | not read | yes (BUSL) | BUSL 1.1 |
| DBOS | resume from last step | steps retried, idempotent required | recv | checked at next step | no (lib + SQLite/PG) | MIT |
| OpenHands SDK | event files reload | not stated | pause()/run() | pause | Docker for sandbox | MIT |
| Hermes cron | marks run unknown, stays paused | no auto retry of interrupted | n/a | /stop | no | MIT |

## 3. Is our own small SQLite ledger reasonable?

Yes, with conditions. Reasons from sources:
1. No surveyed system gives exactly-once for external side effects; the honest ones say at-least-once and push idempotency to the caller (Temporal activity page, DBOS architecture page, Inngest refund example, LangGraph interrupts page). Our idempotency keys and receipts are what every engine still asks you to write.
2. LangGraph's SqliteSaver is a data checkpoint, labelled dev-only by its own docs, and a competitor argues it does not restart a dead run. It would sit under, not replace, a ledger with states like waiting_for_approval and cancelled. Adopting it adds a second source of truth, which conflicts with the roadmap's "application-owned truth" rule (R-02.F3).
3. DBOS is the closest real alternative: MIT, in-process, no server, SQLite allowed by default, workflow ID as idempotency key, cancel, timeouts, queues. Trade-offs: it requires deterministic workflow code, its docs call Postgres the production choice, SQLite uses polling, and cancel only lands at the next step. Our eight-state ledger, policy admission and revisions would still have to wrap it. Re-check it if the runner grows retries, queues or fan-out. SQLite behaviour under concurrency: UNVERIFIED.
4. Temporal, Restate, Inngest need a server process (and SSPL/BUSL licences for two), which does not fit a $0 single-machine Windows/macOS app.
5. Cost of staying small: we own recovery edge cases (stuck "running" rows after a crash, stale workers, double delivery). litequeue and Hermes show the minimal fix set.

## 4. Lessons

1. Treat every external side effect as at-least-once; generate the idempotency key once per step and store it before the call. Source: Temporal activity-definition (key = run ID + activity ID, enforced by the callee) https://docs.temporal.io/activity-definition
2. Fence workers with a claim counter so a stale worker cannot overwrite a newer attempt. Source: litequeue claim_id https://raw.githubusercontent.com/litements/litequeue/main/README.md
3. On restart, do not blindly replay an interrupted running job: mark it unknown and hold it for review, or re-run only steps proven idempotent. Source: Hermes cron ("marked unknown, and the job stays paused") https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/docs/user-guide/features/cron.md; DBOS retries interrupted steps only because it demands idempotent steps https://docs.dbos.dev/architecture
4. For the voice "ask a missing detail" pause, persist the question and state, release the worker, and resume as a new run from stored state. Anything before the pause re-runs in LangGraph, so keep pre-pause code side-effect free or idempotent, and re-read world state after a long pause. Define the timeout path (Inngest waitForEvent returns null). Sources: https://docs.langchain.com/oss/python/langgraph/interrupts ; https://www.inngest.com/docs/learn/how-functions-are-executed
5. Cancellation is cooperative everywhere: DBOS stops at the next step, Temporal reaches an activity only via heartbeat. Bound each step with a hard timeout, checkpoint between steps, and expose cancel as a state flag the runner checks. Sources: https://docs.dbos.dev/python/tutorials/workflow-tutorial ; https://docs.temporal.io/develop/python/cancellation
6. Persist step and iteration counters in the job row so caps survive restart. OpenHands keeps `max_iterations` in persisted state (https://docs.openhands.dev/sdk/guides/convo-persistence); DBOS timeouts persist across restarts (workflow tutorial).
7. Keep scheduling limits and tool scoping outside the model: Hermes confines scripts to one directory, strips API keys from the child env, limits toolsets per job, and forbids cron sessions from creating cron jobs. Relevant to the planned generated-script and broker work. Source: Hermes cron doc above.
8. Keep an append-only attempts table separate from the job row (claimed, running, one immutable terminal state), as Hermes does and OpenHands does with one file per event. Sources: Hermes cron doc; https://docs.openhands.dev/sdk/guides/convo-persistence

## 5. Not verified
- LangGraph durable-execution page body (determinism, task wrapping, pending writes): fetch returned the wrong page.
- Restate exactly-once for external effects, awakeables, cancel API.
- Inngest cancel API and local dev-server weight.
- Hermes one-shot job steering; any resume of an interrupted agent run.
- DBOS dependency list and SQLite concurrency limits.
- OpenHands behaviour for in-flight tool calls on resume.
