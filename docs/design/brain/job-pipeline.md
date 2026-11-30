# Brain design: job pipeline, HQ shell and executors (proposal)

| Field | Value |
| --- | --- |
| Date | 2026-11-30 |
| Operator | `abhishek3059` |
| Status | **Proposal.** Design only. Builds nothing, enables no tier, ticks no roadmap item, closes no gate, changes no DEC. Nothing here is measured. |
| Decided | 2026-11-30 by `jeevesh2515`: OD-P1 to OD-P6 in the [R-M.23 record](../../approvals/r-m23-job-pipeline-decisions.md), with changes to OD-P2 (creating a job still needs a live session) and OD-P6 (Hermes' built-in tools disabled on every path). The draft in section 12 is now [DEC-25](../../../descisions.md#dec-25). Where this proposal differs, the record wins. |
| Source | `abhishek3059` in chat with Claude Code, 2026-11-30 |
| Related | [planner phase](planner-phase.md), [overview](overview.md), [memory](memory.md), [ask and resume](../ask-and-resume.md), [governance](../governance.md), [agent backend](../agent-backend.md), [DEC-18](../../../descisions.md#dec-18), [DEC-23](../../../descisions.md#dec-23), [DEC-24](../../../descisions.md#dec-24), [HQ README](../../../apps/hq/README.md) |

## 1. Why

The repository has two apps that share no code path.

- Core (`apps/api`, `apps/web`): ledger, policy, planner, memory.
- Jarvis HQ (`apps/hq`): UI, OpenAI Realtime voice, Hermes bots, sandbox, per-bot browser.

[PR #67](https://github.com/abhishek3059/super-agent/pull/67) already records that HQ has no ledger admission path. The owner wants one product: HQ as the face, the core as the brain, and our own job manager so the product does not depend on Hermes. Hermes was only a test of whether an agent works inside the app. It was never meant to be the job manager.

## 2. The flow

```
user speaks
  -> voice model calls delegate_task
       (cheap intent gate in code first; an unclear or emotional
        turn never starts a job, OD-G5)
  -> core: ledger.create (idempotency key) -> policy.admit
  -> state "queued", returns {job_id, state} (target: under a second, unmeasured)
  -> voice acknowledges at once:
       "On it, it's on your screen, I'll tell you when it's done"

  background, as the job's own steps:
  -> orchestrator builds the better prompt and task spec from memory
       (see planner-phase.md)
  -> missing info: state waiting_for_approval (reason input), asked by voice, spoken
       answer read back, resume (see ask-and-resume.md)
  -> planner -> executor -> receipt -> succeeded or failed
  -> result handler writes a short brief (R-M.17)
  -> brief spoken at the next pause
```

Key choice: prompt improvement runs after the acknowledgement, as the job's first step. The user never waits in silence. An orchestrator call can take 3 to 10 s (unmeasured estimate).

## 3. Context across chats

| Context | Scope | Holds | New chat sees |
| --- | --- | --- | --- |
| Conversation | one session | L1 session memory | nothing, it starts clean |
| Job | the job | frozen in the ledger at creation | a status line only |
| User | the user | L2 to L4 memory, assembled per turn | all of it, through the assembler |

A job never depends on the chat that started it. A new chat's turn context is assembled as in [overview](overview.md) section 5.2 (persona, tools, up to 5 job snapshots, memory, recent turns), with the opening brief from section 8. A finished job's brief goes to whichever session of the owner is active, otherwise it waits for the next opening brief. "Published" and "heard" stay separate facts.

**Conflict with R-02.F5.** R-02.F5 (ticked) records each job's voice session and refuses delegate or cancel from a closed or replaced session (`session_stale`). This proposal needs owner-scoped control: any authenticated session of the owner may query or cancel a job by id, and the session id stays as provenance. Changing a ticked fix needs a maintainer decision (OD-P2) and its own roadmap item (R-M.24).

## 4. Async problems in HQ today

Why HQ cannot be the job manager as it is.

| Issue | Where | Effect |
| --- | --- | --- |
| Completion is guessed in the browser tab (not running, not streaming, a reply exists, 1.2 s settle) | `checkTasks` in `apps/hq/web/src/voice/call.ts` | A closed or reloaded tab means the result is never spoken. The server has no record of a task's result. |
| No task-to-result link: `send_task` enqueues into the same chat as everything else | `apps/hq/server/src/voice.ts` | Two tasks on one bot read each other's replies. |
| One turn at a time per bot, and voice always hands work to the bot being called | `enqueue` in `apps/hq/server/src/agent/loop.ts` | A long job blocks every later voice request. |
| The queue is in memory (`queues` Map) | same file | A restart loses queued work. No retry, no idempotency, no unknown-outcome state. |
| No deadline on a turn (`runTurn` has none; only Hermes' 30-minute MCP tool timeout and Interrupt) | `runTurn` in `agent/loop.ts`; the timeout in `apps/hq/server/src/engine.ts` | A hung turn blocks that bot's queue. |
| Interrupt aborts the whole turn, not a named job | `interrupt` and the `aborts` AbortController in `agent/loop.ts` | No per-job cancel or steer (R-03.1). |
| Raw reply text is injected into the voice call as a user-role `[work_landed]` message | `flushNotes` in `call.ts` | Breaks the result-handler rule. Web content a bot read can reach the voice model as if the user said it. |
| Hermes owns the agent loop; HQ sees only its own MCP tools | `apps/hq/server/src/engine.ts` | Hermes' built-in browser and terminal steps bypass `policy.decide`. Only the sandbox and egress proxy limit them (REQ-10 not met). |
| Results land only during a call (calls end at 2 h, `MAX_CALL_MS`) | `MAX_CALL_MS` in `apps/hq/server/src/voice.ts`; notes in `call.ts` | Results that finish later are never spoken. |
| Each bot is a gateway plus a Chrome | host | On a 7.8 GB RAM Windows host with WSL2, an unmeasured estimate of 2 to 3 concurrent bots. |

What works and is kept: voice stays responsive because `send_task` returns at once, bots run in parallel, `autoReply` guarantees handoffs return, and approval cards.

## 5. Proposed split

| Layer | What | Where |
| --- | --- | --- |
| UI and voice | HQ interface, companion, OpenAI Realtime. Visuals kept. | `apps/hq`, kept |
| Brain service | Context assembler, ledger, policy, orchestrator and planner, executors, result handler, notifications | `apps/api`, reached by HQ over 127.0.0.1 with the token (needs R-02.F4) |
| Tools | Behind a broker (section 7) | brain service |
| Sandbox | Reused | `apps/hq/server/src/sandbox.ts` and `sandbox-linux.ts` |

Bots become worker profiles (a prompt plus an allowed tool set), not processes. Concurrency is a ledger-enforced limit, not one queue per bot.

Alternative considered: port the ledger and policy to HQ's Node SQLite. Rejected for now because it rewrites logic that the Python tests cover (OD-P1).

## 6. Executors

The ledger runs a job through an executor adapter.

| Executor | Role |
| --- | --- |
| Our own script worker | The default. |
| Hermes adapter | Optional, for users who have Hermes. Wraps the current HQ path behind the ledger: job id, deadline, receipt. |
| Others, later | For example the PH-05 coding-agent adapter. |

Users never need to know Hermes exists. Ideas worth borrowing from Hermes: the skills format, tool search, prompt structure. Hermes' licence is MIT (copyright 2025 Nous Research), checked on 2026-11-30 against the [`LICENSE`](https://github.com/NousResearch/hermes-agent/blob/main/LICENSE) file on `main` and the `v0.22.2` tag that HQ installs, whose `pyproject.toml` also declares `license = "MIT"`. Code copied or adapted from Hermes must keep its copyright line and the MIT permission notice. Borrowing ideas without copying code needs no notice.

## 7. Capability broker and code-as-action

The worker model writes a short script against our own library. The script runs sandboxed. A broker outside the sandbox does everything that touches the world.

```
worker LLM writes:
    flights = browser.search(from="X", to="Y", date="...")
    browser.fill_passenger(slot("passenger.name"))
    return flights            # JSON

        |  runs in sandbox: no network, no files, no secrets
        |  only exit: one socket to the broker
        v
   +-------------------- broker (outside the sandbox) --------------+
   | for each library call:                                          |
   |   policy.decide -> allow | deny | ask the user                  |
   |   fill slot(...) values itself from the vault                   |
   |   drive the browser (Playwright) or an official API             |
   |   write a receipt to the ledger                                 |
   +-----------------------------------------------------------------+
```

Route order per task: official API first, then browser automation, then hand to the user.

**Invariant: no library call may reach the network, a file, or a secret except through the broker and `policy.decide`. This needs negative tests.**

Working scripts that a maintainer reviews can be saved as reusable skills.

Candidate open-source parts (all licences unverified):

| Need | Candidate | Licence |
| --- | --- | --- |
| Browser control | Playwright | Apache-2.0 (unverified) |
| LLM-driven browsing | browser-use, Stagehand | MIT (unverified) |
| Code-as-action loop | smolagents CodeAct pattern | Apache-2.0 (unverified) |

Each licence must be checked against a primary source and justified per [AGENTS.md](../../../AGENTS.md) section 6 before adoption.

## 8. Credentials

The model never sees a credential.

- Preferred: the user signs in once in the job's sandboxed browser profile (HQ already has take-over and provider sign-in). The session is reused.
- If a password is needed, it lives in an OS vault and the broker types it. The script sees only `slot("site.password")`. It is never in prompts, logs or the ledger.
- One-time codes, CAPTCHAs and identity checks move the job to `waiting_for_approval` (reason `input`) and the user takes over the browser. No CAPTCHA solving.

## 9. Conflicts with current rules

| Plan step | Blocked by | What is needed |
| --- | --- | --- |
| Agent writes and runs scripts | REQ-08 and AGENTS.md section 5 (no arbitrary code beyond the allowed tier). DEC-23 covers only `apps/hq`, with synthetic data plus the operator opt-ins of its rule 2. | A new DEC for sandboxed scripts through a broker, a security design and an independent review. |
| Login with user credentials | DEC-18 puts credential handling in T4, disabled. | A DEC that allows vault-filled login with no model access to the value, or keep only the user-signs-in path. |
| Paying for a ticket | T4 disabled (purchases, money movement). | Stays disabled. The job fills everything up to the payment page and the user presses Pay. |
| Driving third-party sites | Many sites' terms forbid automated use and may block accounts (unverified per site). | Prefer official APIs. Flight APIs are usually paid and the budget is $0 (unverified). Accept or refuse per site. |

## 10. Order of work

1. Read-only: search by browser script, compare, speak a brief. Exercises the whole pipeline with no risky action.
2. Fill but do not submit, with on-device approval, then hand to the user.
3. Saved, reviewed skills.
4. Hermes adapter as an optional executor.
5. Payment automation only if T4 is later approved with its own design.

First slice for HQ: `send_task` creates a ledger job and returns its id. The server marks the job finished from the turn's end, not from the tab. The result handler writes a brief for that job id. The call speaks only briefs. That alone fixes completion guessing, task mixing, lost queues, raw injection and late results.

## 11. Open decisions

| ID | Question | Recommendation |
| --- | --- | --- |
| OD-P1 | Brain service language: Python core over loopback, or port to Node | Python core |
| OD-P2 | Job control scope: change R-02.F5 from session-scoped to owner-scoped | Owner-scoped, session id kept as provenance |
| OD-P3 | Default executor: our script worker, Hermes as optional adapter | Yes, in the order of section 10 |
| OD-P4 | Broker and sandboxed scripts: new DEC (draft below) | Approve after a security design and independent review |
| OD-P5 | Credentials: user-signs-in only, or also vault-filled login | User-signs-in first, vault later by DEC |
| OD-P6 | Hermes' built-in tools under the Hermes adapter: accept containment as their control, or disable them and expose tools only through the broker | Disable for the default path |

OD-G5 (intent gate, see [governance](../governance.md)) still blocks the intent check.

## 12. Draft decision (not in force)

### DEC-25 (draft, superseded)

> Decided 2026-11-30 as [DEC-25](../../../descisions.md#dec-25), with the changes in the [R-M.23 record](../../approvals/r-m23-job-pipeline-decisions.md). The text below is the draft as proposed.

Our own job manager on the core ledger, with sandboxed scripts allowed only through a capability broker.

- **Status:** **Draft. Not decided.** It moves into [descisions.md](../../../descisions.md) only when a maintainer approves it (R-M.23).
- **Rationale:** HQ cannot be the job manager (section 4), and the product should not depend on Hermes. Code-as-action needs a hard boundary that the model cannot cross.
- **Rules:** (1) Jobs run through the core ledger and executor adapters. (2) A generated script may run only in the sandbox, and reaches the network, files and secrets only through the capability broker. (3) Every broker call passes `policy.decide`, fail closed. (4) No T4: no purchases, money movement or permanent deletion. (5) A credential never enters a model context. (6) It enables no tier by itself.
- **Alternatives and trade-offs:** (a) Keep Hermes as the job manager: least work, but no ledger, no per-job control, and REQ-10 not met. (b) Port the ledger to Node: one language, but rewrites tested logic. (c) This draft: more work, one source of truth.
- **Implications:** [DEC-18](../../../descisions.md#dec-18) and [DEC-23](../../../descisions.md#dec-23) stay in force. Needs R-A.10 and R-A.11 before any script runs for real.
- **Source evidence:** `abhishek3059` in chat with Claude Code, 2026-11-30.
- **Reopen:** The broker is bypassed in a test, a provider or site term blocks the approach, or a maintainer asks to return to Hermes-only.

## 13. What this does not change

No code, no DEC, no tier, no gate, no tick. HQ visuals stay as they are. DEC-23 stays in force for `apps/hq` as it is.
