# WageSlav3 — Product Vision

The authoritative product brief. Agents should read this before touching the timer, PPP, sessions, jobs, deductions, or the sidebar. Architecture details live elsewhere (root `AGENTS.md`, per-package `AGENTS.md`); this file is _what we are building and why_.

## Core loop

Track earnings in real time → contextualize what that money is worth → motivate better money decisions.

Anyone can use the timer without an account. An account unlocks **jobs**, **sessions history**, and **deductions** — features that turn the timer from a novelty into an accurate picture of someone's earnings.

## The PPP experience

The point of PPP in this product is **not** currency conversion. It is to show a user that their money is worth a different amount of _life_ in another place. Two framings, both shown:

### 1. Feels-like framing (primary)

"$40 here feels like **$110** in Chiang Mai." / "฿1,800 here feels like **$15** in NYC."

Math: convert home → international dollars → target country, then convert _back to home currency_ at the target's PPP factor. The result is a multiplier (or de-multiplier) in the unit the user already understands. This is the headline number.

**The name is directionally neutral by design.** A user in Thailand looking at the US sees their money buy _less_, not more. "Uplift" or "multiplier" framing would mislead. "Feels-like" works in both directions — going from cheap to expensive countries is just as motivating in reverse ("you'd need $X more to live the same way over there").

Internal code/types should use `equivalent` (e.g. `equivalentInHomeCurrency`); user-facing copy uses "feels like."

The current package math (`packages/ppp/src/convert.ts`) already produces the target-currency number (฿540 THB). The feels-like number is the same intl-dollar pivot, re-expressed in home currency. Both numbers should be shown — feels-like as the lead, local currency as supporting context.

### 2. Basket framing (secondary, the charm)

"= ~5 pad thais, ~2 hour-long massages, ~8 Big Macs"

Each country gets a hand-curated list of **5–10 iconic items** with approximate local prices. Iconic = recognizable, evocative, locally meaningful (street food, transit, a beer, a haircut, a massage, a movie ticket). One slot per country is reserved for a **universal anchor** (Big Mac) so users can compare across countries using a rung they recognize.

Curation principles:

- Accuracy is approximate by design. "About 5 pad thais" not "$3.42 cheaper."
- Refresh prices on a slow cadence (quarterly or yearly). Drift is fine.
- Don't automate. The whole appeal is that a human picked these items.
- Big Mac is the only required item across countries; everything else is country-specific.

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
- **PPP factors recompute live.** When World Bank data updates and Thailand's factor moves, every historical session's feels-like / basket comparison reflects the new factor. The user is seeing "what this old money would feel like _today_," which is the honest answer.
- **Home country is snapshotted** on the session (digital nomad case). PPP comparisons compute from that snapshot forward.
- **Deductions are snapshotted** at session creation in shape, but the _rates_ (tax brackets etc.) may still be looked up live depending on jurisdiction. TBD when we build deductions.

## Anonymous → signed-in

The timer works without an account. Preferences (home country, comparisons, hourly wage) live in localStorage. When a user signs in:

- If they came in as an anonymous Better Auth user and then upgrade to a real auth method, **transfer their assets and delete the original anonymous account**. Better Auth's anonymous plugin exposes a hook for this transfer — use it; do not roll our own.
- LocalStorage preferences migrate into the user's DB record on first sign-in. After that the DB is the source of truth and the user edits from there.

## Home country

- User-selectable (current behavior).
- Eventually: IP-based default guess on first load. User can always override.
- Home country can change (digital nomad case is real). Sessions store the home country snapshot at the time they were created so historical PPP doesn't shift retroactively.

## Out of scope (for now)

- Pay stub OCR / upload.
- Financial-grade accuracy. We are a motivational tool, not TurboTax.
- Automated basket pricing. Humans pick the items and the numbers.
- Multi-currency wages within a single job.

## Glossary

- **PPP factor**: local currency units per international dollar. Source: World Bank `PA.NUS.PPP`.
- **Feels-like** (user copy) / **equivalent** (code): PPP-equivalent value of an amount, expressed back in the user's home currency. Directionally neutral — works whether the user's money goes further or less far in the target country.
- **Basket**: the curated list of iconic items used to render the "= X of Y" framing.
- **Session**: a single tracked work period, with optional breaks, owned by a user and (when signed in) a job.
- **Job**: a user-defined income source with wage and deductions, used to compute after-tax earnings on sessions.
