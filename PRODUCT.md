# Seneca — Product Vision

The authoritative product brief. Agents should read this before touching jobs, the extension bridge, deductions, or chat. Architecture details live elsewhere (root `AGENTS.md`, per-package `AGENTS.md`); this file is _what we are building and why_.

## Core loop

Estimate an honest life-cost wage → see prices as work time (browser extension) → motivate better money decisions.

An account unlocks **jobs** (and later **deductions** / **goals**) — features that turn a rough wage into an accurate picture of someone's earnings. The on-site shift timer and work-session history were removed (WAG-6). Do not reintroduce a site timer unless product direction changes.

Purchasing-power-parity (PPP) country comparisons were removed from the product (WAG-5). Do not reintroduce feels-like / basket PPP UI or a `@wagesav3/ppp` package unless product direction changes.

## Data model direction (not yet implemented)

The end-state shape we're aiming at. Implementation will happen in stages; do not build all of this at once.

### Job (signed-in only)

A user-defined source of income with the context needed to compute _after-deduction_ earnings.

- Wage or salary details (rate, currency, schedule).
- Location, used to derive tax jurisdiction.
- Deductions: tax, retirement (401k etc.), benefits, etc. Users can enter these manually, or describe them in natural language and have an AI structure them.
- Eventually: pay stub uploads to auto-derive deductions. Not now — only when there's a clear user incentive.
- The **active job** feeds the browser extension's life-time cost conversions.

### Earnings

Derived from the user's wage assumptions (and, later, deductions). Gross and net should both be surfaced when deductions exist. Net/gross toggles are **signed-in only**.

### Snapshotting vs live recomputation

When historical earnings records return in a later product shape, wage and deduction shape should be frozen at record time so edits to a job do not rewrite the past. Prefer suffixing frozen fields with `Snapshot` in the schema.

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

Goals allocate against **net by default when deductions are configured** on the relevant job. When deductions are missing, allocations fall back to gross and the goal displays an inline nudge: _"This goal is using gross earnings. Add deductions to your job for accurate net-based progress."_

### Overflow

Sum of active allocations is **hard-blocked at >100%** of net earnings. Users must rebalance before adding a goal that would push them over. Soft warnings invite ignoring; we want the user to feel the constraint.

### Hours framing (the wage-slave thesis applied to goals)

Every goal shows its cost in **life hours**, prominently, alongside dollars: _"$500 = 42 hours of your life at $12/hr."_ This is the same insight the browser extension delivers on shopping pages, brought inside the app for the user's own goals. It is the strongest brand expression and should never be hidden behind a toggle.

When a goal completes, the celebration leads with hours, not dollars: _"You worked 42 hours for this. Spend it well."_

### Multi-job scoping

Goals are user-level by default but can be **scoped to a specific job** at creation. ("10% of my barista earnings goes to rent; 5% of all earnings goes to vacation.") Scope is fixed once the goal is created — changing scope would invalidate historical progress.

### Auth gate

Goals are **signed-in only**, alongside jobs / deductions. Anonymous users see a teaser on home — a sample goal card with a "Sign in to set a goal" CTA — so the feature is discoverable without being usable.

## AI in Seneca

AI is a **money interface**, not a feature. Prefer a **guided** wage-estimation coach (option lists + questions) over open chat. Code mode for math; validate user replies so off-topic answers fail closed.

### Surfaces

- **Guided home → inset `/chat` (v1).** Logged-in home lists prose actions that open inset chat and auto-send a predetermined prompt. When the agent needs a constrained answer it calls `suggest_choices` so muted choice cards appear in the thread (plain text input stays available). Code-mode / Clef coach remains deferred.
- **Command-bar (Cmd+K, later).** One-shot questions without opening a panel.

### Capabilities

- **Job wage interview.** Walk through hourly vs salary, country, and honest annual hours before persisting a job.
- **Conversational goal creation (later).** _"I want an Xbox in three months without spending more than 15% of my earnings."_ → AI creates the goal, sets the allocation, flags infeasibility.
- **Expense ingestion (later).** User pastes a bill, statement, or natural-language list. AI structures it into recurring expense records.
- **Ask-anything (grounded).** _"How long until I can afford a $2k vacation?"_

AI must always be grounded in the user's actual data. Numbers it produces should be traceable back to specific jobs, goals, or expenses — not vibes.

## Anonymous → signed-in

Browsing the marketing/extension surfaces works without an account. Jobs, AI tools, and the extension account snapshot require sign-in.

- If they came in as an anonymous Better Auth user and then upgrade to a real auth method, **transfer their assets and delete the original anonymous account**. Better Auth's anonymous plugin exposes a hook for this transfer — use it; do not roll our own.

## Home country

- Associated with a job (pay jurisdiction / location context).
- Eventually: IP-based default guess on first load. User can always override.

## Out of scope (for now)

- On-site shift timer / work-session history UI.
- Pay stub OCR / upload.
- Financial-grade accuracy. We are a motivational tool, not TurboTax.
- Purchasing-power-parity (PPP) country comparisons / feels-like framing.
- Multi-currency wages within a single job.
- Generic chatbot behavior. AI must be grounded in the user's actual data; we don't ship a general assistant.

## Glossary

- **Job**: a user-defined income source with wage (and later deductions), used for extension life-time cost and future net earnings.
- **Allocation**: a percentage of a user's earnings directed toward a specific purpose. The unifying primitive behind goals and expenses.
- **Goal**: an allocation with optional target amount and optional cadence. Three shapes: purchase (fixed target), recurring savings (no target), expense coverage (target resets on a cadence).
- **Expense**: a recurring obligation (rent, insurance, subscription) represented internally as an expense-coverage goal.
