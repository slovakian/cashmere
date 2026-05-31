# Salary effective-hours — design

Date: 2026-05-22
Status: Draft (post-grill, pre-implementation-plan)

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
- Migration of existing data. The product has no real users yet; the migration is the additive column and nothing more.

## Definition of `annualHours`

`annualHours` is **the number of hours per year your life is committed to this job, as the user defines "committed."** Not "standard work-year hours." Not "compensated hours." A user-anchored number whose semantic is captured in `notes`.

Implications baked into the AI interview:

- **Paid time off (vacation, holidays, sick) is always subtracted from working hours regardless of whether it's paid.** Paid-ness only matters for net pay (future scope). Time off is time the job has no claim on your life. Paid PTO therefore makes the effective hourly rate go _up_, not down.
- **Lunch breaks are ambiguous and must be asked.** Some users count an unpaid lunch as job-time ("I'm tied up, I can't be home"). Some don't ("I'm not working"). The AI does not impose a doctrine. It asks, records the user's framing, and respects it.
- **Commute is not asked proactively** in v1, to keep the interview short. If a user volunteers commute time, the AI honors it.

This definition is the spec's load-bearing decision. The integer and the notes both serve it.

## Data model

Single additive change to `Job`:

```prisma
model Job {
  // ...existing fields
  notes  String?  // nullable; freeform AI-authored rationale for the integer fields above
}
```

- One nullable `text` column on `Job`. Not salary-specific by name — HOURLY jobs may also accumulate notes ("weekend differential not modeled yet", "tips not included"). Naming as a general field avoids adding a second similar column later.
- `annualHours` stays `Int?`. No JSON, no structured schedule, no new tables.
- `WorkSession`'s snapshot contract is **unchanged**. Sessions still freeze `hourlyRateMinorSnapshot` derived from `annualSalaryMinor / annualHours`. No migration ripple beyond the column add.

Why not structured JSON: we don't yet know the right vocabulary (paid vs unpaid PTO, holidays, sick, on-call, partial-pay leave, etc.). Committing to a schema now would lock us into guesses. Freeform notes preserve the _story_ of the estimate cheaply; when deductions / PTO / goals arrive and reveal the fields that actually matter, we add structured columns alongside `notes` then. Old jobs keep working; neither `annualHours` nor `notes` has to change shape.

## Coupling invariant — `annualHours` is canonical

The integer is always the source of truth for the rate computation. `notes` is explanatory prose _about_ the integer. To prevent prose/integer drift across model versions, prompt regressions, and partial edits:

- **`notes` may only be written in the same tool call that writes `annualHours`.** The AI tool layer (`createJob`, `updateJob`) enforces this: a call passing `notes` without `annualHours` is rejected.
- Writing `annualHours` without `notes` is permitted but discouraged. The AI is prompted to always pair them.
- Other tool calls that don't touch `annualHours` (renaming a job, changing currency, updating `annualSalaryMinor`) leave `notes` untouched.
- The UI does not let the user edit `notes` directly. The only writer is the AI through the tool boundary.

This makes "the prose disagrees with the math" architecturally impossible for AI-driven writes.

## AI behavior — the interview

Two entry points, one playbook.

### Posture

The AI's posture is **eager to interview**, regardless of how much information the user has already provided. Users typically don't know their real annual hours; even users who type a number have usually not subtracted lunch, holidays, etc. The AI's job is to surface the assumptions, not to defer to user input.

- If the user provides `annualHours` explicitly ("create a job at $120k, 2000 hours"), the AI does **not** silently honor it. It starts the interview anyway, framed as "let me make sure we're counting that the same way," and confirms the assumptions before persisting.
- If the user explicitly opts out of the interview ("just use 2000, I've already done the math"), the AI complies and writes `notes` recording that the user opted out: _"User opted out of interview; using 2000 hours per their request."_

### Primary: chat-driven job creation

When the user creates a job through the sidebar chat and the model determines `wageType=SALARY` (either user said "salary" or the description implies it), the system prompt directs the model to interview before calling `createJob`. Canonical questions:

- Roughly how many hours do you actually work in a typical week?
- Lunch breaks during that time — do you want to count them as job-time (your life is committed even if you're not working) or not? _(No default; ask the user.)_
- How many weeks of vacation per year? _(Subtract regardless of paid/unpaid.)_
- Roughly how many paid holidays and sick days do you take in a year? _(Subtract regardless.)_
- Any unpaid time off you expect this year?

Model then:

1. Computes `annualHours` from the collected inputs using the user's lunch framing.
2. Writes a short `notes` rationale that includes the user's framing decision (e.g. _"40h/week × 50 weeks − 2 weeks vacation − 10 holidays; user counts lunch as job-time. ≈ 1960h."_).
3. Calls `createJob` with `{ wageType: "SALARY", annualSalaryMinor, annualHours, notes }`.

### Secondary: ad-hoc revision from anywhere

User says "help me figure out my hours" or "my PTO went up by a week" from any chat context. AI:

1. Calls `list_jobs` to read the existing job's `notes`.
2. Asks only about what changed; does not re-interview from zero.
3. Preserves the user's lunch-framing decision unless the user reverses it.
4. Recomputes `annualHours`.
5. Calls `updateJob` with the new `{ annualHours, notes }` pair.

### Tool surface changes

- `jobShape` (the schema returned by `list_jobs` and the mutation tools) gains `notes: string | null`.
- `createJob` input gains optional `notes: string`.
- `updateJob` input gains optional `notes: string`.
- Tool-layer validation: `notes` is only accepted in a call that also sets `annualHours`. Calls passing `notes` alone are rejected with a clear error so the model can correct.
- `notes` length: soft-targeted to 200–400 chars in the tool description; no hard server cap initially (revisited if it becomes a problem).

### Behavioral guardrails (in the system prompt, not validation)

- `annualHours` should fall in a plausible range (~500–3500). Out-of-range outputs should trigger the model to re-ask rather than persist nonsense.
- For HOURLY jobs the model does **not** proactively interview — those users already have a number. `notes` is still permitted on HOURLY jobs but only when the user volunteers something worth capturing.

## Form behavior

- **Create-job form**: structure unchanged. `annualHours` default stays `2080` when `wageType=SALARY` so users who genuinely want to type a number aren't blocked.
- **Visible warning under the `annualHours` field on the SALARY path**: copy along the lines of _"This is a rough default. Small differences here (lunch breaks, vacation, holidays) accumulate to hours of your life over a year. Ask the AI in the sidebar to walk through it — it makes a real difference."_ The warning is always shown on the SALARY path, not gated on whether the user has edited the field.
- **Job detail / edit page**: when `notes` is non-null, render it as a read-only block labeled "AI assumptions" (or similar copy). Not directly editable. CTA next to the block: "Ask the AI to revise" — opens the sidebar chat with a prefilled prompt referencing this job.
- The notes block is rendered for any job that has notes, not just SALARY.

Rationale for read-only-in-form: per the coupling invariant, only the AI writes `notes`. User edits would let the prose and the integer drift independently — exactly what we're preventing.

## Edge cases

- **No annual salary, only monthly/weekly**: AI must convert to annual before calling `createJob`. v1 does not introduce alternate pay-period storage.
- **User opts out of the interview**: AI honors, writes notes recording the opt-out.
- **Server-side validation**: `annualHours > 0`. No upper bound enforced in the DB — the plausibility check lives in the prompt.
- **Extension**: no changes. The extension reads `effectiveHourlyRate` from the snapshot, which only depends on `annualSalaryMinor` and `annualHours`. Notes are irrelevant client-side for now.

## Testing

- Prisma migration applies cleanly to a fresh DB.
- AI tool tests for `createJob` and `updateJob`:
  - `notes` round-trips when passed alongside `annualHours`.
  - `notes` passed _without_ `annualHours` is rejected at the tool layer.
  - Notes is optional.
- `list_jobs` tool returns `notes` in its job shape.
- Form tests:
  - The SALARY warning under `annualHours` renders only when `wageType=SALARY` and not for HOURLY.
  - `annualHours` default value is still 2080 on the SALARY path.
- Job detail page: notes block renders when set, hidden when null, never in editable form fields.
- Manual AI smoke check (not a CI gate): feed the model a salaried-user description ("I work 9-6 with an hour for lunch, take three weeks off two of them paid, ten federal holidays") and confirm: the AI asks the lunch question; produced `annualHours` is in the plausible range; `notes` references the inputs and the lunch framing.

## Open questions deferred to writing-plans

- Exact copy for the form warning, the "AI assumptions" block label, and the canonical interview questions.
- Whether the revision CTA opens the sidebar with a literal prefilled message or just focuses it with the job context loaded.
- Whether the notes block should also render a "Ask the AI to revise" action when `notes IS NULL` on a SALARY job (encouraging the upgrade path for users who created via the form).
- Whether to add a server-side max length on `notes` (e.g. 2000 chars) as defense-in-depth.
