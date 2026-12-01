# Roadmap update of 2026-12-01: GitHub security settings, apps/web retirement, R-03.F1

Maintainer `abhishek3059` asked for this in chat with Claude Code
(`claude-opus-5-5`) on 2026-12-01, quoted exactly (spacing kept):

> "Please start these also for the od-g5  please approve it even if we cant test it immediately we will.eventually test it @6pm so its fine go ahead"

"These" were the items
Claude Code had listed just before: the GitHub security settings (R-R.3,
R-R.5), a roadmap PR for retiring `apps/web`, and removing R-03.F1. Under
[DEC-21](../../descisions.md#dec-21) one maintainer's approval is enough.

## R-R.3 and R-R.5: already enabled

Claude Code read the settings through the GitHub API on 2026-12-01 and
changed nothing, because all of them were already on:
[saved output](../implementation/evidence/rr3-rr5-github-security-20261201.txt).

| Setting | State on 2026-12-01 |
| --- | --- |
| Private vulnerability reporting (R-R.3) | enabled |
| Dependabot alerts (R-R.5) | enabled (HTTP 204) |
| CodeQL default setup (R-R.5) | configured, last updated 2026-11-14, weekly, Actions, JavaScript and TypeScript, Python |
| Secret scanning and push protection (R-R.5) | enabled |
| Dependabot security updates | disabled (not part of R-R.5) |

Who switched them on is not recorded in the API output. `abhishek3059`
asked for these items to be started. Claude Code found the settings already
on. Claude Code then asked him in chat whether he confirms both items are
done and can be ticked; he chose the answer "Yes, confirm both done
(Recommended)" on 2026-12-01. The ticks rest on that confirmation and the
saved API output.

## R-R.8: retire `apps/web`

Added per the [2026-12-01 decisions](2026-12-01-decisions.md) section 1
(direction only). The item has conditions: HQ voice must reach the core
ledger first (R-02.5), and the voice provider must be decided.

## R-03.F1 removed

R-03.F1 asked the local adapter to fail closed when Ollama is unreachable
(review finding B3). The local adapter and the Ollama planner were removed on
2026-11-30 ([removal record](../implementation/remove-local-voice-stack.md),
R-R.7), so there is no code left for the fix to apply to. R-03.F4 (Gemini
adapter queues) stays, because `gemini_adapter.py` is still in the core and
the voice provider is not decided.

## Engineering practices: R-M.27 to R-M.29, R-02.7 and R-M.3 text

Later the same day `abhishek3059` asked which traditional software
engineering practices fit the project. Claude Code proposed a typed model
request, contract tests, a brief outbox, fuzz tests on the gate and
correlation ids, and offered to write a proposal and add roadmap items. His
reply, quoted exactly: "Yes do that". Result: the
[engineering practices proposal](../design/brain/engineering-practices.md),
new items R-M.27 (contract tests), R-M.28 (brief outbox) and R-M.29
(correlation ids), a fuzz-test condition on R-02.7, and the typed
`ModelRequest` added to R-M.3's description.

The offer he answered named the contract-test and outbox items. R-M.29
(correlation ids) and the fuzz-test condition on R-02.7, which tightens when
R-02.7 can be ticked, were in the same answer but not named in the offer.
He can drop either in review of this PR.
