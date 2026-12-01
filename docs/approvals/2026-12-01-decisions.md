# Decisions of 2026-12-01: one UI, turn routing, where the brain lives

Maintainer `abhishek3059` discussed the following in chat with Claude Code
(`claude-opus-5-5`) on 2026-12-01 and asked for it to be recorded so the team
can come back to it. Under [DEC-21](../../descisions.md#dec-21) one
maintainer's approval is enough. Each section says whether it is a decision,
a proposal, or an open question.

This record builds nothing, ticks no roadmap item, and changes no DEC. Nothing
here is measured.

## 1. One UI: `apps/hq/web` stays, `apps/web` goes (decision, direction only)

His words, quoted exactly: "Ok we will remove the voice adapter now".

The quote does not name `apps/web`. This record reads it as his answer to
the recommendation he had just been given: keep `apps/hq/web` as the only UI
and retire the Angular voice console in `apps/web`. It sets direction only.
Deleting `apps/web` needs its own roadmap item and PR (R-R.8). It follows the
[job pipeline design](../design/brain/job-pipeline.md) decided in
[R-M.23](r-m23-job-pipeline-decisions.md): HQ is the face, the core
(`apps/api`) is the brain.

| Part | After |
| --- | --- |
| `apps/hq/web` (React) | The only UI: voice, chat, jobs, companion. |
| `apps/api` (Python) | The brain only: ledger, policy, planner, memory. No UI. HQ calls it over 127.0.0.1 with the token, as in the [R-02.5 route](2026-11-30-decisions.md#r-025-evidence-route). |
| `apps/web` (Angular) | Retired. Its evidence records stay as history. |

Conditions before `apps/web` is deleted:

1. **Order.** HQ voice reaches the core ledger first (R-02.5, R-M.25). Deleting
   earlier leaves no voice path to the ledger.
2. **Voice provider.** HQ voice uses OpenAI Realtime (DEC-23 rule 5, US$5 a
   month cap). The core was built on Gemini Live. Which one stays, or whether
   HQ keeps a provider seam, is **not decided yet**.
3. **Rules.** HQ runs under the [DEC-23](../../descisions.md#dec-23) exception,
   which ends at release unless track H is closed. Once HQ is the only UI, the
   voice and job paths in HQ follow the core rules in
   [AGENTS.md](../../AGENTS.md) section 5, not the exception.
4. **Parity.** HQ already drops audio from an interrupted reply
   (`apps/hq/web/src/voice/call.ts`). Not yet checked against HQ: the stalled
   microphone report (R-01.F10) and the server proving it holds the token
   before the console sends a credential (R-01.F9).
5. **Paperwork.** A roadmap PR adds the removal item. The removal PR fixes the
   Markdown links into `apps/web` (several hundred, counted roughly on
   2026-12-01), the `voice-foundation.yml` workflow, and PH-03 items that name
   the old console (for example R-03.5).

## 2. Turn routing: no separate "verifier" model (proposal)

**His question.** Should a verifier sit between the app and the LLM? It would
identify the query and send it to the right layer: a plain question goes
straight to the model, a question that needs search gets the search tool.

**What exists today.** The planner is not a verifier.

| Piece | What it does | State |
| --- | --- | --- |
| `policy.decide` ([policy.py](../../apps/api/src/super_agent_voice/policy.py)) | Code gate per tool call: allow or deny. Checks the tool is switched on, the user's own words asked for it, and no untrusted text was read earlier in the turn. | Built |
| Planner ([planner.py](../../apps/api/src/super_agent_voice/planner.py)) | Runs inside an admitted job. Turns a task into typed steps. Routing is over by then. | Built |
| Intent gate | Decides whether a turn is a task, chat, or emotional turn. Step 1 of the [planner phase](../design/brain/planner-phase.md), GR-1 and OD-G5 in the [governance design](../design/governance.md). | Designed, not built; OD-G5 approved later the same day ([record](governance-decisions.md#od-g5-approval-2026-12-01)) |
| Model router (R-M.3) | Picks which model handles a turn. | Not built |

**Proposal.**

1. **A model may suggest a route; only code grants access.** If a model
   "verifies and gives access" to a tool, model output grants authority. That
   breaks [REQ-10](../../prd.md#req-10) and opens a prompt injection path. A
   router may only narrow the tools offered. `policy.decide` keeps the final
   say and fails closed.
2. **No extra model call for plain questions or search.** The conversation
   model gets only the tools switched on this turn and chooses through native
   tool calling. `policy.decide` checks every call. A separate router model on
   every spoken turn would add an estimated 0.3 to 1 second (unmeasured).
3. **A real gate only where a wrong guess is costly: starting a job.** Jobs
   spend budget and run in the background. That gate is OD-G5: cheap code
   checks first, and an unclear or emotional turn never starts a job (GR-1).
4. **Search waits for its tier.** Web search is a tier 1 read-only connector
   ([DEC-18](../../descisions.md#dec-18)). It needs R-A.4 (design and security
   review) and R-A.5 (build), which start after PH-02. Search results are
   untrusted; the existing `read_untrusted` flag already blocks
   `delegate_task` and memory writes later in the same turn.

```
user turn
  -> conversation model, given only this turn's enabled tools
       answers directly, or calls a tool
  -> every tool call: policy.decide (code, fails closed)
       search        -> tier 1 read, result marked untrusted
       delegate_task -> intent gate (OD-G5) -> ledger.create -> policy.admit -> job
                        (the planner runs inside the job)
```

**Status.** Proposal, recorded at his request. Its point 3 became the OD-G5
design he approved later the same day
([record](governance-decisions.md#od-g5-approval-2026-12-01)). Not checked: whether the hosted voice model chosen under section 1
calls tools reliably enough for point 2.

## 3. Where the brain lives: two memory stores (open question)

**His question.** Are the RAG layer and vector databases in HQ? What about the
brain structure we designed?

**Facts, read from the code on 2026-12-01.**

| Store | Where | What | Roadmap |
| --- | --- | --- | --- |
| HQ semantic memory | [apps/hq/server/src/memory.ts](../../apps/hq/server/src/memory.ts) | Per-bot notes in local PostgreSQL with pgvector, embedded by a local Ollama (`nomic-embed-text`). Tools `memory_save` and `memory_search`. | R-H.8, code on `develop`, not ticked |
| Core memory | [apps/api/src/super_agent_voice/memory.py](../../apps/api/src/super_agent_voice/memory.py) | Explicit facts and reminders in SQLite, keyword ranking, no vectors. | R-M.13, not ticked; no voice path until R-M.20 |
| Brain design | [memory layers](../design/brain/memory.md), [overview](../design/brain/overview.md) | L0 to L4 (working context, session, profile, day book, library), provenance, forgetting, distiller. | R-M.1 to R-M.22, mostly not started |

The designed RAG layer (R-M.21: FTS5 keyword search plus embeddings, kept in
the core `memory.db`, deleted with their source row) is **not built**. The only
vector store in the repository is HQ's, and it sits outside the brain design:
it is per bot, not per user; it has no provenance, layers, or forgetting
receipts; and it embeds locally, while R-M.21 names an approved cloud provider.

**Recommendation (not decided).** Treat memory the way R-02.F3 treated the
ledger: one store owned by the core, and HQ reads and writes it through the
core API. HQ's pgvector code either becomes the storage behind R-M.21 or is
removed. Open choices for a maintainer:

1. SQLite with FTS5 and stored vectors (as R-M.21 says), or PostgreSQL with
   pgvector (as HQ has).
2. Local embeddings (Ollama, as HQ has) or a cloud provider (as R-M.21 says).
3. Whether HQ bot notes stay a separate scratch area or become L4 library
   records with provenance.

Until those are decided, HQ memory stays under the DEC-23 exception with
synthetic data, and nothing in it counts as brain memory.

## 4. Follow-up

The same day, research on open-source prior art and a council review
produced the [brain architecture and build plan](../design/brain/brain-plan-2026-12-01.md)
(proposal), which answers sections 2 and 3 in more detail.
