# Brain design: engineering practices to adopt (proposal)

| Field | Value |
| --- | --- |
| Date | 2026-12-01 |
| Operator | `abhishek3059` |
| Status | **Proposal.** Design only. Builds nothing, enables no tier, ticks no roadmap item, changes no DEC. |
| Source | `abhishek3059` asked in chat on 2026-12-01 which traditional software engineering practices fit the project, starting from his example of a query object passed to the model with its parameters. Claude Code (`claude-opus-5-5`) answered and wrote this at his request. |
| Related | [brain plan](brain-plan-2026-12-01.md), [overview](overview.md), [job pipeline (DEC-25)](job-pipeline.md), [governance](../governance.md), [AGENTS.md](../../../AGENTS.md) section 7 |

AGENTS.md section 7 forbids abstractions with one implementation and
speculative features. So each practice below is listed only with the gap it
closes in today's code, and the roadmap item that builds it.

## 1. Adopt

### 1.1 Typed model request (the "query object")

**Gap.** A model call is a raw string today:
`request_plan(model, prompt: str, ...)` in
[planner.py](../../../apps/api/src/super_agent_voice/planner.py) and an
inline request body in
[hosted_planner.py](../../../apps/api/src/super_agent_voice/hosted_planner.py).
Policy can check only the prompt's length and the call count
(`policy.check_model_call`). It cannot see what data is inside, where each part came from, or what reply
shape is expected.

**Practice.** One immutable `ModelRequest` value, built only by the context
assembler, and the only thing a model adapter accepts:

| Field | Purpose |
| --- | --- |
| `purpose` | plan, brief, chat; picks limits and the reply schema |
| `model`, `timeout`, `max_tokens` | set by the router from policy limits, never by the model |
| `parts` | ordered context pieces, each with `source` (owner, memory, receipt, tool, web) and `trusted: bool` |
| `data_class` | synthetic or personal; policy refuses personal data to a provider tier that may train on input |
| `reply_schema` | the JSON shape the reply must match; the reply is validated before use |

**Why it matters here.** The research found that taint must follow values,
not only tools ([routing report](research-2026-12-01/03-routing-guardrails.md)).
Per-part `trusted` flags are how that becomes checkable code instead of a
string search. It also lets logs and receipts record a request id and its
shape without the content.

**Build.** Inside R-M.3 (context assembler and model router), whose
description this proposal extends. No new item.

### 1.2 Contract tests between HQ and the core

**Gap.** From R-02.5 on, HQ (TypeScript) calls the core (Python) over
127.0.0.1. Two languages share one API with no shared definition, so a
renamed field fails only at runtime, in a voice call.

**Practice.** One JSON Schema file per message (`delegate_task` request and
reply, job status, brief) checked into the repository. A test on each side
validates its real payloads against the same files.

**Build.** New item R-M.27, built with the first HQ-to-core call.

### 1.3 Outbox for spoken briefs

**Gap.** A result brief must be spoken exactly once, at a pause. A crash, a
reconnect, or a barge-in can lose it or repeat it (a risk the council
named; see [brain plan](brain-plan-2026-12-01.md) section 5, step 5).

**Practice.** The result handler writes each brief to an outbox table in the
same transaction as the receipt. HQ fetches pending briefs, speaks one, and
acknowledges it by id. Unacknowledged briefs are offered again; acknowledged
ones never are.

**Build.** New item R-M.28, after the result handler (R-M.17).

### 1.4 Fuzz tests on the gate

**Gap.** Review rounds on 2026-12-01 found venting phrases that started jobs
only by probing `policy.decide` by hand
([PR 91](https://github.com/abhishek3059/super-agent/pull/91)).

**Practice.** A seeded random test, standard library only, that feeds
`decide` many generated inputs (random strings, mixed types, the reviewers'
probe phrases recombined) and asserts the invariants: it never raises, bad
input never allows, and `delegate_task` never allows without a pending
offer.

**Build.** Added to R-02.7's description, so the gate is ticked only with it.

### 1.5 Correlation ids

**Gap.** One spoken request will cross HQ, the core API, the ledger, the
runner and the brief outbox. Without a shared id, a failure cannot be traced
across the two apps.

**Practice.** HQ creates a turn id; the core records it with the job id on
every log line and receipt. Ids only, never content (REQ-12, REQ-14).

**Build.** New item R-M.29, with the first HQ-to-core call.

## 2. Already in the codebase

| Practice | Where |
| --- | --- |
| State machine | ledger state table `NEXT` in [ledger.py](../../../apps/api/src/super_agent_voice/ledger.py) |
| Command with idempotency key | `delegate_task` to `ledger.create` |
| Ports and adapters | planner model seam, voice adapter seam ([adapter.py](../../../apps/api/src/super_agent_voice/adapter.py)) |
| Dependency injection with fakes | `ScriptedModel` in [planner.py](../../../apps/api/src/super_agent_voice/planner.py), the fake voice adapter |
| Validation at the trust boundary | `policy.admit`, `planner._validate` |
| Decision records | [descisions.md](../../../descisions.md), `docs/approvals/` |

## 3. Not adopted

A generic repository layer over every table, an event bus, a plugin system,
CQRS, and microservices. Each adds a layer with one implementation and closes
no gap above. Revisit only when a second implementation or a second process
actually exists.
