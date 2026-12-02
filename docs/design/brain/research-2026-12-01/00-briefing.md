# Council briefing: how to build a robust brain for super-agent

## Question
What architecture and build order should super-agent use for its "brain" (turn routing, job pipeline, memory, retrieval), given the facts gathered from open-source projects below? Output feeds a design plan and roadmap PR that two maintainers will act on. A good answer: a concrete architecture (components, who owns what data, the trust boundaries) plus an ordered build plan of 5-10 steps, each small enough to be one PR, with what to adopt from prior art and what to refuse.

## The product
Voice-first personal assistant ("JARVIS") for one owner. Two maintainers, $0 budget (approved exceptions: OpenAI voice up to US$5/month, Anthropic worker up to US$5/month), Windows and macOS, single machine, local-first. Prompt injection is the main threat. Rules: limits live in code not the model; fail closed; voice is not identity; local APIs on 127.0.0.1 with a token; no real personal data in cloud free tiers that train on input.

## Already decided (do not relitigate)
- One UI: `apps/hq/web` (React, Jarvis HQ: realtime voice via OpenAI Realtime, chat, bots, companion). Direction: the old Angular console `apps/web` is to be retired, but only after HQ voice reaches the core ledger (deletion not yet approved as a roadmap item).
- `apps/api` (Python) is the brain: ledger, policy, planner, memory. HQ calls it over 127.0.0.1 with a token.
- DEC-25 (job pipeline): voice model calls `delegate_task` -> core `ledger.create` (idempotency key) -> `policy.admit` -> returns {job_id, state} at once -> voice says "on it" and keeps talking. Job runs in background: orchestrator builds a better prompt from memory, missing info -> state `waiting_for_approval`, asked by voice, resume -> planner -> executor -> receipt -> result handler writes a short brief -> spoken at next pause, never raw worker output. Query/cancel are owner-scoped; creating a job needs a live session. Our own script worker is the default executor; Hermes optional with its built-in tools disabled.
- Proposal on routing (2026-12-01, not final): no separate per-turn "verifier" model. Conversation model gets only this turn's enabled tools and chooses via native tool calling; `policy.decide` (code) grants or denies every call; a real intent gate only for starting a job (open question OD-G5: must understand intent and emotional meaning; emotional or social turns never start a job).

## What exists in code today
- Core ledger (SQLite, 8 states, idempotency keys, revisions, receipts, stale-session rejection, hung-tool timeouts), `policy.admit` (schemas, sizes, deadlines, steps, retries, budget), `policy.decide(tool, turn)` (tool enabled? user's own words asked for memory writes? untrusted text read earlier this turn blocks delegate_task and memory writes), planner emitting typed bounded steps, hosted OpenAI-compatible planner client, handshake auth.
- Core memory: explicit facts and reminders only (SQLite, keyword ranking, no vectors). Not yet wired to voice.
- HQ: separate per-bot memory in local PostgreSQL + pgvector with local Ollama embeddings (nomic-embed-text). Outside the brain design: per bot, no provenance, no forgetting receipts.
- Designed, not built: memory layers L0 working context, L1 session, L2 profile/standing orders, L3 day book (from verified receipts), L4 library; provenance on every record; inspect/correct/forget with residue tests; a session-end "distiller" that writes `inferred` records; context assembler and model router; result handler; R-M.21 hybrid retrieval (FTS5 + embeddings in core memory.db).

## Facts gathered on 2026-12-01 (full cited reports in the same folder: 01-memory.md, 02-voice-async.md, 03-routing-guardrails.md, 04-durable-jobs.md, 05-storage.md)

Memory (01):
- Graphiti/Zep: raw episodes kept losslessly; facts as edges with valid/invalid times; contradiction invalidates the old edge, never deletes; retrieval cosine + BM25 + graph BFS + rerank; needs a graph DB. LongMemEval 71.2% vs 60.2% full context (gpt-4o).
- mem0 (69.8k stars): extract -> compare with top-10 similar -> ADD/UPDATE/DELETE/NOOP in the paper; current README says ADD-only with hybrid retrieval; community notes contradictions stay side by side. HaluMem: extraction and update errors accumulate and carry into answers. Benchmarks are vendor self-reported.
- Letta/MemGPT: model edits its own memory blocks via tools, last write wins; background "sleeptime" agents with optional review. A-Mem rewrites old notes in place (no history) and does worse on adversarial questions.
- LangMem: profile (one editable doc) vs collections; background writing adds no latency and has higher recall than hot-path.
- Generative Agents: retrieval score = recency + importance + relevance; reflection triggered by accumulated importance; ablation shows it helps.
- LongMemEval: index per round, add extracted facts to the key (+9.4% recall), time-aware filtering.
- cognee `forget` documents residue (raw files, compaction, caches). ChatGPT and Claude: deleting a chat does not delete memory derived from it; removed memories kept up to 30 days.
- MINJA: attackers can plant memory records through ordinary queries.

Voice and async (02):
- Pipecat `LLMWithBackend` (alpha): fast frontend has only a `delegate` tool that returns at once; backend runs tools; only backend messages marked `>>` are spoken, others are silent notes the frontend can use to answer "how is it going?". Silence nudges cannot work with speech-to-speech models.
- Pipecat: tool calls cancelled on barge-in by default; `cancel_on_interruption=False` makes them async; late results injected and trigger a new LLM run. LiveKit: progress notes wrapped "task still running, DON'T make up information"; late results coalesced; cancel tool by call id; duplicate-call guard.
- Gemini Live: NON_BLOCKING functions with result scheduling INTERRUPT / WHEN_IDLE / SILENT. OpenAI Realtime: no built-in "deliver when idle"; app must gate `response.create` itself and truncate played audio after barge-in.
- OpenAI chat-supervisor demo blocks on the supervisor call; it is a filler-phrase demo, not background jobs.
- Home Assistant: optional local intents matched deterministically before the LLM; OVOS runs the LLM only after skills fail.

Routing and guardrails (03):
- No surveyed system lets a model verdict be the permission authority. Proven "model suggests, code grants": CaMeL (interpreter tracks provenance, per-call policy; AgentDojo attacks 300 -> 0 at ~2.8x tokens, 77% vs 84% task success), Action-Selector pattern, Dual LLM controller, OpenAI `is_enabled`, Invariant trace rules, Meta Rule of Two (at most two of: untrusted input, private data, state change, external communication).
- Design-patterns paper: after untrusted input, no consequential actions; plan-based patterns still let tainted data change arguments -> taint must be per value, not only per tool.
- Classifiers as extra layer only: Prompt Guard 2 (22M model ~19 ms on A100) cut attack success 17.6% -> 7.5%; LLM auditor to 2.9%; combined 1.75%. "99% is a failing grade."
- Routers: semantic-router (embeddings, threshold returns None, ms-scale, no published accuracy). RouteLLM is cost routing, not safety. LLM-judge checks ~1 s. No published accuracy for task vs chat vs emotional classification; must build a labelled set and measure.
- OpenAI Agents SDK input guardrails run in parallel by default, so tools may run before a tripwire.

Durable jobs (04):
- Nothing gives exactly-once for external side effects; every engine requires idempotent steps. Own SQLite ledger judged reasonable.
- LangGraph SqliteSaver is "for development"; `interrupt()` re-runs the node on resume. Temporal/Inngest/Restate need servers (Inngest SSPL, Restate BUSL). DBOS (MIT) is in-process, SQLite supported but Postgres recommended; nearest alternative.
- Hermes Agent cron (MIT): attempts claimed -> running -> one immutable terminal state; interrupted run marked `unknown` and paused for review; script path confinement, sanitized env, per-job toolsets, no recursive scheduling.
- litequeue: claim-id fence so a stale worker cannot overwrite a newer attempt. OpenHands: counters persisted in state; append-only events.
- Lessons: store idempotency key before the call; append-only attempts table; on restart mark running as `unknown`, do not replay; persist the ask-question pause and release the worker; cooperative cancel between steps plus hard per-step timeout.

Storage (05):
- sqlite-vec: Apache-2.0/MIT, pre-v1 (0.1.9), Windows and macOS wheels, brute force (1M x 128d ~17 ms). FTS5 + sqlite-vec + reciprocal rank fusion example exists (Willison 2024).
- pgvector: no official Windows binary, needs a Postgres server.
- LanceDB embedded, Apache-2.0 (AnythingLLM default). Mem0 default Qdrant; Open WebUI slim default pgvector.
- Embeddings: nomic-embed-text 768d Apache-2.0 274 MB; bge-small 384d MIT; bge-m3 1024d MIT. Gemini embedding free tier: Google may use unpaid inputs to improve products and humans may review them.

## Open questions the council should answer
1. Turn routing: confirm or overturn "native tool calling + code gate, intent gate only for job creation". What is the intent gate made of (rules, embedding classifier, small LLM, explicit user action)?
2. Memory model: which prior-art ideas to adopt (immutable episodes, valid-from/to supersession, profile doc, background distiller with review) and which to refuse; how to keep the distiller from being a memory-poisoning path.
3. Storage: one core-owned store. SQLite + FTS5 + sqlite-vec vs PostgreSQL + pgvector; local vs cloud embeddings. What happens to HQ's pgvector code.
4. Delivering job results by voice on OpenAI Realtime (no WHEN_IDLE): how.
5. Ledger hardening from prior art (unknown-on-restart, claim fence, attempts table).
6. Build order: what is the smallest first slice that proves the brain end to end, and what waits.
