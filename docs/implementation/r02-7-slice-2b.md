# R-02.7 slice 2b: GR-1 delegation gate

Date: 2026-12-01. Status: built on branch `feat/r02-7-gr1-gate`, not merged. R-02.7 stays unticked.

Spec: [OD-G5 approval](../approvals/governance-decisions.md#od-g5-approval-2026-12-01) and [governance design](../design/governance.md) section 4.

## What changed

- `apps/api/src/super_agent_voice/policy.py`: `decide()` for `delegate_task` only, after the existing checks (input, `tool_disabled`, `untrusted_read_in_turn`).
  - Allow when the owner's transcript matches `DELEGATE_ASKED` (request phrasing: "can/could/would/will you", "please", "go ahead and", "I need you to", "start a task", or an imperative verb that opens the turn, optionally after "hey", "jarvis" or "ok". A verb mid-sentence does not count).
  - Otherwise allow when `Turn.offer_pending` is true and the whole transcript, minus punctuation, is a short affirmative (`DELEGATE_YES`: yes, yes please, yeah, yep, sure, go ahead, do it, please do, ok, okay, ok go ahead, yeah go ahead).
  - A word from `_NEGATED` denies: no, not, never, stop, cancel, wait, do not, cannot, and don't, can't, won't, isn't, shouldn't, doesn't, didn't (apostrophe optional). Everything else, including `heard is None`, denies with `not_asked`.
  - `Turn.offer_pending: bool = False` is new and validated (a non-bool denies `input_invalid`). Memory tools are unchanged.
- `apps/api/tests/test_policy.py`: acceptance cases (venting, explicit request, offer then yes, offer then "no, not now", yes without an offer, no transcript, untrusted read, bad type, memory unchanged).

## Test command and output

```
python -m pytest apps/api -o addopts="" -p no:warnings
1043 passed, 111 skipped in 52.38s
```

Run in a fresh venv from `apps/api/requirements.lock`, Windows, Python 3.14.

## Limits

- English only. A paraphrase that misses the pattern costs one confirmation question.
- A listed negation word denies, even in an otherwise clear request ("find a flight, no rush"). This fails closed.
- No caller exists in core. Whoever sets `offer_pending` must make it single-use and clear it on any other turn or a new session.
- Live voice test: not run.
