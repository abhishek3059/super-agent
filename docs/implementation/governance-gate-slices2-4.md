# Governance gate, slices 2 to 4

| Field | Value |
| --- | --- |
| Date | 2026-11-20 |
| Design | [governance gate](../design/governance.md) section 3 and section 5, slices 2, 3 and 4 |
| Authority | OD-G1 (`policy.py` is the gate) and OD-G6 (PH-02, no exception) in the [decisions record](../approvals/governance-decisions.md) |
| Roadmap | R-02.7. Slice 1 is in PR 62. Slice 2b (GR-1) is not built: OD-G5 is open. R-02.7 stays unticked until slice 2b lands. |
| Branch | `feat/ph02-ledger-policy`, first stacked on PR 64 (merged 2026-11-20), rebased on `develop` 2026-11-30 |
| Update 2026-11-30 | Rebased on `develop` after PR 85 removed `local_adapter.py` and `distill.py`. The edits to those files and their tests were dropped, and `policy.may_distill` was removed with its test because nothing calls it. No code in `apps/api/src` calls `policy.decide` today: it is tested but not wired until the cloud orchestrator (R-M.20) calls it. Rows marked removed are historical. |

## What was built

| Slice | Change | Behaviour |
| --- | --- | --- |
| 2: switches and default deny | A bad `SUPER_AGENT_MEMORY` value also counts as off here, so it cannot break other tools. `policy.Turn` gains `enabled`, the tool names switched on this turn. `decide` denies any other name with the new code `tool_disabled`. Until 2026-11-30 `local_adapter.call_tool` asked the gate for every call except tier 1; that caller was removed in PR 85, so `decide` is tested but not called. | Messages unchanged ("no such tool"). The `SUPER_AGENT_DELEGATE` mid-session behaviour went with the adapter (removed 2026-11-30); no code reads that variable now. |
| 3: job-side moves | `policy.check_planner_locality` and `policy.offered_tools` replace the inline checks in `planner.request_plan` and `Runner._tools`. The planner and runner still collect the facts. `policy.TIER1_NAMES` is tested equal to `tier1.T1_NAMES`. | None. A fact that cannot be read counts as not local or off; bad input offers no tools. |
| 4: distiller (removed 2026-11-30) | `policy.may_distill(learning_on, memory_on, model_local, from_user)`, asked in `LocalVoiceAdapter.close()` before the distiller thread starts. Content filters stay in `distill.py`. | Fail closed: a cloud model name now stops the run before any ledger job, instead of a job that fails with `model_refused`. |

## Tests

New tests are for the gate functions. The two adapter tests and the distiller
test added here were removed on 2026-11-30 with the code they drove. Existing
delegation, planner and runner tests pass unchanged. The `decide` table tests in `tests/test_policy.py` pass the new
`enabled` set.

| Slice | Tests |
| --- | --- |
| 2 | `test_policy.py::test_decide_table` (new `tool_disabled` rows), `test_decide_bad_input_fails_closed` (bad `enabled` values); removed 2026-11-30: `test_local_adapter.py::test_every_tool_call_passes_the_gate_and_unknown_names_do_nothing`, `test_a_bad_delegate_flag_mid_session_turns_off_only_delegation` |
| 3 | `test_policy.py::test_check_planner_locality`, `test_offered_tools_narrows_the_grant_by_the_live_switches`, `test_offered_tools_bad_input_offers_nothing`, `test_the_gate_knows_every_tier1_name` |
| 4 | Removed 2026-11-30 with the code: `test_policy.py::test_may_distill`, `test_distill.py::test_close_does_not_start_the_distiller_for_a_cloud_model` |

Results before the rebase: `apps/api`: 1387 passed, 5 skipped (macOS, Python 3.12). Current: 1266 passed, 3 skipped at `4208210` (macOS, Python 3.12, after the 2026-11-30 rebase on `develop`; the 3 opt-in PostgreSQL tests skip without a database). `npm run check`: 0 errors.

## Against "no behaviour change"

R-02.7 says the slices change no behaviour except GR-1. Two narrow cases now
end differently, and both only refuse more, never allow more. This follows
slice 1, which recorded its fail-closed hardening the same way:

- slice 2: a bad `SUPER_AGENT_MEMORY` value counts as off in `Runner._tools`
  instead of raising (the `SUPER_AGENT_DELEGATE` case was removed with the
  adapter on 2026-11-30);
- slice 4 (removed 2026-11-30): a cloud model name stopped the distiller before it started.

No allow verdict changed, and no message the user hears changed.

## Not built

Slice 2b (GR-1: `delegate_task` only when the user's own words ask for a
task). OD-G5 asks for a design that understands intent and emotional meaning
instead of a word list. That design does not exist yet, so no pattern was
added.
