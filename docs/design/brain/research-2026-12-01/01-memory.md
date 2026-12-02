# Long-term memory for LLM agents: research report
All sources read 2026-12-01. WebFetch returns small-model summaries of pages; anything I could not see directly is marked UNVERIFIED.

## Maturity snapshot (GitHub API/pages, read 2026-12-01)
| Project | Stars | License | Last push | Open issues | Latest release (as shown) |
|---|---|---|---|---|---|
| Letta | 25.6k | Apache-2.0 | 2026-10-18 | 1 (repo now points to letta-code; V1 server archived on `archive` branch) | none shown on page |
| mem0 | 69.8k | Apache-2.0 | 2026-11-27 | 1048 (API) / 559 (page) | API "latest" is tag ts-v3.3.1 (TS SDK), 2026-09-25; not the Python core |
| Graphiti (Zep) | 33.2k | Apache-2.0 | 2026-12-01 | 579 | API "latest" is mcp-v1.1.5 (MCP server), 2026-11-24 |
| LangMem | 1.8k | MIT | 2026-11-16 | 89 | 0.16.8, 2026-05-14 |
| cognee | 33.8k | Apache-2.0 | UNVERIFIED | UNVERIFIED | v1.6.1, 2026-09-24 |
| A-Mem (paper code) | 1.0k | MIT | 2026-10-28 | 3 | none |

Sources: https://github.com/letta-ai/letta , https://api.github.com/repos/mem0ai/mem0 , https://api.github.com/repos/getzep/graphiti , https://api.github.com/repos/langchain-ai/langmem , https://github.com/topoteretes/cognee , https://api.github.com/repos/WujiangXu/A-mem (all 2026-12-01). Stars measure attention, not quality.

## Letta (MemGPT)
- Tiers (MemGPT paper): main context = read-only system prompt + fixed-size read/write working context + FIFO message queue; external = recall storage (all messages, searchable) + archival storage (arbitrary text, pgvector in the paper). https://arxiv.org/html/2310.08560v2
- Writes: the model edits memory itself through function calls; `request_heartbeat` lets it chain calls. At about 70% of window a "memory pressure" message prompts it to save; at about 100% the queue manager evicts about 50% of messages into a recursive summary. (same source)
- Retrieval: paginated search of recall and archival (embedding retriever). Paper limits: depends on model function calling (GPT-3.5 poor), retriever quality, agent often stops paging early; doc-QA used 50 questions. (same source)
- Current Letta docs: memory blocks have label, description, value, character limit, read_only; always prepended to the prompt; API value set replaces content, last write wins; blocks can be shared across agents; deleting a block removes it from all agents. https://docs.letta.com/guides/agents/memory-blocks
- Newer: "MemFS" git-tracked memory and "Dreaming" background subagents that review conversations after N agent steps or on context compaction; an optional second agent reviews proposed updates before applying. https://docs.letta.com/guides/agents/architectures/sleeptime ; https://docs.letta.com/concepts/memgpt
- Contradictions, forgetting, provenance: not documented on pages I could read. UNVERIFIED. Git tracking implies revision history but I did not confirm how it is exposed.
- Backend: Postgres + pgvector in the paper; current backend UNVERIFIED.

## mem0
- Pipeline (paper): extraction from latest message pair + running summary + last 10 messages (GPT-4o-mini); for each fact, retrieve top-10 similar memories, LLM picks ADD / UPDATE / DELETE / NOOP. Graph variant Mem0g (Neo4j): conflicting edges marked invalid, not deleted. https://arxiv.org/html/2504.19413
- Current README (Apr 2026 algorithm): one LLM call that only ADDs, "nothing is updated or deleted"; retrieval fuses semantic + BM25 + entity matching. Self-reported LoCoMo 92.5, LongMemEval 94.4, from the managed platform with "proprietary optimizations"; harness at mem0ai/memory-benchmarks. https://github.com/mem0ai/mem0
- Conflicting evidence on current behaviour: a GitHub discussion has replies describing ADD-only with MD5 exact dedupe (Jul 2026) and others describing ADD/UPDATE/DELETE/NOOP; unresolved. Replies agree contradictions generally stay side by side and "linking isn't resolution". https://github.com/mem0ai/mem0/discussions/4787
- Paper numbers on LoCoMo (J score, authors' own comparison): full-context 72.9, Mem0g 68.4, Mem0 66.9, Zep 66.0, LangMem 58.1, OpenAI 52.9, A-Mem 48.4; Mem0 about 1.8k tokens per query vs 26k full context. Vendor paper, competitors run by the vendor. https://arxiv.org/html/2504.19413
- Weakness evidence: HaluMem finds memory systems accumulate errors at extraction and update, which propagate to QA (fabrication, errors, conflicts, omissions); Mem0 is among systems tested (per search snippet; exact numbers not read, UNVERIFIED). https://arxiv.org/abs/2511.03506
- Backends: Qdrant mentioned; others not read. Provenance: a third-party code review says lineage from memory IDs back to extracted facts is weak (UNVERIFIED, secondary). https://zby.github.io/commonplace/agent-memory-systems/reviews/mem0/

## Zep / Graphiti
- Three-tier graph: episode subgraph (raw input, lossless, so facts trace to sources), semantic entity/fact subgraph, community subgraph (label propagation). https://arxiv.org/html/2501.13956
- Bi-temporal: edges carry created/expired (ingestion time) and valid/invalid (event time). An LLM compares a new edge with related existing edges; on temporal overlap the old edge's invalid time is set to the new edge's valid time. Old facts are kept, not deleted. (same source; README confirms https://github.com/getzep/graphiti)
- Retrieval: cosine + BM25 + n-hop BFS, then rerank (RRF, MMR, episode-mention frequency, graph distance, cross-encoder). (same)
- Results (Zep's own paper): LongMemEval gpt-4o 71.2% vs 60.2% full context, context 115k to 1.6k tokens, latency about 30s to 3s; but worse on single-session-assistant questions (17.7% drop with gpt-4o) and a knowledge-update drop for gpt-4o-mini (3.36%). The authors criticise DMR as a weak benchmark. (same)
- Backends: Neo4j, FalkorDB, Neptune, an embedded option (README). Weakness: needs a graph DB and many LLM calls per ingest (cost not quantified in sources I read; UNVERIFIED). Mem0 paper reports Zep memory store over 600k tokens per conversation vs about 7k for Mem0 (competitor-reported).

## LangMem (LangChain)
- Types: semantic, episodic, procedural; stored as collections (many records, reconcile on insert) or profiles (one doc updated in place, "easy for users to edit"). https://langchain-ai.github.io/langmem/concepts/conceptual_guide/
- Writes: hot path (agent calls memory tools, adds latency) or background (LLM reflects after conversation ends or goes idle; no latency, higher recall). (same)
- Contradictions: LLM reconciles by delete/invalidate or update/consolidate; over-extraction lowers precision, under-extraction lowers recall. Retrieval weights similarity with importance and strength (recency and frequency). (same)
- Storage: LangGraph store (InMemoryStore loses data on restart; Postgres store for production). https://github.com/langchain-ai/langmem
- Weakness: 58.1 on LoCoMo in Mem0's paper (competitor-run). 89 open issues, last release 0.16.8 on 2026-05-14.

## A-Mem
- Note = content, timestamp, LLM keywords, tags, context description, embedding, links. New note: top-k cosine neighbours, LLM decides links, then LLM may rewrite neighbours' context/keywords/tags in place (original replaced). Retrieval: cosine top-k (default 10). https://arxiv.org/html/2502.12110
- Results: LoCoMo temporal F1 45.85 vs 18.41 baseline, but adversarial 50.0 vs 69.2 (worse). Limits stated: quality depends on LLM, text only, extra LLM cost not analysed. (same) Mem0's paper reports A-Mem at 48.4 J, lowest of its comparison (competitor-run).
- In-place rewrite of old notes means no history; relevant to provenance.

## cognee
- Operations (v1.x): remember, recall, improve, forget. Postgres can hold relational, pgvector, and graph state; Postgres graph labelled "demo feature". https://github.com/topoteretes/cognee
- Forget: item-, dataset-, or everything-level; deletes graph, vector, relational rows and cached session answers; raw files kept; bytes may persist until storage compaction (LanceDB); session-cache cleanup best-effort; empty search is not proof of deletion. https://docs.cognee.ai/core-concepts/main-operations/forget
- Most useful source here for how residue is documented.

## Generative Agents (Park et al.)
- Memory stream in natural language. Retrieval score = recency + importance + relevance, each min-max scaled, weights all 1; recency decay 0.995 per game hour since last access; importance LLM-rated 1-10 at write time; relevance = cosine. Reflection fires when summed importance of recent events passes 150 (about 2-3 times a day); reflections cite supporting memories. Ablation TrueSkill: full 29.89, no reflection 26.88, no memory/plan/reflect 21.21. Limits: missed retrievals, embellishment, drift as memory grows. https://arxiv.org/html/2304.03442

## Benchmark: LongMemEval
- Five abilities: extraction, multi-session reasoning, knowledge updates, temporal reasoning, abstention. ChatGPT (GPT-4o) about 37% lower than offline reading, Coze about 64% lower. Design findings: index per round not per session; key = round + extracted facts (recall +9.4%); time-aware query filtering (+6.8 to 11.3% temporal recall, needs strong LLM); Chain-of-Note reading (up to about +10 points). https://arxiv.org/html/2410.10813

## Product behaviour
- ChatGPT: saved memories stored separately from chats; deleting a chat does not delete the memory; deleted-memory logs kept up to 30 days; temporary chats write nothing. https://help.openai.com/en/articles/8590148-memory-faq
- Claude: memory saved as topics, user can view/edit/delete; background pass merges duplicates and moves outdated lines under a History heading without adding facts; per-project scope; sensitive topics off by default; some data never stored; removed lines kept up to 30 days; deleting a conversation does not delete memories derived from it. https://support.claude.com/en/articles/11817273-use-claude-s-chat-search-and-memory-to-build-on-previous-conversations

## Security: memory poisoning
- MINJA: an attacker with only normal query access injects records that later steer other users' queries; no direct memory write needed. Success rates not read (UNVERIFIED). https://arxiv.org/abs/2503.03704

## Lessons for our layers and distiller
1. Keep raw episodes immutable and derive facts with pointers back (Zep episode tier; Mem0 lineage criticism). Maps to L3 receipts feeding provenance on every record. Sources: Zep paper; zby review.
2. Supersede, do not overwrite or delete: store valid-from/valid-to and the superseding record id (Graphiti edge invalidation; Claude moves outdated lines to History). A-Mem rewrites old notes in place and loses history. Applies to R-M.14/R-M.15.
3. Contradictions are the weak spot in extraction-based systems: HaluMem shows errors accumulate at extract and update; the mem0 thread says linking is not resolution and a human is needed to classify conflicts. Distiller output should stay `inferred`, with conflicts surfaced to the user, not silently resolved. Sources: HaluMem; mem0 discussion 4787.
4. Cheap default retrieval: hybrid FTS5 keyword + embedding, indexed per atomic record with extracted facts added to the key, plus time-aware filtering. LongMemEval measured these gains; Zep and Mem0 both use BM25 plus vectors. Fits SQLite FTS5 at $0.
5. Decay scoring: recency, importance, relevance with importance set at write time; Generative Agents give a baseline (weights 1, decay 0.995). Use to pick which `inferred` records decay (R-M.16). Reflection triggered by accumulated importance rather than every session is an option to limit distiller cost. Sources: Park et al.; LangMem "strength".
6. Forget must cover derived artifacts: embeddings, graph edges, caches, summaries. Cognee documents what forget removes and admits residue (bytes until compaction, best-effort cache cleanup, empty search not proof). ChatGPT and Claude also document that deleting the chat does not delete derived memory. Residue tests should check each derived store and state what is not erased. Sources: cognee docs; OpenAI and Claude help pages.
7. Treat memory writes as an attack surface: MINJA shows ordinary queries can plant records. Distiller and result-handler inputs are untrusted; records derived from web or tool content should carry origin and not be able to create standing orders. Source: MINJA.
8. Profile (single editable doc) for L2, collection for episodes and day book; LangMem separates these on user editability and latest-state-only needs. Letta's last-write-wins on blocks suggests versioned writes in our SQLite store. Sources: LangMem guide; Letta memory-blocks docs.
9. Background distillation, not hot path (LangMem: no latency, higher recall, delayed). Letta's optional review pass before applying is a pattern for a gate. Sources: LangMem guide; Letta sleeptime docs.

## Caveats
- Vendor benchmarks (Mem0 92.5/94.4 LoCoMo/LongMemEval; Zep 71.2%) are self-reported; vendors rerun each other's systems with different numbers; I found no neutral head-to-head. Treat rankings as unverified.
- WebFetch summaries are model-generated; numbers were taken from arXiv HTML summaries and not checked against tables by eye.
