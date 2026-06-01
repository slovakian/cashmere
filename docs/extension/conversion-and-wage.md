# Conversion, wage resolution & the badge

Once a price is detected as `{ amount, currencyCode }`, it has to become a work-time
badge in the user's wage currency.

## Wage resolution — `lib/account.ts`

`resolveActiveWage(settings, snapshot) → { hourlyRate, currency, source }`.

- **Manual:** when no job is selected (or not signed in), use the settings'
  `hourlyRate` + `currencyCode`. `source = "manual"`.
- **Job:** when signed in and a job is selected, use that job's effective rate and
  currency (`effectiveHourlyRate` derives an hourly figure from an hourly or
  salaried job). `source = "job"`.
- **Unavailable:** selected job missing or rate ≤ 0 → `source = "unavailable"`; the
  engine does nothing.

The **account snapshot** (`/api/extension/snapshot`, cached in `storage.local`) and
the auth bridge are reused as-is — supporting context, not part of the engine. The
engine treats the resolved rate as **opaque**: net-vs-gross is decided upstream.

## FX conversion — `lib/engine/fx-table.ts`

There are **no live exchange-rate calls**. A static table ships in the bundle:

- `BUNDLED_FX` is a map of **units per 1 USD** (the pivot) with an `asOf` date stamp.
  Refresh it by editing the constant in a normal extension release and bumping
  `asOf`.
- `convert(amount, from, to, table, { convertForeign })` pivots through USD. It
  returns `null` when a rate is missing, or when `convertForeign` is off and the
  price is foreign (the caller then skips it).
- `mergeFxOverrides(base, overrides)` layers the user's rate overrides on top of the
  bundled defaults without mutating the base — so a user can correct any rate
  without a new build.

> **Staleness is accepted by design.** This is a motivational tool, not a forex
> terminal (PRODUCT.md: out of scope — financial-grade accuracy). The `asOf` stamp
> and the editable overrides are the mitigations; see
> [known-limitations.md](./known-limitations.md).

## Work-time + formatting — `lib/wage.ts`, `lib/engine/time-format.ts`

- `minutesToAfford(amount, hourlyRate)` = `(amount / hourlyRate) * 60`.
- `formatBadge(minutes, format)` → visible text with a leading space:
  - `"hoursMinutes"` (default): `" (34h 15m)"`, `" (5h 0m)"`, `" (37m)"`, `" (<1m)"`.
  - `"workDays"`: `" (4.2 work days)"` at 8h/day.
- `formatBadgeAria(minutes)` → spelled-out label, e.g. `"Life cost: 5 hours 0
  minutes"`, used as the host's `aria-label`.

## The glue — `lib/engine/badge.ts`

`computeBadgeContent(match, context) → BadgeContent | null` is the single pure
function the controller calls per match. It:

1. converts `match.amount` from `match.currencyCode` to the wage currency
   (honouring `convertForeign`);
2. returns `null` if there's no rate, or the result is below `minThreshold`
   (compared in the wage currency);
3. computes `minutesToAfford` and returns `{ text, ariaLabel }` using the chosen
   display format.

`null` means "don't annotate this price" — the renderer is never called for it.

## Worked example

User wage `$20/hr`, wage currency USD, default FX table.

- Page shows `€10` on a `.de` site.
- Detector: `{ amount: 10, currencyCode: "EUR" }`.
- Convert: `10 EUR ÷ 0.92 (EUR per USD) ≈ $10.87`.
- Work-time: `10.87 / 20 × 60 ≈ 32.6 min`.
- Badge: `" (32m)"`, aria `"Life cost: 0 hours 32 minutes"` → rendered after the
  `€10` text node.
