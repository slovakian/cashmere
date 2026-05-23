# Salary effective-hours — design

Date: 2026-05-22
Status: Draft (brainstorming output, pre-implementation-plan)

## Problem

The product supports both `HOURLY` and `SALARY` jobs end-to-end (DB, web app, Chrome extension, AI tools), but salaried users get a brittle effective hourly rate. Today a SALARY `Job` carries `annualSalaryMinor` and a single `annualHours` integer (default 2080), and `WorkSession` snapshots a derived `hourlyRateMinorSnapshot = annualSalaryMinor / annualHours`.

Most salaried workers do not know their real annual hours. They know fragments — "I work about 45 hours a week, take three weeks off, two of them paid." The current form asks for a single integer with a default of 2080 and no help producing it, so the resulting effective hourly rate is whatever the user guesses (or, more often, the unexamined default). That undermines the product's core thesis that the timer should reflect honest unit-time earnings.

Deductions and goals are coming, but those are future scope. For v1 we want to make the existing gross-pay path defensible for salaried users without painting the schema into a corner.

## Goal

A salaried user should leave job creation with an `annualHours` integer that is the result of a short AI-led interview, and the assumptions behind that integer should be persisted alongside the job in human-readable form so the user can review and the AI can revise.

## Non-goals

- Schedule modeling (weekly hours pattern, day-of-week breakdowns).
- PTO accrual or balance tracking.
- Deductions, net pay, taxes.
- Goals or allocations.
- Retroactive repricing of historical sessions when assumptions change. The existing snapshot rule in `PRODUCT.md` already covers this — past sessions stay frozen.
- Pay stub OCR / upload (explicitly out of scope in `PRODUCT.md`).

## Data model

Single additive change to `Job`:

```prisma
model Job {
  // ...existing fields
  notes  String?  // nullable; freeform AI-authored rationale for assumptions (any wageType)
}
```

- One nullable `text` column on `Job`. Not salary-specific by name — HOURLY jobs may also accumulate notes ("weekend differential not modeled yet", "tips not included"). Naming as a general field avoids adding a second similar column later.
- `annualHours` stays `Int?`. No JSON, no structured schedule, no new tables.
- `WorkSession`'s snapshot contract is **unchanged**. Sessions still freeze `hourlyRateMinorSnapshot` derived from `annualSalaryMinor / annualHours`. No migration ripple beyond the column add.

Why not structured JSON: we don't yet know the right vocabulary (paid vs unpaid PTO, holidays, sick, on-call, partial-pay leave, etc.). Committing to a schema now would lock us into guesses. Freeform notes preserve the *story* of the estimate cheaply; when deductions / PTO / goals arrive and reveal the fields that actually matter, we can extract structure then and backfill via AI.

## AI behavior — the interview

Two entry points, one playbook.

### Primary: chat-driven job creation

When the user creates a job through the sidebar chat and the model determines `wageType=SALARY` (either user said "salary" or the description implies it), the system prompt directs the model to ask a small canonical set of questions **before** calling `createJob`:

- Roughly how many hours do you work in a typical week?
- How many weeks of vacation per year, and are they paid?
- Paid holidays and sick days you actually take in a year?
- Any unpaid time off you expect?

Model then:

1. Computes `annualHours` from the collected inputs.
2. Writes a short rationale ("40h/week × 50 weeks − 2 unpaid weeks + 10 paid holidays already baked in ≈ 1960h").
3. Calls `createJob` with `{ wageType: "SALARY", annualSalaryMinor, annualHours, notes }`.

### Secondary: ad-hoc revision from anywhere

User says "help me figure out my hours" or "my PTO went up by a week" from any chat context. AI:

1. Reads the existing job's `notes` (included in the tool's job-context payload).
2. Asks only about what changed; does not re-interview from zero.
3. Recomputes `annualHours`.
4. Calls `updateJob` with the new `annualHours` and a rewritten `notes` reflecting current assumptions.

### Tool surface changes

`createJob` and `updateJob` AI tools each get an optional `notes: string` parameter. No other AI surface changes.

### Behavioral guardrails (in the system prompt, not validation)

- `annualHours` should fall in a plausible range (~500–3500). Out-of-range outputs should trigger the model to re-ask rather than persist nonsense.
- For HOURLY jobs the model does **not** proactively interview — those users already have a number. `notes` is still permitted on HOURLY jobs but only when the user volunteers something worth capturing.

## Form behavior

- **Create-job form**: structure unchanged. `annualHours` default stays `2080` for users who already know their number. Add a one-line nudge under the field when `wageType=SALARY`: *"Not sure? Ask the AI in the sidebar — it can interview you and fill this in."*
- **Job detail / edit page**: when `notes` is non-null, render it as a read-only block labeled "AI assumptions" (or similar copy). Not directly editable in the form. CTA next to the block: "Ask the AI to revise" — opens the sidebar chat with a prefilled prompt referencing this job.
- The notes block is rendered for any job that has notes, not just SALARY.

Rationale for read-only-in-form: keeping the AI as the single writer for the prose prevents the integer and the notes from drifting apart through divergent edits. The user can always override by talking to the AI.

## Edge cases

- **No annual salary, only monthly/weekly**: AI must convert to annual before calling `createJob`. v1 does not introduce alternate pay-period storage.
- **Pre-existing salary jobs**: `notes` stays null; UI simply hides the block. No backfill, no migration of existing rows beyond the column add.
- **Server-side validation**: `annualHours > 0`. No upper bound enforced in the DB — the plausibility check lives in the prompt.
- **Extension**: no changes. The extension reads `effectiveHourlyRate` from the snapshot, which only depends on `annualSalaryMinor` and `annualHours`. Notes are irrelevant client-side for now.
- **Migration of existing jobs**: adding a nullable text column is safe on existing data; no defaults required.

## Testing

- Prisma migration applies cleanly to a fresh DB and to a DB seeded with existing jobs (HOURLY and SALARY).
- AI tool tests for `createJob` and `updateJob`: notes round-trips through the tool boundary, is optional, and accepts reasonable length input.
- Form tests: the SALARY-only nudge under `annualHours` renders only when `wageType=SALARY` and not for HOURLY.
- Job detail page: notes block renders when set, hidden when null, and is not present in the editable form fields.
- Manual AI smoke check (not a CI gate): feed the model a few salaried-user descriptions ("I work 9-6 with an hour for lunch, take three weeks off two of them paid, ten federal holidays") and confirm the produced `annualHours` is in the plausible range and the `notes` references the inputs.

## Open questions deferred to writing-plans

- Exact copy for the form nudge and the "AI assumptions" block.
- Whether the revision CTA opens the sidebar with a literal prefilled message or just focuses it with context.
- Whether the AI tool definition should hint at a notes max length (e.g. 500 chars) or leave it unbounded.
