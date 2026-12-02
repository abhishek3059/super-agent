# 05 Storage for small local RAG and agent memory

Research date: 2026-12-01. All facts were read from the cited page on the date shown in the table. Anything not confirmed is marked **UNVERIFIED**. No design choice is made here.

## 1. sqlite-vec (asg017)

| Item | Finding | Source (read 2026-12-01) |
|---|---|---|
| Licence | Apache-2.0 or MIT (dual). Repo has LICENSE-APACHE and LICENSE-MIT. | https://github.com/asg017/sqlite-vec |
| Status | README: "sqlite-vec is a pre-v1, so expect breaking changes!" | https://github.com/asg017/sqlite-vec |
| Latest stable | 0.1.9, released Mar 31, 2026 | https://pypi.org/project/sqlite-vec/ |
| Pre-release | 0.1.10a4, May 18, 2026 (pre-release, not latest stable) | https://pypi.org/project/sqlite-vec/ |
| Docs version string | v0.1.10-alpha.4; docs say "This documentation is a work-in-progress!" | https://alexgarcia.xyz/sqlite-vec/ |
| Platforms | "runs anywhere SQLite runs (Linux/MacOS/Windows, in the browser with WASM...)"; code is "pure C, no dependencies" | https://github.com/asg017/sqlite-vec |
| Python wheels (0.1.9) | Windows x86-64; macOS 11.0+ ARM64; macOS 10.6+ x86-64. Wheel tag py3. | https://pypi.org/project/sqlite-vec/ |
| Python install | `pip install sqlite-vec` | https://github.com/asg017/sqlite-vec |
| Benchmarks (published) | Blog dated Aug 1, 2024 (v0.1.0, "first stable release"). Machine: Mac M1 mini, 8GB. Brute force only. sift1m (1M x 128d, k=20): 17 ms sqlite-vec static, 33 ms vec0 (8192\|2048), 136 ms numpy, 10 ms Faiss. GIST1M first 500k (960d): 41 ms / 87 ms. 100k vectors on disk: most small-dim queries under 75 ms; 3072d float 214 ms. 1M float vectors: none under 100 ms at any tested dim; 192d 192 ms. Author's own caveat: "Benchmarks rarely ever reflect real-world performance." | https://alexgarcia.xyz/blog/2024/sqlite-vec-stable-release/index.html |
| Binary quantization | Cited "32x reduction" in storage and "~10x faster queries" at "5-10% loss of quality" (model-dependent). ~95% accuracy after binary quantization is an anecdotal estimate by the author. | same as above |
| Hybrid search example | Not in the README or docs pages read. The README sample is KNN only (`match` + `order by distance`). | https://github.com/asg017/sqlite-vec ; https://alexgarcia.xyz/sqlite-vec/ |
| FTS5 + RRF example | Simon Willison's post (Oct 4, 2024): a KNN CTE on sqlite-vec plus an FTS5 CTE, each ranked with `row_number()`, combined in a full outer join with `1.0 / (:rrf_k + rank)` and weights `:weight_fts` and `:weight_vec`. Rank fusion is chosen because vector distances and FTS scores are not comparable. The RRF constant is a bind parameter (value not given). | https://simonwillison.net/2024/Oct/4/hybrid-full-text-search-and-vector-search-with-sqlite/ |
| Independent hybrid library | scrydb (arXiv preprint): lexical search on FTS5, semantic search on sqlite-vec, with rank fusion. MIT licence per the search summary. **UNVERIFIED**: I did not open the paper or repo. | https://arxiv.org/pdf/2608.24060 (search summary only, read 2026-12-01) |
| Version gap | The docs site shows v0.1.10-alpha.4 while PyPI latest stable is 0.1.9. Pin an exact version and confirm which one is installed. | both sources above |

Note: the sqlite-vec GitHub page shows no release badge or version, so the docs and PyPI are the only version sources used.

## 2. SQLite FTS5 (for hybrid search)

| Item | Finding | Source (read 2026-12-01) |
|---|---|---|
| Availability | Included in the amalgamation from 3.9.0 (2015-10-14). Source-tree builds need `--enable-fts5`, or define `SQLITE_ENABLE_FTS5`. | https://sqlite.org/fts5.html |
| Ranking | `bm25()`: smaller is better; multiplied by -1 so ascending sort gives best first. k1=1.2, b=0.75 fixed. Column weights accepted. | https://sqlite.org/fts5.html |
| Hybrid / RRF in SQLite docs | Not found in the first 100,000 characters of the page read. The rest of the page (71,989 chars) was not read. **UNVERIFIED** that the official docs have no fusion example. | https://sqlite.org/fts5.html |
| Python stdlib | Python's bundled `sqlite3` depends on the SQLite build; FTS5 availability on Windows and macOS builds was **not checked**. | not checked |

RRF reference formula (Spanner doc, a non-SQLite source, used only for the constant convention): score = sum of 1/(k + rank), common k = 60. https://docs.cloud.google.com/spanner/docs/hybrid-full-text-vector-search (read via search summary only, 2026-12-01).

## 3. pgvector

| Item | Finding | Source (read 2026-12-01) |
|---|---|---|
| Licence | **UNVERIFIED**: the licence text was not extracted from the fetched page. Check the repo's LICENSE file directly. | https://github.com/pgvector/pgvector |
| Latest version | v0.8.7 is the version in the install docs. Release date not stated on the page. | https://github.com/pgvector/pgvector |
| Windows install | No official prebuilt Windows binary on the page. Primary method is build from source with MSVC and `nmake /F Makefile.win`, run from an "x64 Native Tools Command Prompt". Conda-forge is "community-maintained". Known issues: `C2196` error, missing `postgres.h` (fix `PGROOT`), and an unresolved symbol on PostgreSQL 17.0 to 17.2 (fix: 17.3+). | https://github.com/pgvector/pgvector |
| Dimension limits | vector: 16,000 dims column; HNSW and IVFFlat index max 2,000 dims. halfvec: 16,000 column; 4,000 index. | https://github.com/pgvector/pgvector |
| Dependency | Needs a running PostgreSQL server; the project is then a server process, not an in-process library. | inferred from the repo page; **UNVERIFIED** wording check |

768 dims (nomic-embed-text v1.5 default) is under the 2,000-dim HNSW limit.

## 4. Embedded alternatives: LanceDB and Chroma

| Item | LanceDB | Chroma |
|---|---|---|
| Licence | Apache-2.0 (repo and PyPI classifier) | Apache-2.0 (repo and PyPI) |
| Latest release | lancedb 0.42.1, listed as Nov 30, 2026 | chromadb 1.5.9, May 5, 2026 |
| Embedded (no server) | Yes: "runs in your application's process; your data can live on local disk or in object storage." | Quick-start uses an in-memory client, "Can add persistence easily!" Persistence API details (PersistentClient) not on the page read. **UNVERIFIED** how to enable local persistence. |
| Windows wheel | win_amd64, cp311 abi3 | win_amd64, cp39 abi3 |
| macOS wheel | macosx_11_0_arm64 (and Linux wheels) | macOS 11+ ARM64 and 10.12+ x86-64 |
| Windows notes | Not stated on page | Repo has Dockerfile.windows; no Windows install notes on page |
| Sources | https://github.com/lancedb/lancedb ; https://pypi.org/project/lancedb/ | https://github.com/chroma-core/chroma ; https://pypi.org/project/chromadb/ |

Neither is SQLite-based, so both would add a second store alongside the ledger.

## 5. What personal-AI apps use for storage

| App | Default storage | Local or cloud embeddings | Licence | Source (read 2026-12-01) |
|---|---|---|---|---|
| AnythingLLM | LanceDB (default vector DB); AnythingLLM native embedder (default) | Native embedder by default | MIT | https://github.com/Mintplex-Labs/anything-llm |
| Reor | LanceDB (vector store) | Local: Ollama and Transformers.js; "should run models locally by default". Repo **archived by owner on Mar 7, 2026**. | AGPL-3.0 | https://github.com/reorproject/reor |
| Open WebUI | Env doc: `VECTOR_DB defaults to pgvector` for the slim Docker build only. Full default **UNVERIFIED** (page truncated). | Default model **UNVERIFIED** | Open WebUI License (keeps branding) | https://github.com/open-webui/open-webui ; https://docs.openwebui.com/reference/env-configuration/ |
| Khoj | **UNVERIFIED**: README does not name the DB or embedding location. Self-host docs at https://docs.khoj.dev/get-started/setup (not read). | **UNVERIFIED** | AGPL-3.0 | https://github.com/khoj-ai/khoj |
| Mem0 (OSS) | Docs: "If no configuration is supplied... `Qdrant` will be used as the vector database." Note: the page does not confirm the Python SDK scope. | "OPENAI_API_KEY: Default LLM and embedder provider" in self-host server env | Apache-2.0 **UNVERIFIED** (not checked) | https://docs.mem0.ai/components/vectordbs/overview ; https://docs.mem0.ai/open-source/setup |
| Letta (self-host) | Postgres in Docker volume; pgvector required only for "your own Postgres"; SQLite not mentioned. Docs say the Docker image "is no longer an actively maintained or supported Letta product surface." | Embedding model must be given explicitly; no default named | **UNVERIFIED** | https://docs.letta.com/guides/selfhosting |

## 6. Local embedding models

| Model | Params | Dims | Max input | Licence | Size / runtime | Source (read 2026-12-01) |
|---|---|---|---|---|---|---|
| nomic-embed-text v1.5 | ~0.1B (F32 tensor) | 768 default; Matryoshka 512, 256, 128, 64 | 8192 tokens (native >2048) | Apache-2.0 | Ollama tag: 274 MB, "2K context window" on Ollama listing; `ollama pull nomic-embed-text` | https://huggingface.co/nomic-ai/nomic-embed-text-v1.5 ; https://ollama.com/library/nomic-embed-text |
| bge-m3 | not stated on page | 1024 | 8192 tokens | MIT | Ollama or GGUF: "321 models" quant list on HF page; **Ollama availability UNVERIFIED** | https://huggingface.co/BAAI/bge-m3 |
| bge-small-en-v1.5 | 33.4M | 384 | 512 | MIT | not checked | https://huggingface.co/BAAI/bge-small-en-v1.5 |
| all-MiniLM-L6-v2 | 22.7M | 384 | 256 word pieces (training capped at 128) | Apache-2.0 | not checked | https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2 |

English-only note: bge-small-en-v1.5 is English-only by name; the page read did not state multilingual support.

## 7. Cloud embedding APIs (Gemini)

| Item | Finding | Source (read 2026-12-01) |
|---|---|---|
| Model | gemini-embedding-001, "generally available" | https://developers.googleblog.com/gemini-embedding-available-gemini-api/ (search summary) |
| Free access | "developers can experiment with gemini-embedding-001 at no cost" | same (search summary) |
| Paid price | $0.15 per 1M input tokens | https://the-decoder.com/?p=25433 (secondary; primary price **UNVERIFIED**; the Google pricing page was truncated before the embedding row) |
| Free-tier limits | 30k tokens/min, 100 RPM, 1,000 RPD, per a Google staff forum reply; may be out of date | https://discuss.ai.google.dev (search summary) **UNVERIFIED** as current |
| Free-tier data use | Unpaid Services: "Google uses the content you submit to the Services and any generated responses"; used "to provide, improve, and develop Google products and services and machine learning technologies"; "human reviewers may read, annotate, and process your API input and output." Paid: "Google doesn't use your prompts" to improve products. Effective March 23, 2026. Embeddings are **not** named on the page. | https://aistudio.google.com/docs/terms (ai.google.dev redirects here) |
| Embedding-specific data use | **UNVERIFIED**. The terms cover Unpaid Services as a whole. Check the pricing page's per-model row. | https://aistudio.google.com/docs/pricing (embedding row not reached) |

Consequence for this project: the free tier cannot be used for personal data under the stated terms (human review and product improvement). Per AGENTS.md section 5 (no real personal data in cloud calls except approved providers) and R-A.2 (not yet approved for personal data), this should be checked against the decision record in `docs/approvals/r-a2-cloud-personal-data.md` before use. That record was not read.

## 8. Not checked (gaps)

- sqlite-vec: current GitHub release tags, the rest of the benchmark page, and the official hybrid-search example (if any).
- FTS5: the remaining 71,989 characters of the docs page.
- pgvector: LICENSE text and release date.
- Open WebUI default VECTOR_DB and embedding model (page truncated).
- Khoj storage, Mem0 SDK default, Letta default embedder.
- Gemini embedding primary price and per-model training row.
- Ollama Windows install size and nomic-embed-text dimension on the Ollama page (dim taken from the HF card).

## 9. Sources (all read 2026-12-01)

- https://github.com/asg017/sqlite-vec
- https://alexgarcia.xyz/sqlite-vec/
- https://alexgarcia.xyz/blog/2024/sqlite-vec-stable-release/index.html
- https://pypi.org/project/sqlite-vec/
- https://simonwillison.net/2024/Oct/4/hybrid-full-text-search-and-vector-search-with-sqlite/
- https://arxiv.org/pdf/2608.24060 (search summary only)
- https://sqlite.org/fts5.html
- https://github.com/pgvector/pgvector
- https://github.com/lancedb/lancedb ; https://pypi.org/project/lancedb/
- https://github.com/chroma-core/chroma ; https://pypi.org/project/chromadb/
- https://github.com/Mintplex-Labs/anything-llm
- https://github.com/reorproject/reor
- https://github.com/open-webui/open-webui ; https://docs.openwebui.com/reference/env-configuration/
- https://github.com/khoj-ai/khoj
- https://docs.mem0.ai/components/vectordbs/overview ; https://docs.mem0.ai/open-source/setup
- https://docs.letta.com/guides/selfhosting
- https://huggingface.co/nomic-ai/nomic-embed-text-v1.5 ; https://ollama.com/library/nomic-embed-text
- https://huggingface.co/BAAI/bge-m3 ; https://huggingface.co/BAAI/bge-small-en-v1.5
- https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2
- https://aistudio.google.com/docs/terms ; https://aistudio.google.com/docs/pricing
- https://the-decoder.com/?p=25433 (secondary)
