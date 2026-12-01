# Realtime voice agents and async tasks: research (read 2026-12-01)

All facts read on 2026-12-01. Stars, licence and release come from `gh api repos/<repo>` and `.../releases/latest` that day. "UNVERIFIED" means not confirmed from a primary source.

## Maturity table (GitHub API, 2026-12-01)
| Project | Stars | Licence | Latest release | Last push |
|---|---|---|---|---|
| pipecat-ai/pipecat | 17.5k | BSD-2-Clause | v1.17.0, 2026-11-22 | 2026-12-01 |
| livekit/agents | 15.4k | Apache-2.0 (turn-detector models: separate LiveKit Model License, per README) | livekit-agents@1.9.0, 2026-11-25 | 2026-12-01 |
| openai/openai-agents-python | 31.0k | MIT | v0.26.1, 2026-11-30 | 2026-12-01 |
| openai/openai-agents-js | 4.1k | MIT | agents-extensions 0.23.0, 2026-11-30 | 2026-12-01 |
| openai/openai-realtime-agents (demo) | 7.0k | MIT | none | 2026-01-07 |
| home-assistant/core | 92.6k | Apache-2.0 | 2026.11.3, 2026-11-23 | 2026-12-01 |
| OpenInterpreter/01 | 5.2k | AGPL-3.0 | none | 2024-11-01 (stale) |
| OpenVoiceOS/ovos-core | 304 | Apache-2.0 | 2.1.1, 2025-11-05 | 2026-11-27 |
| leon-ai/leon | 17.7k | MIT | none; README says new version "not released yet", work on `develop` | 2026-11-30 |
| mycroft-core | 6.6k | Apache-2.0 | archived | 2024-09-08 |

## Pipecat
- Loop: a pipeline of frame processors (transport in, STT, user aggregator, LLM, TTS, transport out, assistant aggregator). Order shown in the source docstring: https://github.com/pipecat-ai/pipecat/blob/main/src/pipecat/pipeline/llm_with_backend/llm_with_backend.py
- Interruption: `InterruptionFrame` is a SystemFrame "pushed to interrupt the pipeline... when a user starts speaking to cancel any in-progress bot output. It can also be pushed by any processor." (src/pipecat/frames/frames.py, read 2026-12-01).
- Tools (https://docs.pipecat.ai/guides/learn/function-calling, read 2026-12-01):
  - Default `cancel_on_interruption=True`: synchronous, LLM waits, call cancelled if the user interrupts.
  - `cancel_on_interruption=False`: async; "the conversation is not held while the function runs". A result that arrives later is injected as a developer message and triggers a new LLM inference.
  - Filler via TTSSpeakFrame does not defer the result.
  - `timeout_secs` per tool; on timeout the handler gets CancelledError and the bot is told it did not finish.
  - `cancellable_by_llm=True` exposes a `cancel_<name>` tool to the model (async only).
  - Async handlers can send progress with `is_final=False` (injected as developer messages, does not reset the timeout).
  - `run_llm=False` or returning None completes the call without a spoken reply.
  - `group_parallel_tools=True` default: one LLM run after a parallel batch.
- Fast vs slow model: `LLMWithBackend`, marked "Alpha. The API is unstable" in its docstring (https://github.com/pipecat-ai/pipecat/blob/main/examples/multi-worker/llm-with-backend/README.md):
  - Frontend = fast model with no tools except `delegate`. `delegate` "puts a message to the backend and returns at once, so the frontend can acknowledge while the backend works."
  - Backend = heavier model with the tools. Only a backend message beginning `>>` is spoken (relayed by the frontend "in its own words"). Everything else reaches the frontend silently, labelled `Backend (note)`, `(working)`, `(thinking)`, so the frontend can answer "how is it going".
  - A second request joins work in progress; a correction can cancel tools.
  - `WaitReassuranceLLMExtension`: after 10 s of silence with work in flight, asks the frontend model (developer message) whether to say a brief word; the model may answer with a silent mark. Speech-to-speech examples omit it "since a silent reply cannot be read out of audio."
  - Speech-to-speech frontends (OpenAI Realtime, Gemini Live) are supported; the frontend words the request itself because "its context lags the audio."
  - Optional "predictive delegation": a yes/no classifier starts the backend early; costs money on every turn, and an early delegation abandons a frontend request already under way.
- Deterministic intents before the LLM: not found in Pipecat core (UNVERIFIED; Pipecat Flows is separate and I did not read it).

## LiveKit Agents
- Loop: Agent, AgentSession, entrypoint, AgentServer; a session takes any mix of STT, LLM, TTS or a realtime model; semantic turn-detection model. (https://github.com/livekit/agents, read 2026-12-01)
- Tools: `@function_tool`. Docs: tools "can run synchronously or in the background, letting the agent keep talking", and a tool can call `session.say()` or `session.generate_reply()` (https://docs.livekit.io/agents/build/tools/). The async-tools docs page URL I tried returned 404, so the details below come from source.
- Async tool source (https://github.com/livekit/agents/blob/main/livekit-agents/livekit/agents/llm/async_toolset.py and voice/tool_executor.py, read 2026-12-01):
  - `ctx.update(message)` posts progress while the tool runs; wrapped in a template: "The task is still running, so DON'T make up or give information not included in the message above."
  - When the tool returns later, replies are coalesced. If the pending update is last in chat_ctx the model is told "Summarize the results naturally. Do NOT repeat information you have already told the user." If newer items came after: "If you already told the user everything in these results, reply with an empty response."
  - `AsyncToolset` is session-scoped and survives agent handoff; results go to whichever agent is current at delivery time. Tools on a plain Agent are cancelled or awaited on handoff.
  - Duplicate-call guard (`on_duplicate` reject or confirm), `ToolFlag.CANCELLABLE`, cancel tool `lk_agents_cancel_task` by call_id; cancel refused if interruptions are disallowed.
- Interruption internals beyond this: UNVERIFIED (not read).

## OpenAI Agents SDK realtime (Python/JS) and Realtime API
- Python architecture: RealtimeAgent (instructions, tools, handoffs), RealtimeRunner, RealtimeSession, RealtimeModel (default server-side WebSocket) (https://openai.github.io/openai-agents-python/realtime/guide/).
- `async_tool_calls` run-config option, default True: "Whether function tool calls should run asynchronously" (src/agents/realtime/config.py). This keeps the SDK from blocking its loop. The Realtime API still needs `function_call_output` plus `response.create` to speak the result (https://developers.openai.com/api/docs/guides/realtime-conversations). I found no built-in "job still running, result later" mechanism; UNVERIFIED whether one exists.
- Result injection: add a `function_call_output` item with the matching call_id, then send `response.create` (Realtime guide).
- Interruption: with server VAD the API handles it; over WebSocket "the client manages audio playback, and thus must stop playback and handle truncation": send `conversation.item.truncate` with item id and `audio_end_ms`. The SDK emits `audio_interrupted`; `RealtimePlaybackTracker` truncates at the real playback position (SDK guide).
- Auto-response can be disabled: `turn_detection.interrupt_response` and `create_response` = false, then trigger `response.create` yourself. Out-of-band responses: `response.conversation = "none"` with a custom `input` (Realtime guide).
- Approvals: the session emits `tool_approval_required` and "pauses the tool run until you call approve_tool_call() or reject_tool_call()"; input guardrails apply to function-tool calls (SDK guide).
- Handoffs between RealtimeAgents; no `input_filter` for realtime handoffs (SDK guide).

## openai-realtime-agents demo (chat-supervisor)
Source: https://github.com/openai/openai-realtime-agents, src/app/agentConfigs/chatSupervisor/{index.ts,supervisorAgent.ts}.
- Responder: realtime model. Its prompt says it "must ALWAYS use the getNextResponseFromSupervisor tool" for anything outside a short allow-list (greetings, small talk, collecting info). It "MUST ALWAYS say something to the user" (filler such as "One moment.") before calling it; filler "must NOT indicate whether you can or cannot fulfill" the request.
- Supervisor: text model (`gpt-4.1` in code), called via `/api/responses`, loops executing its own tools locally, returns `{nextResponse}` text that the responder reads out.
- This blocks per turn: the realtime model waits on the tool result. It is not a background-job pattern. The other pattern, sequential handoff, uses an agent graph and tool-call handoffs.
- Repo last pushed 2026-01-07, no releases: a demo, not a framework.

## Home Assistant Assist
- Pipeline stages: wake word (optional), STT, intent recognition, TTS (https://contributors.home-assistant.io/core/internals/assist-pipelines/, read 2026-12-01).
- Local-first is a pipeline option `prefer_local_intents` (default False in models.py). In `default_pipeline.py` (home-assistant/core dev, read 2026-12-01): "Local intents run on the default agent before the pipeline agent". The code calls `conversation.async_handle_intents(...)` first and falls through to the chosen (LLM) agent only on no match; a match sets `processed_locally = True`. Source: https://github.com/home-assistant/core/blob/dev/homeassistant/components/assist_pipeline/default_pipeline.py
- Sentence triggers: with the OpenAI conversation agent, "Home Assistant first checks your sentence triggers"; a match answers and the agent never sees the sentence (https://www.home-assistant.io/integrations/openai_conversation/).
- Custom sentences are YAML with placeholders mapped to intents (https://www.home-assistant.io/integrations/conversation/).
- UNVERIFIED: whether the LLM can call back into local intents as tools (not read).

## Open Interpreter 01
- Light Server (low-power) and Livekit Server; clients: mobile app, ESP32, desktop. README: experimental, "lacks basic safeguards", run only on devices without sensitive info. AGPL-3.0, last push 2024-11-01. (https://github.com/OpenInterpreter/01, read 2026-12-01)
- Voice loop, async handling, interruption: UNVERIFIED (README does not describe them). Low relevance.

## OpenVoiceOS / Leon
- OVOS: skills first; `ovos-persona` "generates responses when skills fail to handle user input", the same shape as HA (https://github.com/OpenVoiceOS/ovos-core README, read 2026-12-01). 304 stars.
- Leon: README says the new version is unreleased, work on `develop`; native skills (explicit actions) and agent skills share one tool system (https://github.com/leon-ai/leon, read 2026-12-01). Async and voice mechanics UNVERIFIED.

## Provider-native async calling (we used Gemini Live before)
- Gemini Live: by default function calls block ("execution pauses until the results... are available"). `behavior: NON_BLOCKING` on the declaration makes it async; `FunctionResponse.scheduling` = INTERRUPT (report immediately), WHEN_IDLE (finish current work first), SILENT (keep the info, do not report). Support depends on model; the page lists one preview live model as unsupported. (https://aistudio.google.com/docs/live-api/tools, read 2026-12-01; model names as returned by the fetch, recheck before relying on them.)
- OpenAI Realtime: no equivalent flag in the doc I read; injection timing is up to the client.

## Lessons for our flow
1. Return from `delegate_task` at once with a job id, as Pipecat's `delegate` does ("returns at once, so the frontend can acknowledge while the backend works"). Source: Pipecat LLMWithBackend README.
2. Never speak raw worker output; speak only what the handler marks as spoken. Pipecat's `>>` marker is a concrete precedent, and everything else goes in as silent labelled notes so "how is it going?" can be answered. Source: same README. Maps to our result handler brief.
3. Inject results at the next pause, not mid-speech, and de-duplicate. Gemini offers INTERRUPT, WHEN_IDLE and SILENT per result (aistudio live-api tools doc). LiveKit coalesces replies and tells the model to say nothing if already covered (tool_executor.py). On OpenAI Realtime we must do this ourselves: add the item, then `response.create` only when no response is active (Realtime guide). Default to the WHEN_IDLE equivalent; interrupt only for ask-the-user questions.
4. Give progress notes a "task still running, do not invent facts" wrapper (LiveKit UPDATE_TEMPLATE). This fits "ask a missing detail, then resume": the question is a job event and the answer is new input to the same job id.
5. User barge-in must not cancel the job. Pipecat makes this an explicit per-tool flag (`cancel_on_interruption`, default True for sync); background jobs set it False. Cancellation should be a model-visible tool (`cancel_<name>` or `lk_agents_cancel_task`) with duplicate-call protection (LiveKit `on_duplicate`). Our idempotency keys cover duplicates; return the existing job id in the rejection text.
6. Long silence needs a nudge. Pipecat's WaitReassurance asks the model after 10 s of quiet whether to say a word and lets it stay silent, but its README says this cannot work with speech-to-speech models (no readable silent reply). With a realtime model, use code-timed fixed phrases driven by ledger state instead.
7. Deterministic matching before the LLM is a proven pattern. HA `prefer_local_intents` runs sentence matching first and falls through only on no match (default_pipeline.py); OVOS persona is the fallback after skills. It fits our policy gate and cheap commands ("stop", "cancel job 3"). HA keeps the option off by default, so it is opt-in there.
8. The chat-supervisor demo blocks voice on the supervisor call and relies on a prompt that forces a filler phrase. Treat it as a demo of the filler, not of async. Pipecat's LLMWithBackend is the async variant. Sources: supervisorAgent.ts, index.ts, LLMWithBackend README.
9. Barge-in on OpenAI Realtime over WebSocket is client work: stop local playback and send `conversation.item.truncate` with the played `audio_end_ms`, otherwise the model believes unplayed speech was heard (Realtime guide; SDK `RealtimePlaybackTracker`). This matters when a brief is injected and the user cuts in.

## Caveats
- Several web pages were summarized by a small model; code excerpts (gh and curl) are verbatim. LiveKit async-tools docs page 404; Pipecat interruption guide not read; 01 and Leon internals not read.
