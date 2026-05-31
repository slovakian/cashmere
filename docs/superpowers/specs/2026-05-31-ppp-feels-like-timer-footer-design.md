# Live PPP "feels-like" footer on the timer — Design

**Date:** 2026-05-31
**Status:** Approved (pending spec review)
**Scope:** First user-facing surface for PPP. Shows live "feels-like" conversions of
current timer earnings for up to 3 user-chosen countries, in a footer on the homepage
timer. Foundation for reusing the same conversion layer in a future earnings dashboard.

## Background

`@wageslav3/ppp` already does pure PPP conversion (`convertPpp`), pivoting through
international dollars to produce a **target-currency** amount ($40 → ฿540). The product
brief (`PRODUCT.md` → "The PPP experience") makes clear the headline experience is **not**
that number. It is the **feels-like** framing: _"$40 here feels like **$107** in
Thailand"_ — a multiplier expressed back in the user's **home** currency.

That feels-like number cannot be computed from `pppFactor` alone: a pure PPP round-trip
(home → intl$ → home) is always ×1. The multiplier comes from the gap between a country's
**market exchange rate** and its **PPP factor** (the "Big Mac index" effect). The package
has no market-FX data today; the package `AGENTS.md` flags `marketFxRate` as the planned
addition for exactly this. This design adds it as bundled, hand-curated, approximate data —
the same ethos as the existing `pppFactor`.

## Decisions (locked)

1. **Headline = true feels-like**, computed from bundled market-FX data added to the PPP
   package. No live network fetch.
2. **Feels-like only.** We do **not** show the secondary local-currency amount (฿540).
   Pairing two different PPP quantities is confusing. Local-context charm is deferred to the
   future **basket** framing ("≈ 5 pad thais").
3. **Form factor:** a footer strip on the timer page, up to **3** pinned comparison
   countries, glanceable, timer stays the star.
4. **Always-visible anchor:** each chip shows a persistent **multiplier badge** ("2.7×") so
   the strip is meaningful even at $0.00 before the timer starts. The dollar amount updates
   live alongside it.
5. **Flag emoji** next to each country name. Derived purely from the ISO country code (no new
   data field).

## Architecture

Three layers, each with one responsibility, matching existing conventions:

1. **`@wageslav3/ppp`** — gains `marketFxRate` data + a pure `convertFeelsLike` function +
   a pure `flagEmoji` helper. No I/O, no React.
2. **Timer store** (`apps/web/src/features/timer/store`) — the `preferences` slice gains the
   user's chosen comparison countries, persisted to localStorage. Conversions are **derived
   selectors**, never stored — they recompute per clock tick exactly like `useEarnings()`.
3. **UI** — a `TimerComparisonFooter` component rendered in the existing `Page.Footer` slot
   on `_main/index.tsx`.

## Layer 1 — `@wageslav3/ppp` package

### `types.ts`

- Add `marketFxRate: z.number().positive()` to `countrySchema` (and therefore `Country`).
  Semantics: **local currency units per USD, at market exchange rate.** US = `1.0`.
- Add a new result type:

  ```ts
  export interface FeelsLikeResult {
    fromCountry: Country;
    toCountry: Country;
    fromAmount: number;            // amount in home currency
    equivalentInHomeCurrency: number; // headline number, in HOME currency
    multiplier: number;            // equivalentInHomeCurrency / fromAmount
    dataYearMin: number;
  }
  ```

### `data.ts`

- Add a `marketFxRate` to all 20 country rows. Hand-curated, approximate, ~2023/2024
  vintage to match the existing `dataYear`. Sourcing comment mirrors the existing
  `pppFactor` comment block. Indicative starting values (refine during implementation; these
  are approximate by design):

  | Code | pppFactor | marketFxRate (per USD) |
  |------|-----------|------------------------|
  | US   | 1.0       | 1.0                    |
  | CA   | 1.21      | 1.36                   |
  | MX   | 9.95      | 17.0                   |
  | GB   | 0.69      | 0.79                   |
  | DE   | 0.74      | 0.92                   |
  | FR   | 0.74      | 0.92                   |
  | IT   | 0.66      | 0.92                   |
  | ES   | 0.62      | 0.92                   |
  | JP   | 102.0     | 150.0                  |
  | KR   | 873.0     | 1330.0                 |
  | CN   | 4.19      | 7.2                    |
  | IN   | 22.9      | 83.0                   |
  | TH   | 13.5      | 36.0                   |
  | VN   | 7900.0    | 24500.0                |
  | BR   | 2.34      | 5.0                    |
  | AU   | 1.45      | 1.52                   |
  | ZA   | 7.4       | 18.5                   |
  | AE   | 2.0       | 3.67                   |
  | TR   | 8.5       | 32.0                   |
  | PL   | 1.84      | 4.0                    |

### `convert.ts`

Add a pure function (no change to `convertPpp`):

```ts
// priceLevel = how cheap a country actually is, relative to its market FX.
//   priceLevel(C) = pppFactor(C) / marketFxRate(C)
// US ≈ 1.0; Thailand ≈ 13.5/36 ≈ 0.375 (cheaper).
// multiplier = priceLevel(home) / priceLevel(target)
//   = how much further the same nominal home money goes in the target.
export function convertFeelsLike(
  amountHome: number,
  home: Country,
  target: Country,
): FeelsLikeResult {
  const homePriceLevel = home.pppFactor / home.marketFxRate;
  const targetPriceLevel = target.pppFactor / target.marketFxRate;
  const multiplier = homePriceLevel / targetPriceLevel;
  return {
    fromCountry: home,
    toCountry: target,
    fromAmount: amountHome,
    equivalentInHomeCurrency: amountHome * multiplier,
    multiplier,
    dataYearMin: Math.min(home.dataYear, target.dataYear),
  };
}
```

Worked example: $40 earned in the US, compared to Thailand →
`homePriceLevel = 1.0`, `targetPriceLevel ≈ 0.375`, `multiplier ≈ 2.67` →
`equivalentInHomeCurrency ≈ $107`. Directionally neutral: a user in Thailand comparing the
US gets `multiplier ≈ 0.375` ("feels like ~$15"), exactly as the brief requires.

### `flag.ts` (new, small)

```ts
// ISO 3166-1 alpha-2 → regional-indicator emoji. Pure, data-free.
export function flagEmoji(code: string): string { ... }
```

Two-letter code → two regional-indicator codepoints. Returns `""` for malformed input.

### `index.ts`

Export `convertFeelsLike`, `FeelsLikeResult`, and `flagEmoji`. `convertPpp` and all existing
exports stay.

### Tests (`convert.test.ts` + a small `flag.test.ts`)

- `convertFeelsLike`: cheaper target → multiplier > 1; pricier target → multiplier < 1;
  identical country → multiplier === 1; `equivalentInHomeCurrency === amountHome * multiplier`.
- `flagEmoji`: `"TH"` → 🇹🇭, `"US"` → 🇺🇸, malformed → `""`.

## Layer 2 — Timer store

### `types.ts` (`PreferencesSlice`)

Add:

```ts
comparisonCountryCodes: string[];
addComparisonCountry: (code: string) => void;
removeComparisonCountry: (code: string) => void;
```

### `slices/preferences-slice.ts`

- Default `comparisonCountryCodes: []`.
- `MAX_COMPARISON_COUNTRIES = 3` (exported const).
- `addComparisonCountry(code)`: no-op if already present, if it equals `homeCountryCode`, or
  if at the cap. Otherwise append. Persist (when `hasLoadedPreferences`).
- `removeComparisonCountry(code)`: filter it out. Persist.
- Refactor the private `writePreferences` to persist the **whole** preferences object
  (`hourlyWage`, `homeCountry`, `comparisonCountryCodes`) rather than positional args — this
  removes the brittle "remember to pass every field" pattern. Update the three call sites.
- `loadPreferencesFromStorage`: read `comparisonCountryCodes`, validating it is an array of
  strings; ignore otherwise. Backward-compatible with existing stored blobs that lack the key.
- **Home-country invariant:** if a user picks a comparison country and later sets that as
  their home country, the duplicate must not linger. `setHomeCountryCode` filters the new home
  code out of `comparisonCountryCodes` before persisting.

The storage key (`wageslav3.timer.preferences`) is unchanged; the blob just gains a field.

### `selectors.ts`

Add a pure selector + hook:

```ts
export interface Comparison {
  code: string;
  country: Country;
  flag: string;
  result: FeelsLikeResult;
}

export function selectComparisons(s: TimerStore): Comparison[] {
  const home = getCountry(s.homeCountryCode) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!;
  const earnings = selectEarnings(s);
  return s.comparisonCountryCodes
    .map((code) => {
      const country = getCountry(code);
      if (!country) return null; // valid ISO code we simply have no PPP/FX data for
      return {
        code,
        country,
        flag: flagEmoji(code),
        result: convertFeelsLike(earnings, home, country),
      };
    })
    .filter((c): c is Comparison => c !== null);
}

export function useComparisons(): Comparison[] {
  return useTimerStore(selectComparisons);
}
```

Recomputes per clock tick automatically (depends on `selectEarnings`, which depends on
`now`). `useTimerField.comparisonCountryCodes()` etc. are auto-generated by the existing
`createSelectors()` pattern; the explicit actions are reached the same way as
`setHomeCountryCode`.

### Index re-exports

Add `useComparisons`, `selectComparisons`, `Comparison`, and `MAX_COMPARISON_COUNTRIES` to
`features/timer/index.ts` alongside the existing selector exports.

## Layer 3 — UI

### `_main/-components/timer-comparison-footer.tsx` (new)

Rendered inside the existing `Page.Footer` in `_main/index.tsx`:

```tsx
<Page.Footer>
  <TimerComparisonFooter />
</Page.Footer>
```

Behaviour:

- Reads `useComparisons()`, `useHomeCountry()`, `useTimerField.comparisonCountryCodes()`, and
  the add/remove actions.
- Each pinned country renders a chip (horizontal row, up to 3):
  - `🇹🇭 Thailand` — name + flag emoji.
  - **"feels like $107"** — `equivalentInHomeCurrency` formatted with the **home** money
    formatter (it is in home currency). Reuse `useMoneyFormatter()` (home currency).
  - A small persistent **multiplier badge** — e.g. `2.7×`. Formatted to one decimal. This is
    the always-visible anchor; it does not depend on earnings being > 0.
  - A small ✕ to remove (calls `removeComparisonCountry`).
- **"+ Compare"** control: reuse the existing home-country `DropdownMenu` pattern from
  `index.tsx`. Lists `SUPPORTED_COUNTRY_CODES`, excluding the home country and
  already-pinned codes. Disabled (with a hint) when at the 3-cap.
- **Empty state:** when no comparisons are pinned, the footer shows a single quiet
  "Compare your earnings abroad +" affordance that opens the same picker.
- Styling matches the existing footer/header treatment (font-mono, muted, uppercase tracking
  where appropriate). Multiplier badge styled like the existing `text-primary` accents.

The footer is shown for everyone (anonymous included) — PPP is not auth-gated. No server,
no DB; comparison prefs live in localStorage like `homeCountryCode`.

### Copy

- Headline per chip: `feels like {formattedEquivalent}` (lowercase, matching the timer's
  `earned` / `elapsed` label voice).
- Multiplier badge: `{n.n}×`.
- No local-currency amount anywhere (locked decision #2).

## Data flow

```
clock tick → now changes
  → selectBillableMs → selectEarnings (home-currency earnings)
    → selectComparisons: for each pinned code,
        convertFeelsLike(earnings, homeCountry, targetCountry)
      → useComparisons() → TimerComparisonFooter re-renders
```

Add/remove a country → preferences slice mutates `comparisonCountryCodes` → persists to
localStorage → selector recomputes.

## Error / edge handling

- **Unknown / unsupported comparison code** (e.g. stored from a future build): `getCountry`
  returns `undefined`; `selectComparisons` filters it out silently. No crash.
- **Home country has no data:** falls back to `COUNTRIES[DEFAULT_HOME_COUNTRY]` (existing
  pattern).
- **Earnings = 0** (timer not started): `equivalentInHomeCurrency` is `$0.00`; the multiplier
  badge still shows the meaningful ratio.
- **Comparison === home:** prevented at add-time and on home-country change; defensively, a
  same-country result is multiplier 1 and harmless if it ever slips through.
- **Cap exceeded:** `addComparisonCountry` no-ops past 3; the picker is disabled at the cap.
- **SSR:** `comparisonCountryCodes` defaults to `[]` on server and first client render, then
  rehydrates after mount (same approach as `homeCountryCode`) — no hydration mismatch.

## Testing

- **Package:** unit tests for `convertFeelsLike` (directional cases, identity, arithmetic
  relationship) and `flagEmoji`.
- **Store:** extend preferences-slice tests — add respects cap/dedupe/home-exclusion,
  remove, persistence round-trip through localStorage, and `setHomeCountryCode` evicting a
  matching comparison. Add a `selectComparisons` test (filters unknown codes; recomputes with
  earnings).
- **UI:** light — rely on selector/store tests for logic. (No component test harness changes
  required beyond what exists.)

## Out of scope (deferred)

- Basket framing ("≈ 5 pad thais").
- Secondary local-currency amount.
- Earnings dashboard surface (this conversion layer is built to be reused there).
- Moving PPP/FX data to D1 + cron refresh (package `AGENTS.md` v2).
- Server/DB persistence of comparison prefs and the anonymous→signed-in migration of them
  (localStorage only for now, consistent with current `homeCountryCode`).
- Per-session snapshotting of home country / PPP (relevant only once sessions render historical
  PPP; the live timer always uses current data).

## Files touched

**New**
- `packages/ppp/src/flag.ts` (+ `flag.test.ts`)
- `apps/web/src/routes/_main/-components/timer-comparison-footer.tsx`

**Modified**
- `packages/ppp/src/types.ts` — `marketFxRate`, `FeelsLikeResult`
- `packages/ppp/src/data.ts` — `marketFxRate` on all rows
- `packages/ppp/src/convert.ts` — `convertFeelsLike`
- `packages/ppp/src/convert.test.ts` — feels-like tests
- `packages/ppp/src/index.ts` — new exports
- `apps/web/src/features/timer/store/types.ts` — `PreferencesSlice` additions
- `apps/web/src/features/timer/store/slices/preferences-slice.ts` — actions, persistence, cap
- `apps/web/src/features/timer/store/slices/preferences-slice` tests
- `apps/web/src/features/timer/store/selectors.ts` — `selectComparisons` / `useComparisons`
- `apps/web/src/features/timer/index.ts` — re-exports
- `apps/web/src/routes/_main/index.tsx` — render the footer
- `packages/ppp/AGENTS.md` — note `marketFxRate` now exists; feels-like shipped
```
