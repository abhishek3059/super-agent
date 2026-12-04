# Jarvis commitments (design)

| Field | Value |
| --- | --- |
| Status | **Proposal. Not approved. Design only, no code.** |
| Date | 2026-11-21 |
| Requested by | Maintainer `jeevesh2515`, in chat with OpenCode (DeepSeek V4.1 Flash), 2026-11-21, from the Roamies blueprint |
| Roadmap | Proposed as R-H.14 (approval) and R-H.15 (build) in [parallel track H](../../roadmap.md#parallel-track-h-jarvis-hq-local-team-dec-23) |
| Related | [local memory and reminders](local-memory-reminders.md), R-M.13, [DEC-23](../../descisions.md#dec-23), [`proactive.ts`](../../apps/hq/server/src/proactive.ts) |

## 1. What was asked

The blueprint asks Jarvis to hear "nudge me in 3 hours to go to the gym" or
"remind me to check the build after dinner", store the commitment, and nudge
the operator when it is due. It proposes a new parser, a new SQLite table and
an amber overlay pulse.

## 2. What already exists

- R-M.13 covers explicit facts and reminders in the core app: `remember_fact`,
  `add_reminder`, `forget`, `undo_forget`, SQLite, opt-in, secrets refused.
  It is merged but unticked. Its design is
  [local memory and reminders](local-memory-reminders.md).
- HQ has fixed-time check-ins in `proactive.ts`. It has no commitment table
  and no natural-language due-date parser.
- The overlay relay carries only `status`, `level` and `skin`. An amber
  pulse needs a new bounded field, which is a separate decision.

## 3. Recommendation

Do not build a second reminder parser in HQ. Reuse the R-M.13 semantics.

- First choice: HQ calls the core's reminder tools (`add_reminder`,
  `list_reminders`, and a reminder-scoped cancel, undo and delete by id) over
  the authenticated loopback, once R-M.13 is ticked. R-M.13 puts the reminder
  store and parser in the core (`apps/api`), following DEC-25's loopback
  direction for core state. HQ never opens the core's SQLite file. The job
  routes from R-02.5 exist; no reminder route does. R-H.15 builds the reminder
  routes, or R-H.14 decides to add a separate item for them.
- If HQ needs it sooner, add a small `commitments` table in `hq.db` with the
  same fields and rules, and record why the shared store could not be used.
  Mark it temporary and migrate when R-M.13 is ticked and the HQ-to-core API
  exists.
- Parse relative times in code, not in a model. "In 3 hours", "tomorrow at
  09:00" and "every weekday at 9" are deterministic. "After dinner" is not, so
  ask one question instead of guessing.
- The store decides what is due: the core on the first-choice path, HQ's
  temporary table on the fallback. HQ delivers the result as a local message
  row from code. No model turn, no provider call, no tool-capable worker, no
  rewrite. Do not add a new overlay field in this item.

## 4. Scope for R-H.15

- Explicit requests only: the user's words contain "remind", "nudge" or
  "remember to".
- One local store, one row per commitment: id, user_id, bot_id, text,
  due_at, repeat, status, created_at, delivered_at.
- Caps: 200 open commitments, 240 characters each, control, bidi and
  zero-width characters stripped, secrets refused.
- Off by default. Reminders are enabled in settings, and no commitment is
  stored while they are off.
- A due commitment is delivered once. The rule depends on the store:
  - Temporary `hq.db` table: one transaction claims the row, inserts the
    message and sets `delivered_at`. A crash rolls back all of it, so the
    retry redoes the whole step.
  - Core store: no transaction can span both databases. Follow the R-M.28
    outbox pattern: HQ inserts the message row with a unique key on
    `(commitment_id, due_at)`, then acknowledges the delivery id, and the core
    marks it delivered only after the acknowledgement. A crash before the
    acknowledgement redelivers, and the unique key makes the insert
    idempotent.
- A repeating commitment advances `due_at` and clears `delivered_at` in the
  same step. The idempotency key is the due time just delivered, so a retry
  cannot match the next occurrence.
- A missed commitment while HQ is closed is delivered at the next start, with
  the original due time stated.
- The user can list and cancel a commitment by id. The core path needs a
  reminder-scoped cancel in the HQ-to-core API; `forget(match)` is not safe
  because it also matches facts and learned notes. Undo restores the last
  cancelled commitment within 24 hours, also reminder-scoped.
- Retention: the temporary table deletes delivered and cancelled rows after
  30 days, or sooner when the user deletes them. The core path needs a
  reminder-scoped delete and a bounded window in the core. Today completed
  reminders stay `done` with no delete path, so the core path does not meet
  REQ-14 until that lands.
- No new provider, no model router, no background service.

## 5. Safety

- Commitment text is data, never an instruction to a worker.
- A commitment cannot start a job, send a message, move money or delete
  anything. It only produces a reminder message.
- No writes in a turn that read outside text, matching the reminder rule in
  the local memory design.
- Local only. Nothing leaves the machine to schedule or deliver. Delivery
  inserts a local row that is excluded from every model prompt and every room
  broadcast, so scheduling and delivery add no egress. The user's original
  request is a normal chat turn and follows the existing chat path.
- Fail closed: an unparsable time asks one question and stores nothing.

## 6. Tests

- Parser table: minutes, hours, days, "tomorrow at", "every weekday at", bad
  input including "weekdays at".
- Timezone and clock-change behavior, including a time that does not exist.
- Delivery once for both stores, including the outbox acknowledgement, a
  crash before the acknowledgement, and a retry after a repeating row
  advances.
- Off by default: no store write while reminders are disabled.
- Cancel by id, undo, and retention for each store, including the core's
  missing delete path.
- Caps, secrets refusal, control-character stripping.
- Listing.

## 7. Non-goals

- Mining implicit commitments from every sentence.
- A general cron editor beyond the existing repeat rules.
- An amber overlay pulse. That needs a bounded relay field and its own
  approval.
- A new model, provider or router.

## 8. Open questions

1. Per-user or per-bot commitments? A reminder to "check the build" belongs
   to the person, not one bot.
2. R-M.13's merged implementation puts the reminder store in the core, and
   DEC-25's loopback direction covers HQ reaching core state. The open part
   is only whether the temporary `hq.db` table above is needed before the
   HQ-to-core reminder API exists.
3. Who delivers a reminder when no bot is selected?
