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
| OD-G5: GR-1 request pattern | **Approved 2026-12-01** | First answer (2026-11-19): offered a word list, a word list with an ask fallback, or a local model classifier, he chose none and wrote: "we need to think on the idea on understanding the user intentions on the problem, understand what the user is meaning emotionally what type of response to give". On 2026-12-01 he approved the design in [OD-G5 approval](#od-g5-approval-2026-12-01) below, writing: "for the od-g5 please approve it even if we cant test it immediately we will.eventually test it @6pm so its fine go ahead". The live voice test is not run yet. |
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

1. **Explicit request:** the owner's own words in this turn contain a fixed
   request pattern (as `policy.ASKED` does for memory). Then the gate allows.
2. **Spoken confirmation:** otherwise the gate denies with `not_asked`, and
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
   fact (OD-G2). A classifier replaces the pattern only after a labelled set
   of owner turns is measured.

Known limits: the patterns are English only, and a paraphrase that misses the
pattern costs one confirmation question.

Acceptance cases (from the governance design, section 7): venting creates no
job; an explicit request creates one; an offer followed by the owner's "yes"
creates one; a model-only claim that the owner agreed is denied; a stale or
reused confirmation is denied.
