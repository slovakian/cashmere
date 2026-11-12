# WageSav3 — Product Vision

The authoritative product brief. Agents should read this before touching the timer, sessions, jobs, deductions, or the sidebar. Architecture details live elsewhere (root `AGENTS.md`, per-package `AGENTS.md`); this file is _what we are building and why_.

## Core loop

Track earnings in real time → contextualize what that money is worth (life-time cost via the extension) → motivate better money decisions.

Anyone can use the timer without an account. An account unlocks **jobs**, **sessions history**, and **deductions** — features that turn the timer from a novelty into an accurate picture of someone's earnings. Goals and AI close the loop: life-cost shows what money costs in hours; goals say what it's worth across intent.

Purchasing-power-parity (PPP) country comparisons were removed from the product (WAG-5). Do not reintroduce feels-like / basket PPP UI or a `@wagesav3/ppp` package unless product direction changes.

## Data model direction (not yet implemented)

The end-state shape we're aiming at. Implementation will happen in stages; do not build all of this at once.

### Job (signed-in only)

A user-defined source of income with the context needed to compute _after-deduction_ earnings.

- Wage or salary details (rate, currency, schedule).
- Location, used to derive tax jurisdiction.
- Deductions: tax, retirement (401k etc.), benefits, etc. Users can enter these manually, or describe them in natural language and have an AI structure them.
- Eventually: pay stub uploads to auto-derive deductions. Not now — only when there's a clear user incentive.

### Session (the timer's persistence)

Created the moment the timer starts. Updated on a throttle while running. Finalized on stop.

- Sessions are **not** purely start/stop. They support breaks (lunch break of 28m subtracted from billable time) and likely will become composable so AI can construct them from natural language ("I worked 9 to 5, took a 40-minute lunch").
- A session is associated with a job (when one exists) so deductions can be applied at compute time.
- Manual entry: users can add past sessions by form or by describing them to an AI.
- Anonymous users get _live_ sessions in memory only. Signed-in users get persisted history.

### Earnings

A derived view over sessions, not a stored quantity. We compute gross from session time × wage, then apply the job's deductions to get net.

**Both net and gross are surfaced to the user.** A toggle in the sidebar (or wherever earnings are displayed) lets them switch. The toggle is **gated behind sign-in**: anonymous users see only gross, with a tooltip on the disabled toggle along the lines of _"Create an account (even anonymous) to see your net earnings — more accurate than gross because deductions like tax and 401k are factored in."_ This is one of the small upgrades that makes the signed-in experience tangibly more useful.

### Snapshotting vs live recomputation

A session's stored data is **what was earned**, not how that money feels today. Rules:

- **Wage is frozen** at session creation. If the user changes their hourly rate next month, last week's sessions still reflect the old rate.
- **Home country is snapshotted** on the session (digital nomad / currency context).
- **Deductions are snapshotted** at session creation in shape, but the _rates_ (tax brackets etc.) may still be looked up live depending on jurisdiction. TBD when we build deductions.

## Goals & allocations (not yet implemented)

The third leg of the core loop: **motivate better money decisions.** Life-cost shows what a dollar costs in _hours_. Goals show what a dollar means for _another purpose_ — the Xbox, next month's rent, a trip.

### The allocation abstraction

Every goal is an **allocation** against the user's earnings. The three user-facing shapes are presentations of one data model:

- **Purchase goal** — allocation + fixed target amount. ("Xbox Series X, $500.") Completes when filled.
- **Recurring savings** — allocation + no target. ("10% of everything to savings.") Runs indefinitely; user can pause or close.
- **Expense coverage** — allocation + target that resets on a cadence. ("Rent: $1,400/month.") Progress resets each period.

Building one model that covers all three is non-negotiable for v1, even though the first UI only renders a single purchase goal. Refactoring the schema later would be painful.

### Math: both directions

Either end of the goal can be fixed; the other is derived:

- User sets a **deadline** → we compute the allocation % needed and warn if unrealistic at current earnings pace.
- User sets an **allocation %** → we compute the ETA from the rolling earnings rate.

A toggle in the goal-edit UI lets the user flip which side is "locked."

### Gross vs net

Goals allocate against **net by default when deductions are configured** on the relevant job. When deductions are missing, allocations fall back to gross and the goal displays an inline nudge: _"This goal is using gross earnings. Add deductions to your job for accurate net-based progress."_ The earnings net/gross toggle (see Session section) applies here too.

### Overflow

Sum of active allocations is **hard-blocked at >100%** of net earnings. Users must rebalance before adding a goal that would push them over. Soft warnings invite ignoring; we want the user to feel the constraint.

### Hours framing (the wage-slave thesis applied to goals)

Every goal shows its cost in **life hours**, prominently, alongside dollars: _"$500 = 42 hours of your life at $12/hr."_ This is the same insight the browser extension delivers on shopping pages, brought inside the app for the user's own goals. It is the strongest brand expression and should never be hidden behind a toggle.

When a goal completes, the celebration leads with hours, not dollars: _"You worked 42 hours for this. Spend it well."_

### Multi-job scoping

Goals are user-level by default but can be **scoped to a specific job** at creation. ("10% of my barista shifts goes to rent; 5% of all earnings goes to vacation.") Scope is fixed once the goal is created — changing scope would invalidate historical progress.

### Live in-session UI

While the timer runs, the insights sidebar shows the **single pinned goal** with:

- Progress bar (percentage filled).
- Live dollar contribution from the current session.
- Hours remaining (in user's working time, not wall time).

The single-pinned UI is the v1. Multi-goal stacked bars and per-goal cards arrive when goals graduate past the validation phase.

### Auth gate

Goals are **signed-in only**, alongside jobs / sessions history / deductions. Anonymous users see a teaser in the sidebar — a sample goal card with a "Sign in to set a goal" CTA — so the feature is discoverable without being usable.

### Snapshotting

Goal allocations are snapshotted into each session's contribution record when the session is finalized. Changing an allocation % later affects future sessions only; historical contributions stay frozen. This matches the wage-snapshotting rule in the Session section.

## AI in WageSav3 (not yet implemented)

AI is a **money interface**, not a feature. The goal is for users to talk to their earnings the same way they'd talk to a knowledgeable friend who has all their numbers in front of them. Prefer natural language wherever a form would otherwise stand.

### Surfaces

- **Insights-sidebar chat panel (v1).** A persistent chat input in the right sidebar, scoped to the user's sessions, jobs, goals, and expenses. Always-on, low-friction.
- **Dedicated `/ask` route (later).** Full chat surface for longer conversations and richer responses.
- **Command-bar (Cmd+K, later).** One-shot questions without opening a panel.

### Capabilities

- **Conversational goal creation.** _"I want an Xbox in three months without spending more than 15% of my earnings."_ → AI creates the goal, sets the allocation, flags infeasibility.
- **End-of-session summary.** A short human paragraph after each session: _"You earned $87. That covered 4 days of groceries and bumped your Xbox fund to 42%."_
- **Expense ingestion.** User pastes a bill, statement, or natural-language list. AI structures it into recurring expense records (which then participate in the allocation model as expense-coverage goals).
- **Ask-anything.** _"How long until I can afford a $2k vacation?" "What % of my income went to rent this month?"_

AI must always be grounded in the user's actual data. Numbers it produces should be traceable back to specific sessions, goals, or expenses — not vibes.

## Anonymous → signed-in

The timer works without an account. Preferences (home country, hourly wage) live in localStorage. When a user signs in:

- If they came in as an anonymous Better Auth user and then upgrade to a real auth method, **transfer their assets and delete the original anonymous account**. Better Auth's anonymous plugin exposes a hook for this transfer — use it; do not roll our own.
- LocalStorage preferences migrate into the user's DB record on first sign-in. After that the DB is the source of truth and the user edits from there.

## Home country

- User-selectable (current behavior).
- Eventually: IP-based default guess on first load. User can always override.
- Home country can change (digital nomad case is real). Sessions store the home country snapshot at the time they were created.

## Out of scope (for now)

- Pay stub OCR / upload.
- Financial-grade accuracy. We are a motivational tool, not TurboTax.
- Purchasing-power-parity (PPP) country comparisons / feels-like framing.
- Multi-currency wages within a single job.
- Generic chatbot behavior. AI must be grounded in the user's actual data; we don't ship a general assistant.

## Glossary

- **Session**: a single tracked work period, with optional breaks, owned by a user and (when signed in) a job.
- **Job**: a user-defined income source with wage and deductions, used to compute after-tax earnings on sessions.
- **Allocation**: a percentage of a user's earnings directed toward a specific purpose. The unifying primitive behind goals and expenses.
- **Goal**: an allocation with optional target amount and optional cadence. Three shapes: purchase (fixed target), recurring savings (no target), expense coverage (target resets on a cadence).
- **Expense**: a recurring obligation (rent, insurance, subscription) represented internally as an expense-coverage goal.
