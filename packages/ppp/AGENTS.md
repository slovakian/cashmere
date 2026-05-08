# @wageslav3/ppp

Pure, framework-agnostic purchasing-power-parity conversions.

## Model (v1, current)

One number per country: `pppFactor` = local currency units per international dollar (World Bank `PA.NUS.PPP`). All conversions pivot through international dollars:

```
intlDollars = amountHome / home.pppFactor
amountTarget = intlDollars * target.pppFactor
```

So $40 earned in the US (`pppFactor 1.0`) maps to ~฿540 of equivalent local purchasing power in Thailand (`pppFactor 13.5`). Approximate by design.

- `data.ts` — hand-curated `COUNTRIES` record (~20 countries), bundled at build time.
- `convert.ts` — `convertPpp`, `toIntlDollars`, `fromIntlDollars`. Pure.
- `format.ts` — `Intl.NumberFormat` wrapper that respects per-currency fractional-digit quirks.
- `types.ts` — `Country`, `ConversionResult`, zod schema.

No I/O, no React, no server functions. Web app and extension both consume directly.

## v2 (planned, not implemented)

Move the dataset from a bundled constant to D1, refreshed on a cron schedule. The conversion math does **not** change; the surface area added is data plumbing.

Required to ship v2:

1. `PppRate` table in `packages/db` (Prisma): `countryCode PK`, all `Country` fields, `updatedAt`.
2. Cron-triggered Worker that fetches World Bank `PA.NUS.PPP` and upserts rows quarterly.
3. Server functions in `apps/web/src/data/ppp-rate/`: `get-ppp-rates.ts` (public, cached) and `get-user-ppp-prefs.ts` (protected).
4. User schema gains `homeCountryCode` + `comparisonCountryCodes`; localStorage becomes the anonymous fallback.
5. Optional second number per country (`marketFxRate`) to enable the "feels like $80 back home" framing in addition to the v1 "฿540 in Thailand" framing.

`data.ts` stays as the seed / offline fallback. The package's public API (`convertPpp`, `formatAmount`, types) is stable across v1 and v2 — only the source of `Country` records changes.

## Refreshing v1 data

Edit `data.ts`. Numbers come from <https://data.worldbank.org/indicator/PA.NUS.PPP>. Bump `dataYear` when you do.
