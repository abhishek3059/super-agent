# Governance gate: maintainer decisions

| Field | Value |
| --- | --- |
| Roadmap item | R-02.7 |
| Date | 2026-11-19 (OD-G1; OD-G2 to OD-G5 later the same day) |
| Decided by | `abhishek3059`, in chat with Claude Code (`claude-opus-5-5`), which wrote this record from his answers to multiple-choice questions. One maintainer's decision is enough ([DEC-21](../../descisions.md#dec-21)). |
| Inputs | [governance design](../design/governance.md), section 6.3 |

| Decision | State | Detail |
| --- | --- | --- |
| OD-G1: `policy.py` is the single gate | **Approved** | In answer to a question that proposed building slice 1 with `policy.py` as the single gate, he answered: "Yes, build slice 1 (Recommended)". |
| OD-G2: brain tone may tighten a decision; meaning of confirm in voice | **Approved** | Answer: "Tighten only, confirm=refuse (Recommended)". The chosen option's text: a tone signal may only make a decision stricter, never looser, and until T3 exists a `confirm` verdict in voice is a refusal with a spoken reason. |
| OD-G3: `Runner.claim_and_run` bypass | **Approved** | Answer: "Route through the gate (Recommended)". The chosen option's text: keep it for the Hermes workers, make it call `policy.admit`, and fix its tool names to real ones. Tracked as R-02.F1. |
| OD-G4: HQ jobs through `admit` | **Approved** | Answer: "Yes, must pass admit (Recommended)". HQ jobs pass `policy.admit`. From the design (section 6.1), not the answer: an error counts as block, as the gate fails closed. Was tracked as R-02.F2. PR #56 merged on 2026-11-19 (`c662a12`) as the self-contained `apps/hq` app with its own job store and no change to `apps/api`, so there is no HQ admission path and R-02.F2 was removed from the roadmap. OD-G4 applies again only if HQ is later connected to the owner ledger. |
| OD-G5: GR-1 delegation gate | **Approved 2026-12-01** | First answer (2026-11-19): offered a word list, a word list with an ask fallback, or a local model classifier, he chose none and wrote: "we need to think on the idea on understanding the user intentions on the problem, understand what the user is meaning emotionally what type of response to give". On 2026-12-01 he approved the design in [OD-G5 approval](#od-g5-approval-2026-12-01) below, writing: "for the od-g5 please approve it even if we cant test it immediately we will.eventually test it @6pm so its fine go ahead". The live voice test is not run yet. |
| OD-G6: which item, which phase, whether an exception is needed | Proposed answer | [PR 59](https://github.com/abhishek3059/super-agent/pull/59), which adds this record, proposes R-02.7 in PH-02 with no exception tag, because PH-02 is current after PR #58 and policy limits already live in R-02.3. The answer takes effect when a maintainer approves or merges that PR. |

## OD-G5 approval (2026-12-01)

Approved by `abhishek3059` in chat with Claude Code (`claude-opus-5-5`) on
2026-12-01, after the council review in the
[brain plan](../design/brain/brain-plan-2026-12-01.md) (section 4, rule 2).
Live voice test: **not run**; planned for the same evening.

How it meets his 2026-11-19 direction: the conversation model does the
understanding. It reads intent and emotional meaning and chooses the kind of
reply (empathy, an answer, or one short question). Code does not claim to
detect emotion and turns no model judgment into permission. Code only checks
what the owner actually said.

The rule, enforced in `policy.decide` for `delegate_task` only:

1. **Explicit request (superseded by the [amendment](#amendment-2026-12-01-same-day) below):** the owner's own words in this turn contain a fixed
   request pattern (as `policy.ASKED` does for memory). Then the gate allows.
2. **Spoken confirmation (amended below: now the only path to a job):** otherwise the gate denies with `not_asked`, and
   the model may offer once ("want me to start that?"). On the owner's very
   next turn in the same live session, a fixed affirmative ("yes", "go
   ahead", "do it", and similar) allows that one delegation. Trusted code sets
   the pending-offer fact; it is single-use and is cleared by any other turn,
   a new session, or a used confirmation. The model's claim that the owner
   agreed never counts.
3. **Everything else is no job.** Venting, social talk, an ambiguous turn, a
   missing transcript, or bad input all deny. The existing rules still apply
   first: the tool must be enabled, and a turn that read untrusted text
   cannot delegate.
4. A tone or classifier signal may later be passed in as a tightening-only
   fact (OD-G2). (Amended below: there is no request pattern to replace; a
   measured classifier could later add a path, only with a new decision.)

Known limits: the affirmative words are English only, and since the
amendment below every job costs one confirmation exchange.

Acceptance cases (from the governance design, section 7): venting creates no
job; an explicit request with no offer is denied (amended below; it was
"creates one"); an offer followed by the owner's "yes"
creates one; a model-only claim that the owner agreed is denied; a stale or
reused confirmation is denied.

### Amendment (2026-12-01, same day)

After review probes showed the request pattern let venting start jobs ("could
you believe this day", "book club was awful"), `abhishek3059` was asked to
choose between "Confirm every job (Recommended)" and "Strict pattern +
confirm". His reply, quoted exactly (spelling and line breaks kept):

> Confirmation is okay i also now see that followup question is required in certain Senarios like tilling to tell the current temperature outside it will be redundant to ask you want me to check the
> weather ? so it needsto be bypassed and directly use weather tool. Idon't know how the bad will be confirmation.
> before every toolcall it is I think
> we don't need to
> mention every tool call just ask for the a confirmation at
> surface and more for the job ( only from a task let's say it asked
> should I ran this task if there is a confirmation to
> run all tools can
> be called so I think Comesutila
> Can be on task land with listed to be
> used. tool if possible

Reading, as recorded by Claude Code (`claude-opus-5-5`):

1. Every job needs one spoken confirmation after an offer. The pattern path is
   removed: `delegate_task` is allowed only when trusted code says an offer is
   pending and the owner's whole next turn is a bare affirmative.
2. Quick single tools, such as a weather read, are not jobs and need no
   confirmation. They stay gated by `policy.decide` (tool enabled, tier rules).
   A weather read is a T1 connector that is not built yet.
3. Inside a confirmed job, the tools admitted for that job run without further
   confirmation (`policy.admit`, `offered_tools`; unchanged).
