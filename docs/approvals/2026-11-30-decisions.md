# Decisions of 2026-11-30: branch rules, R-02.5 route, PR ownership

Maintainer `abhishek3059` decided the following in chat with Claude Code
(`claude-opus-5-5`) on 2026-11-30. Under [DEC-21](../../descisions.md#dec-21)
one maintainer's approval is enough. Claude Code recorded it at his
instruction.

His request, quoted exactly:

> "Remove the local adapter merge the previous open pr's which are accepted
> our decisions let jeevesh handle hermes setup give me a whatsapp message to
> tell him about what is discussed with hermes. Proceed with the roadmap, the
> thing is there is lot of development roadblock. Which blocks the pr's to be
> merged and testing implementation"

He then chose the options below from a list of choices.

## Branch rules

Chosen option: "Yes, 0 approvals (Recommended)".

The `develop` ruleset (id 26835591) required one approving review and
code-owner review. A PR author cannot approve their own PR, so every PR waited
on the other maintainer. That contradicted [DEC-19](../../descisions.md#dec-19)
and [DEC-22](../../descisions.md#dec-22). The change that DEC-19's
[decision record](shared-ai-reviewer-decision.md) asked for was made on
2026-11-30:

| Rule on `develop` | Before | After |
| --- | --- | --- |
| Required approving reviews | 1 | 0 |
| Code-owner review | required | not required |
| Required status check | Repository checks | Repository checks (unchanged) |
| Force push and deletion | blocked | blocked (unchanged) |

The `main` ruleset (id 26800304) was read on the same day and left as it is:
one required approving review, the **Repository checks** status check, and
force pushes and deletions blocked. Both branches now match roadmap item
R-R.4. The `main` ruleset also requires code-owner review.

Both rulesets list two bypass actors with bypass mode "always": the
repository admin role and the user `jeevesh2515`. So either maintainer can
bypass the review rule and the force-push and deletion blocks. AGENTS.md
section 3 limits when an agent may use the admin bypass.

The shared reviewer stays the review gate on `develop` (AGENTS.md section 9),
and a maintainer still says when to merge (AGENTS.md section 3).

## R-02.5 evidence route

Chosen option: "HQ voice -> core ledger (Recommended)".

After [PR #85](https://github.com/abhishek3059/super-agent/pull/85) removed
the local adapter, no voice path in the core delegates a job. R-02.5 is now
to be evidenced through HQ. This is not built yet: today `send_task` hands
work to the bot's own Hermes agent. HQ's OpenAI Realtime voice tool `send_task`
will create a job in the core ledger over 127.0.0.1 with the token. The call
keeps talking while the job runs off the voice loop. The job will run on the core
runner with `HostedPlanner` (R-02.F7). So the hosted run named in
`docs/implementation/ph02-ledger-evidence.md`, `docs/implementation/ph02-task-log.md`,
`tasks/005-fixed-sample-workers.md` and roadmap R-02.F7 is still part of R-02.5.

**R-02.F4 comes first.** "Job control reachable from a voice session" is one of
the three conditions under which F2 must already be closed by handshake-time
authentication ([decisions](r01-10-decisions.md), section 3). So R-02.5 is
built only after R-02.F4 is ticked. R-02.F4 is in PR #68.

This route uses the same wiring that R-M.25 later extends with result briefs
([job pipeline proposal](../design/brain/job-pipeline.md) section 10). It is not
a tick or a part of R-M.25. For this route only, it settles the language
question OD-P1: the Python core is the brain service, reached by HQ over
loopback. This is a partial answer. R-M.23 and OD-P1 to OD-P6 stay open.

## PR ownership

- PR #68 (R-02.7 slices 2 to 4, R-02.F3, R-02.F4): chosen option "Ask Jeevesh
  (Recommended)". `jeevesh2515` rebases it on `develop` and drops its edits to
  the removed local adapter.
- Hermes setup, including PR #83 (the WSL2 Hermes install doc), goes to
  `jeevesh2515`. The shared reviewer gave #83 REVISE on 2026-11-30: a merge
  conflict in `docs/learnings/README.md`, and a `sudo uv` command that fails
  for a user who is not root.

## Done the same day

- PRs #84 and #85 were merged by Claude Code with the admin bypass, on
  `abhishek3059`'s confirmation in chat after the shared reviewer's PASS.
  Each PR has a comment that names him.
- PRs #47, #48, #51 and #53 were closed as stale, with a comment pointing to
  #84.
