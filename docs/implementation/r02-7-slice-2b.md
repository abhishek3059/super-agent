# R-02.7 slice 2b: GR-1 delegation gate

Date: 2026-12-01. Status: built on branch `feat/r02-7-gr1-gate`, not merged. R-02.7 stays unticked.

Spec: [OD-G5 approval](../approvals/governance-decisions.md#od-g5-approval-2026-12-01) and [governance design](../design/governance.md) section 4.

## What changed

- `apps/api/src/super_agent_voice/policy.py`: `decide()` for `delegate_task` only, after the existing checks (input, `tool_disabled`, `untrusted_read_in_turn`).
  - Allow only when `Turn.offer_pending` is true and the whole transcript, minus punctuation and casefolded, is a bare affirmative (`DELEGATE_YES`: yes, yes please, yeah, yep, sure, go ahead, do it, please do, ok, okay, and ok/okay/yes/yeah/yep plus one of those, such as "ok go ahead"). There is no request-pattern path: the maintainer dropped it in the [amendment](../approvals/governance-decisions.md#amendment-2026-12-01-same-day) after review probes showed venting could start jobs.
  - A word from `_NEGATED` denies: no, not, never, stop, cancel, wait, do not, cannot, and don't, can't, won't, isn't, shouldn't, doesn't, didn't (apostrophe optional). Everything else, including `heard is None`, denies with `not_asked`.
  - `Turn.offer_pending: bool = False` is new and validated (a non-bool denies `input_invalid`). Memory tools are unchanged.
- `apps/api/tests/test_policy.py`: acceptance cases (every reviewer probe denies with no offer, including "find a flight to Delhi" and "can you find my keys"; "yes please" and "ok go ahead" with an offer allow; "ok go ahead and cry" denies; offer then yes, offer then "no, not now", yes without an offer, no transcript, untrusted read, bad type, memory unchanged).

## Test command and output

```
python -m pytest apps/api -o addopts="" -p no:warnings
1052 passed, 111 skipped in 55.02s
```

Run in a fresh venv from `apps/api/requirements.lock`, Windows, Python 3.14.

## Limits

- English only. Confirmation costs one exchange per job, even for an explicit request. Quick single tools are not jobs and are not gated by this rule.
- A listed negation word (whole words only, so "know" is not "no") denies, even in an otherwise clear yes ("yes, no rush"). This fails closed.
- No caller exists in core. Whoever sets `offer_pending` must make it single-use and clear it on any other turn or a new session.
- Live voice test: not run.
