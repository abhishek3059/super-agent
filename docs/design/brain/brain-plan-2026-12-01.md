# Brain design: architecture and build plan from prior art (proposal)

| Field | Value |
| --- | --- |
| Date | 2026-12-01 |
| Operator | `abhishek3059` |
| Status | **Proposal.** Design only. Builds nothing, enables no tier, ticks no roadmap item, changes no DEC. Nothing here is measured. |
| Method | Five research agents (Claude Sonnet 5.5, one Claude Haiku 5.5) read open-source projects and papers on 2026-12-01. A four-member council (Architect, Skeptic, Pragmatist, Researcher; Sonnet 5.5) answered independently, then reviewed each other anonymously. Claude Opus 5.5 chaired and wrote this. |
| Sources | [briefing](research-2026-12-01/00-briefing.md), [memory](research-2026-12-01/01-memory.md), [voice and async jobs](research-2026-12-01/02-voice-async.md), [routing and guardrails](research-2026-12-01/03-routing-guardrails.md), [durable jobs](research-2026-12-01/04-durable-jobs.md), [storage](research-2026-12-01/05-storage.md). Each report cites a URL and read date per claim and marks what it could not verify. Several pages were read through a summarising fetcher, so quote a primary source before relying on a figure. |
| Related | [job pipeline (DEC-25)](job-pipeline.md), [memory layers](memory.md), [overview](overview.md), [planner phase](planner-phase.md), [governance](../governance.md), [2026-12-01 decisions](../../approvals/2026-12-01-decisions.md) |

## 1. Decision in one paragraph

Build the brain as one Python core that owns every piece of state, with HQ
as the only face. A model may suggest; only code grants. Ship the thinnest
voice-to-ledger-to-spoken-brief slice first, with no new memory work, and
prove it with one scripted end-to-end test. Then add memory as immutable,
provenance-tagged records in SQLite with FTS5 behind one `MemoryStore`
interface. Vectors, the distiller, and any classifier wait for a measured
need.

## 2. What the research says (short)

| Question | Finding | Source |
| --- | --- | --- |
| Can a model grant tool access? | No surveyed system lets a model verdict be the permission authority. Proven patterns keep code as grantor: CaMeL, Action-Selector, Dual LLM, OpenAI `is_enabled`, Meta Rule of Two. | [03](research-2026-12-01/03-routing-guardrails.md) |
| Is a per-turn router model needed? | Embedding routers cost milliseconds; LLM judges about 1 s. No published accuracy for task vs chat vs emotional turns. Classifiers lower attack success (17.6% to 7.5%) but never to zero. | [03](research-2026-12-01/03-routing-guardrails.md) |
| Where does taint matter? | After untrusted input, no consequential action. Plan-based patterns still let tainted values change arguments, so taint must follow values, not only tools. | [03](research-2026-12-01/03-routing-guardrails.md) |
| How do voice agents run background work? | Pipecat's delegate pattern: a fast frontend whose only tool returns at once; only marked backend lines are spoken. LiveKit wraps progress notes "still running, do not invent" and coalesces late results. Barge-in must not cancel a job. | [02](research-2026-12-01/02-voice-async.md) |
| Deliver a result when the user is idle? | Gemini Live has `WHEN_IDLE`. OpenAI Realtime has nothing built in; the app must gate `response.create` and truncate played audio after barge-in. | [02](research-2026-12-01/02-voice-async.md) |
| Own ledger or a framework? | No engine gives exactly-once for external effects; all need idempotent steps. LangGraph's SQLite saver is "for development"; Temporal, Inngest and Restate need servers (Inngest SSPL, Restate BUSL). DBOS (MIT, in-process) is the nearest alternative. Own SQLite ledger is reasonable. | [04](research-2026-12-01/04-durable-jobs.md) |
| How should memory change over time? | Keep raw episodes; supersede facts with valid-from and valid-to, never overwrite (Graphiti). In-place rewrites lose history (A-Mem). Extraction errors compound (HaluMem). Memory can be poisoned through ordinary queries (MINJA). | [01](research-2026-12-01/01-memory.md) |
| What does forget really erase? | cognee documents residue in files, compaction and caches. ChatGPT and Claude keep removed memories up to 30 days and keep memory derived from a deleted chat. | [01](research-2026-12-01/01-memory.md) |
| Which store? | sqlite-vec has Windows and macOS wheels, Apache-2.0 or MIT, but is pre-1.0 (0.1.9). FTS5 plus sqlite-vec with rank fusion has a public example. pgvector has no official Windows binary and needs a server. | [05](research-2026-12-01/05-storage.md) |
| Cloud embeddings? | Gemini's free embedding tier may use inputs to improve Google products, with human review. | [05](research-2026-12-01/05-storage.md) |

## 3. Architecture

```
HQ web (React)  --- OpenAI Realtime voice, chat, jobs view
   |  tools offered to the voice model: delegate_task, job_status, cancel_job, remember_fact
   |  brief gate: speaks a brief only when idle, never mid-reply  (HQ owns audio timing)
   v  127.0.0.1 + token
Core API (apps/api, Python)  --- owns all state
   policy.decide(tool, turn)      every tool call, code only, fails closed
     +- intent(turn)              only on the delegate_task branch: task | chat | unsure
   policy.admit -> ledger (SQLite) -> runner -> planner -> executor seam
                                                     (own script worker; Hermes optional)
   receipt -> result handler -> brief queue -> HQ   (brief built from receipt fields only)
   MemoryStore (add, search, supersede, forget) -> memory.db (SQLite + FTS5; vectors later)
HQ per-bot pgvector memory: HQ scratch only, never read by core, never called brain memory
```

Four seams keep the likely changes in one place each:

| Seam | Lives in | Changes it absorbs later |
| --- | --- | --- |
| `intent(turn)` | `policy.py`, called only from the `delegate_task` branch of `decide` | rules today; an embedding or small-model body after a labelled set exists |
| `MemoryStore` | core | FTS5 today; sqlite-vec or another embedder later |
| Executor | runner | own script worker; Hermes; sandboxed scripts after R-A.10 |
| Brief delivery | HQ | OpenAI Realtime today; Gemini `WHEN_IDLE` or another provider later |

Peer review flagged that four seams invite abstraction before a second
implementation exists. Rule: each seam is a plain function or a small class
with one implementation until a second one is actually built.

## 4. Rules the design keeps

1. **Code grants, models suggest.** `policy.decide` is the only allow. No
   router or verifier model decides access.
2. **The intent gate fails closed.** `unsure` starts no job. Version one is
   rules plus the explicit-ask requirement; when unsure, the voice model asks
   "want me to start that?" and only the owner's spoken yes in a live session
   creates the job (GR-1 by construction).
3. **Briefs are untrusted.** All four reviewers named this gap. A brief is
   built from receipt fields (state, counts, a bounded summary), has a length
   and character limit, and the turn that speaks it is marked
   `read_untrusted`, so `policy.decide` blocks `delegate_task` and memory
   writes in that turn.
4. **No raw worker output reaches the voice model.**
5. **Barge-in never cancels a job.** Cancel is an explicit tool with a
   duplicate guard.
6. **Memory records are immutable.** Every row carries `origin`,
   `source_ref`, `valid_from`, `valid_to`, `superseded_by`. A correction
   writes a new row and closes the old one. These columns exist from the
   first memory PR even before anything reads them (a one-way door).
7. **One memory store answers queries.** One forget path, one set of
   residue tests.
8. **The distiller is a poisoning path.** It comes last, never reads
   sessions that read untrusted text, writes only `inferred` rows into
   quarantine, and a row reaches context only after the owner confirms it.

## 5. Build plan

Each step is one PR. Sizes are council estimates, not measured.

| # | Step | Roadmap | Size |
| --- | --- | --- | --- |
| 1 | **Acceptance test first.** A scripted HQ voice session (synthetic audio or text injection) that delegates a job, kills the core mid-job, restarts, and ends with the job `unknown`, not replayed, and exactly one spoken brief for a second job that completes. Fails today. | R-02.5 | 1 d |
| 2 | HQ `send_task` creates a core ledger job over 127.0.0.1 with the token and returns the job id at once, instead of handing work to the Hermes text agent (`apps/hq/server/src/voice.ts`). Owner-scoped `job_status` and `cancel_job`. | R-M.24, R-M.25, R-02.5 | 2 d |
| 3 | Ledger check against prior art. `unknown` on restart already exists (`ledger.py`) and the claim is atomic. Add only what step 1 shows is missing: a stale-worker fence on writes after a reclaim, and step counters in the job row. | R-03.2 (part) | 0.5 to 1 d |
| 4 | Result handler: a template brief from receipt fields, bounded, marked untrusted (rule 3). Not an LLM. | R-M.17 | 1 d |
| 5 | HQ brief gate on OpenAI Realtime: one queued brief per job, released after about 1.5 s of no user speech with no response in flight, dropped and requeued on barge-in, played audio truncated. Timing to be measured. | R-02.5 | 1 d |
| 6 | `intent(turn)` rules plus spoken confirm, inside `decide`. Start logging labelled owner turns (synthetic until R-M.7) for a later measurement. | R-02.7 slice 2b (OD-G5) | 1 d |
| 7 | Memory, first slice: `MemoryStore` over core `memory.db`, SQLite FTS5, explicit facts and an L2 profile document, with the rule 6 columns. Wired to HQ voice. | R-M.20, R-M.13 | 2 d |
| 8 | Episodes and supersession: keep raw session text as immutable episodes; facts point back to them. Forget with residue tests that cover FTS indexes and caches. | R-M.7, R-M.21 (part) | 2 to 3 d |
| 9 | Vectors, only if a logged recall test shows FTS5 misses more than an agreed share of real queries: sqlite-vec plus rank fusion, local embedding model. | R-M.21 | 2 d |
| 10 | Distiller, last, under rule 8. | R-M.12 | later |

**Guard against drift (Skeptic, ranked #1 risk at about 55%):** nothing from
step 7 onward merges until step 1's test passes.

## 6. Adopt and refuse

| Adopt | From | Refuse | Why |
| --- | --- | --- | --- |
| Delegate tool that returns at once; only marked lines spoken | Pipecat | A per-turn verifier or router model | adds latency; no accuracy data; a model must not grant access |
| "Still running, do not invent" progress notes; coalesced late results | LiveKit | Graph database (Graphiti, Neo4j) | needs a server; two maintainers, $0 |
| `unknown` on restart, no replay; per-job toolsets; no recursive scheduling | Hermes cron | In-place memory rewrites | loses history (A-Mem) |
| Valid-from and valid-to supersession; immutable episodes | Graphiti | LangGraph, Temporal, Inngest, Restate as the ledger | dev-only saver or a server or a non-OSI licence |
| Profile document plus collections; background writing | LangMem | PostgreSQL + pgvector for the brain | no official Windows binary; second store in the forget path |
| Hybrid FTS5 and vectors with rank fusion, per-round keys plus extracted facts | Willison, LongMemEval | Gemini free-tier embeddings for personal data | inputs may be used for training |
| Code-only permission, per-value taint as a target | CaMeL, Rule of Two | CaMeL itself | unmaintained research code, about 2.8x tokens |

## 7. Minority report

The Skeptic proposed leaving HQ's pgvector memory as it is and moving only
the ledger and the brief path under the core. It wins if steps 1 to 6 take
longer than about a month, because memory work then cannot block the voice
slice. The plan already defers memory to step 7, so this only matters if
someone starts moving HQ memory early.

The Pragmatist and Skeptic would put no intent gate at all beyond a spoken
confirm on every job. The council kept rules plus confirm-when-unsure,
because a confirm on every job may annoy the owner into turning it off
(Skeptic review, about 40%).

## 8. Open questions for a maintainer

1. Voice provider: OpenAI Realtime (current HQ, US$5 cap) or Gemini Live
   (native `WHEN_IDLE`, free tier trains on input).
2. Embeddings when step 9 comes: local (nomic-embed-text, bge-small) or a
   paid cloud API. Free tiers are out for personal data.
3. HQ per-bot pgvector rows: keep as HQ scratch, or migrate into core with
   provenance, or delete.
4. Recall threshold that triggers step 9, and the confirm friction that
   triggers a classifier for step 6.
5. Per-value taint tracking (CaMeL-style) is a target, not scheduled. When.
6. SQLite single-writer contention between the runner and memory writes:
   separate database files (as today) or one; not measured.
