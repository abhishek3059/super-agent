# Remove the local voice stack (R-R.7)

| Field | Value |
| --- | --- |
| Date | 2026-11-30 |
| Operator | `abhishek3059`, in chat with Claude Code |
| Branch | `chore/remove-local-voice-stack` |

## Why

On 2026-11-20 the owner decided that the voice adapters are deprecated and the project uses cloud APIs ([DEC-24](../../descisions.md#dec-24)). Local models do not run on the maintainers' hardware and there is no budget for more. On 2026-11-30 the owner asked to delete the local voice stack and the opt-in Gemini planner check.

## Removed

| Path | What it was |
| --- | --- |
| `apps/api/src/super_agent_voice/local_adapter.py` | Local voice adapter (Whisper, Ollama, `say`) and its conversation loop |
| `apps/api/src/super_agent_voice/ollama_planner.py` | Ollama job planner |
| `apps/api/src/super_agent_voice/lfm3_voice.py` | LFM3-Audio speech in and out |
| `apps/api/src/super_agent_voice/distill.py` | Memory distiller |
| `apps/api/src/super_agent_voice/gemini_planner.py` | Gemini planner. Its mode in `planner_check.py` was removed too; the `--hosted` mode stays for R-02.F7 |
| `apps/api/tests/test_local_adapter.py`, `test_ollama_planner.py`, `test_distill.py`, `test_gemini_planner.py` | Tests of the above |
| `apps/api/requirements-local.lock`, `requirements-lfm3.lock`, `requirements-kokoro.lock` | Locks for the local models |
| `scripts/start-voice-mac.sh` | Mac launcher for the local adapter |

Edited: the `local` choice in `app.py`, the adapter-based tests in `tests/test_delegation.py` (10 tests and one helper), `test_home_guard.py`, `conftest.py`, and `memory.py` (`apply_learned`, `learning()` and three unused constants). `requirements.in`, `constraints.txt` and `pyproject.toml` named nothing that only the local stack used. `requirements.lock` was not touched.

## Kept, and why

- `memory.py` (facts, reminders, forget, undo, the `learned` table and its purge), `tier1.py`, `delegation.py`, `policy.py`, `graph.py`, `planner.py`, `runner.py`, `hosted_planner.py`, `planner_check.py` (hosted mode only), `gemini_adapter.py` and `live_check.py`. The cloud orchestrator (R-M.20) reuses them.
- `delegation.TOOL` and `memory.AFTER_READ`: they were used only by the local adapter, but they are the tool schema and refusal text the orchestrator needs.
- `policy.decide`: R-02.7 builds on it.
- The `learned` table handling in `memory.py`, because `list_memory`, `context`, `forget`, `undo_forget` and the purge read it. Only the writer was removed. Its expiry sweep for `learned` and `learned_block` moved into the purge in `_db`, so expired inferred text is still deleted.
- `spikes/` is unchanged. Dated records got removal notes or dead-link rewrites only, on the records listed in the diff.

## What no longer works in the core

Until R-M.20 and the job pipeline proposal ([PR #84](https://github.com/abhishek3059/super-agent/pull/84)) are built: voice delegation (`delegate_task` has no conversation loop), spoken memory and reminders, tier 1 reads by voice, and the distiller. The ledger, policy, runner, memory and tier 1 modules and their tests still work as libraries. Only the `fake` and `gemini` adapters remain.

## Checks

| Check | Result |
| --- | --- |
| `python -m pytest apps/api` before | 1135 passed, 110 skipped, 0 failed |
| `python -m pytest apps/api` after | 974 passed, 108 skipped, 0 failed (after restoring the hosted `planner_check` test) |
| `npm run check` | 0 errors, roadmap self-test passed |

The drop of 161 passed tests is the removed test files and the 10 adapter tests. `test_memory.py` is skipped on this Windows host (no time zone database), so the 9 learned-record tests added to it ran only with `tzdata` installed in a throwaway venv: `test_memory.py` gave 142 passed and 1 failed, the known Windows file-mode failure (R-03.F2). The whole suite with `tzdata` gave 1116 passed, 107 skipped, 1 failed (that same test).

## Follow-ups

- The frontend still accepts and labels provider `local` in `apps/web/src/app/voice-session.service.ts` (about line 287) and `voice-ui-state.ts` (about lines 71 and 81). No backend sends it now, and unknown providers still fail closed. Remove it in a later web change.
- This PR bundles the R-R.7 roadmap item with the work it records. The operator (`abhishek3059`, a maintainer) asked for this removal in chat on 2026-11-30 and for it to be done in one PR. Roadmap rule 8 asks for roadmap changes in their own PR; this bundling is the operator's choice, not a claim that rule 8 is met.
