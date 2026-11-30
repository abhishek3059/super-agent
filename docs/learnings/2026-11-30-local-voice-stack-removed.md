# Local voice stack removed

| Field | Value |
| --- | --- |
| Date | 2026-11-30 |
| Evidence | [Removal record](../implementation/remove-local-voice-stack.md) |

## What happened

The local adapter, Ollama planner, the `requirements-local.lock`, `requirements-lfm3.lock` and `requirements-kokoro.lock` locks, the distiller and the opt-in Gemini planner check were deleted.

## What we learned

Local models did not fit the maintainers' hardware and there is no budget for better hardware. A feature built on them stayed a demo. Cloud APIs are the path.

## What to do differently

Check that a model runs on the real hardware before building a feature around it.

## Still unknown

How much of the kept memory, tier 1 and delegation code survives the move to the cloud orchestrator (R-M.20).
