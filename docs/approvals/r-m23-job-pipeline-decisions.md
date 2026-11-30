# R-M.23 decisions: job pipeline open decisions OD-P1 to OD-P6

On 2026-11-30, maintainer `jeevesh2515` decided the open decisions of the
[job pipeline proposal](../design/brain/job-pipeline.md) (section 11) in chat
with Claude Code. Claude Code set out a recommendation for each decision. He
read them and replied, quoted exactly:

> "Yes, record them"

Under [DEC-21](../../descisions.md#dec-21) one maintainer's approval is enough.
This record backs roadmap item R-M.23 and [DEC-25](../../descisions.md#dec-25).

## Decisions

| ID | Question | Decision |
| --- | --- | --- |
| OD-P1 | Brain service language | **Python core** (`apps/api`) over loopback, as the proposal recommends. HQ's calls to the core need the loopback token check, not only the voice WebSocket handshake (R-02.F4). The launcher starts and health-checks the core. |
| OD-P2 | Job control scope | **Owner-scoped for query and cancel**, the session id kept as provenance. **Changed from the proposal:** creating a job (`delegate`) still needs a live session, so a late tool call from a closed voice session cannot start a job. R-M.24 builds this. |
| OD-P3 | Default executor | **Our own script worker as the default, Hermes as an optional adapter**, in the order of proposal section 10. The script worker waits for R-A.10 and R-A.11. Until then, the first HQ slice (R-02.5) runs on the two fixed read-only workers (`answer`, `summarize`, R-02.4). |
| OD-P4 | Broker and sandboxed scripts | **Approved as the direction ([DEC-25](../../descisions.md#dec-25)).** No generated script runs until R-A.10 (security design, independent review, its tier) and R-A.11 (built, negative tests) are ticked. The "only through the broker" invariant is enforced by the sandbox: no network, no files, one socket to the broker. A broker "ask the user" is the `confirm` verdict and needs on-device approval. |
| OD-P5 | Credentials | **User signs in only.** A vault-filled login needs its own DEC later. A saved browser profile holds login cookies, which count as credentials: it needs a retention and deletion rule (R-03.3) and scripts never read it. |
| OD-P6 | Hermes' built-in tools under the Hermes adapter | **Disabled on every path**, not only the default. **Changed from the proposal**, which said the default path. Tools reach Hermes only through the broker, so a job that uses the adapter still passes `policy.decide` (REQ-10). If Hermes without its built-in tools is not worth wrapping, the adapter is dropped rather than exempted. |

## Also recorded

- OD-G5 (intent gate) stays open. Until it is decided, a job starts only on an
  explicit user action, as in the [governance](../design/governance.md) section 7
  proposal.
- The first HQ slice speaks only result-handler briefs. Raw bot output never
  reaches the voice model (the `[work_landed]` path, proposal section 4).

## What this does not do

It builds nothing, enables no tier, and closes no gate. T4 (purchases, money
movement, credential handling, permanent deletion) stays disabled.
[DEC-18](../../descisions.md#dec-18) and [DEC-23](../../descisions.md#dec-23)
stay in force.
