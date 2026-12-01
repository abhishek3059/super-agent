# Routing, intent classification, tool-permission guardrails

All pages read 2026-12-01 unless noted. WebFetch answers come from a small summarising model, so figures are as reported by it; check the paper before quoting. UNVERIFIED = not confirmed in a primary source.

## 1. Per-project facts

### aurelio-labs semantic-router
- Method: each Route holds example utterances; they are embedded once; a query is embedded and matched by vector similarity. `fit()` on labelled queries plus `confidence_threshold` lets it return None. Encoders: FastEmbed (local), OpenAI, Cohere, HF. Also a `DecisionRouter` that asks a decision model. https://github.com/aurelio-labs/semantic-router
- Latency: README says "milliseconds", no measured figure. A search aggregator reports a vendor claim of about 4 ms per decision (another listing says sub-millisecond; they disagree): UNVERIFIED. No independent latency benchmark found. A community project (SynaptoRoute) reports 3.94 ms P99 on a quantized CPU encoder: UNVERIFIED, third party.
- Accuracy: none published in the README.
- Tool access: none. It only picks a route; granting is the caller's job.
- Licence MIT. About 4.1k stars. No GitHub releases listed; 1.x on main, 0.x frozen at 0.3.0.

### NVIDIA NeMo Guardrails
- Rails: input, output, dialog (Colang flows), topical, retrieval, tool-call/tool-result (the latter "require IORails"). Rules can be regex/CEL (deterministic) or model-backed (self-check prompts, classifier services). https://github.com/NVIDIA-NeMo/Guardrails ; https://docs.nvidia.com/nemo/guardrails/latest/index.html
- Added latency (README benchmark, Apple M4, mock LLM, excluding 5,000 ms simulated model time): IORails +11 ms p50 / +30 ms p99 at concurrency 1; LLMRails +39 / +53 ms. This is framework overhead, not a real classifier call.
- Intent matching (embedding similarity then LLM): not confirmed in the docs I could fetch. UNVERIFIED. The paper abstract only says a dialogue-management-inspired runtime. https://arxiv.org/abs/2310.10501
- Permissions: rails can block a tool call; the decision can be code or a model, by configuration.
- Apache-2.0, about 7.6k stars; 0.25.0 deprecates LLMRails for Guardrails.

### CaMeL (Google DeepMind, 2025)
- P-LLM sees only the user query and writes Python; Q-LLM parses untrusted data into a schema and has no tools; a custom interpreter tracks where each value came from (capabilities: provenance and allowed readers) and runs policy functions that allow or deny each tool call. https://arxiv.org/abs/2503.18813 ; https://arxiv.org/html/2503.18813v2
- AgentDojo: 77% of tasks solved with provable security vs 84% undefended. Attacks: 300 without CaMeL to 0 with it (Gemini 2.5 Pro). Median cost about 2.82x input and 2.73x output tokens vs native tool calling. A cheaper Q-LLM cut utility about 1% and median cost about 12%.
- Limits stated: policies must be written and maintained; confirmation fatigue; side channels (exceptions, timing); out of scope are misleading summaries and phishing text; "not fully solved".
- Repo: research artifact, not a Google product, "likely contains bugs", no maintenance planned. Apache-2.0, about 430 stars. https://github.com/google-research/camel-prompt-injection

### Dual-LLM pattern (Simon Willison, 25 Apr 2023)
- Privileged LLM (tools, trusted input only), quarantined LLM (untrusted content, no tools), controller in ordinary code storing outputs in variables ($VAR2) the privileged LLM never reads. Quarantined output must not be forwarded unchecked (e.g. constrain to a fixed category set). Willison called it "pretty bad"; a note dated 11 Apr 2025 says CaMeL found a flaw. https://simonwillison.net/2023/Apr/25/dual-llm-pattern/
- Willison on CaMeL: first mitigation with "strong guarantees"; on detection: "in application security 99% is a failing grade". https://simonwillison.net/2025/Apr/11/camel/

### "Design Patterns for Securing LLM Agents against Prompt Injections" (2025)
Six patterns: Action-Selector (LLM maps request to predefined actions, tool results never fed back); Plan-Then-Execute (plan fixed before untrusted data; params can still be tainted); LLM Map-Reduce; Dual LLM; Code-Then-Execute; Context-Minimization. Principle: once an agent has ingested untrusted input it must be constrained so the input cannot trigger consequential actions. Recommends sandboxing, user confirmation for sensitive actions, application-specific agents, combining patterns. https://arxiv.org/abs/2506.08837 ; https://arxiv.org/html/2506.08837v3 ; Willison summary 13 Jun 2025 https://simonwillison.net/2025/Jun/13/prompt-injection-design-patterns/ . I did not read the last ~8k characters of the HTML.

### Meta LlamaFirewall / Prompt Guard 2
- PromptGuard 2: BERT-style classifier (86M mDeBERTa-base; 22M DeBERTa-xsmall), benign/malicious on whether text tries to override instructions. 512-token context. 92.4 ms (86M) and 19.3 ms (22M) per classification on A100, 512 tokens. English AUC 0.998 / recall 97.5% at 1% FPR (86M); 0.995 / 88.7% (22M). Does not catch adaptive attacks. Licence: Llama 4 Community License (attribution, naming, 700M MAU clause). https://huggingface.co/meta-llama/Llama-Prompt-Guard-2-86M
- AlignmentCheck: LLM auditor of the agent's chain of thought for goal hijack; experimental; needs large models; itself injectable; latency "significantly higher" (no benchmark figure). CodeShield: static analysis of generated code. https://github.com/meta-llama/PurpleLlama/tree/main/LlamaFirewall
- LlamaFirewall paper, AgentDojo: ASR 17.6% baseline, 7.5% with PromptGuard 2 86M, 2.9% AlignmentCheck, 1.75% combined; utility 47.7% to 47.0 / 43.1 / 42.7%. https://arxiv.org/html/2505.03574v1 . Narrow attack class ("important instructions"). Licence of the framework code: not confirmed (UNVERIFIED).

### OpenAI Agents SDK guardrails and handoffs
- Input guardrails run only for the first agent; output guardrails only for the final agent; tool guardrails wrap function tools only (not handoffs, hosted tools, shell, Agent.as_tool). Input guardrails default to parallel with the agent (agent may already have spent tokens or run tools before the tripwire); `run_in_parallel=False` blocks first. Guardrails are plain functions; may call a classifier or an agent. https://openai.github.io/openai-agents-python/guardrails/
- Handoffs are exposed to the model as tools; the LLM chooses. Code gating: `is_enabled` (evaluated before the model returns arguments, so it cannot check argument values), `on_handoff` raising an exception, `input_filter`. https://openai.github.io/openai-agents-python/handoffs/

### RouteLLM (lm-sys)
- Routes between a strong and a weak model: a router estimates the strong model's win rate, compared to a cost threshold. Some routers need an OpenAI key for embeddings. Claims: up to 85% cost cut at 95% of GPT-4 quality on MT Bench; 45% MMLU; 35% GSM8K; on MMLU arena-trained routers were near random until augmented with about 1,500 labelled samples. Router latency not reported. Apache-2.0, about 5.7k stars, no tagged release, research project. https://github.com/lm-sys/RouteLLM ; https://www.lmsys.org/blog/2024-07-01-routellm/ (1 Jul 2024); https://arxiv.org/abs/2406.18665
- Relevance: it routes by cost, not by permission. It is not a safety control.

### Invariant Labs guardrails
- Rule language (Python-like `raise ... if:`) over message and tool-call traces; can express flows like `get_inbox` then `send_email` to an external address (`output -> call2`); includes a prompt-injection detector (implementation not described). Apache-2.0, about 480 stars. Deployed as a proxy between app and LLM/MCP. https://github.com/invariantlabs-ai/invariant

### Meta "Agents Rule of Two" (31 Oct 2025)
Within a session an agent should have no more than two of: (A) processes untrusted input, (B) accesses sensitive systems or private data, (C) changes state or communicates externally. If all three are needed, no autonomous action; require human approval or reliable validation. Preferred controls today are traditional software guardrails and human approval, not model checks. https://ai.meta.com/blog/practical-ai-agent-security/

## 2. Answers

(a) Is a separate per-turn router model common; latency?
- Two kinds exist. Embedding or small-encoder routing (semantic-router, Prompt Guard) is common and costs milliseconds to about 100 ms: 19.3 ms and 92.4 ms for Prompt Guard 2 on an A100 (HF card); about 4 ms claimed for semantic-router (vendor, UNVERIFIED); NeMo framework overhead 11 to 39 ms p50 excluding model time (README). LLM-based checks (NeMo self-check, AlignmentCheck, OpenAI guardrail agents) cost a full model call; AlignmentCheck is only described as "significantly higher", with single-trace examples of about 860 and 1490 ms (paper appendix). Those traces are not a benchmark.
- OpenAI's docs treat the cheap pre-check as a standard pattern and offer parallel mode to hide its latency, at the cost that tools may already have run.
- Published numbers are on GPUs; CPU figures for our hardware are not published by these sources. UNVERIFIED for us; measure.
- No source gives accuracy for "task vs chat vs emotional" routing. Semantic-router and RouteLLM publish nothing on that taxonomy. RouteLLM's MMLU result shows trained routers can sit near random off-distribution.

(b) Proven patterns for "model suggests, code grants"
- Action-Selector: model picks from a fixed list of predefined actions, results not fed back (design patterns paper).
- CaMeL: planner model only proposes code; an interpreter with Python policy functions allows or denies each tool call from provenance metadata. Strongest evidence: 0 successful attacks in AgentDojo, at 77% vs 84% utility and about 2.8x tokens.
- Controller plus variables (Dual LLM): ordinary code, not a model, executes actions.
- OpenAI handoffs: the model proposes via a tool call; `is_enabled` and `on_handoff` raising are the code gate. The docs imply `is_enabled` cannot see argument values.
- Rule of Two: structural limit on capability combination, no model judgement (Meta).
- Invariant: rules over the call trace, written in code.
- None of these sources says a model's verdict should be the authority for permissions. Willison says detection at 99% is a failing grade. Meta says prefer software guardrails. AlignmentCheck is labelled experimental and is itself injectable.

(c) Untrusted data flowing into tool arguments
- CaMeL: values carry provenance; a policy checks each argument at call time. Strongest.
- Dual LLM / Map-Reduce: untrusted data is processed by a tool-less model; output constrained (booleans, numbers, enums) or kept as an opaque variable.
- Plan-Then-Execute and Code-Then-Execute: control flow is safe, but the paper says untrusted data can still alter parameters (e.g. email body); they need argument policies on top.
- Invariant: pattern over output -> later call.
- Rule of Two / paper principle: after untrusted ingestion, drop consequential actions or require human approval.
- OpenAI tool guardrails check inputs before execution but only for function tools.

## 3. Lessons for super-agent

1. Keep code as sole grantor. No surveyed design lets a model's verdict grant a tool; the strongest result (CaMeL, 0 attacks) uses a code interpreter with policies. Source: https://arxiv.org/html/2503.18813v2
2. Our taint rule (deny job creation and memory writes after an untrusted read in the same turn) matches "once untrusted input is ingested, no consequential actions" and Meta's Rule of Two. Document it as that. Sources: https://arxiv.org/html/2506.08837v3 ; https://ai.meta.com/blog/practical-ai-agent-security/
3. Gate arguments, not only tool names. OpenAI's `is_enabled` runs before arguments exist, and the design patterns paper says tainted data can still change parameters. `policy.decide` should see argument values and a tainted flag per value. Sources: https://openai.github.io/openai-agents-python/handoffs/ ; https://arxiv.org/html/2506.08837v3
4. Do not use an injection classifier as the gate. Even Prompt Guard 2 (97.5% recall at 1% FPR, non-adaptive) left 7.5% ASR on AgentDojo; it is at best a cheap extra layer, and the Llama licence has attribution and naming terms. Sources: https://huggingface.co/meta-llama/Llama-Prompt-Guard-2-86M ; https://arxiv.org/html/2505.03574v1 ; https://simonwillison.net/2025/Apr/11/camel/
5. For OD-G5 (job vs direct vs emotional), a model-suggested route is low-risk because the code gate still decides. A small local embedding classifier (semantic-router style, examples per class, None below threshold) is the cheap form (ms scale claimed; measure on our CPU) versus an LLM call (hundreds of ms at least). No published accuracy for emotional or social vs task, so build a small labelled set and measure. A safe fallback on low confidence is "answer directly, no job". Sources: https://github.com/aurelio-labs/semantic-router ; https://arxiv.org/html/2505.03574v1
6. Avoid a blocking extra model call per voice turn, or run it in parallel and cancel on trip. OpenAI documents parallel mode and its cost (tools may already have run), so parallel is only safe where the step has no side effects; our job and memory tools are side-effecting and must stay gated in code. Source: https://openai.github.io/openai-agents-python/guardrails/
7. Do not copy CaMeL wholesale. Cost is about 2.8x tokens, utility 77% vs 84%, user-written policies, and its repo is an unmaintained research artifact. Take the idea (provenance on values, policy per call), not the code. Source: https://github.com/google-research/camel-prompt-injection
8. Read web and mail with a tool-less summariser that returns constrained output, never raw text, into the privileged context (Dual LLM / Map-Reduce). This fits the result-handler direction. Sources: https://simonwillison.net/2023/Apr/25/dual-llm-pattern/ ; https://arxiv.org/html/2506.08837v3
