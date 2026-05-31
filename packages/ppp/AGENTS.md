# @wageslav3/ppp

Pure, framework-agnostic purchasing-power-parity conversions.

## Model (v1, current)

Two numbers per country:

- `pppFactor` = local currency units per international dollar (World Bank `PA.NUS.PPP`).
- `marketFxRate` = local currency units per USD at market exchange rate (US = 1.0). Hand-curated, approximate.

PPP conversions pivot through international dollars:

```
intlDollars = amountHome / home.pppFactor
amountTarget = intlDollars * target.pppFactor
```

So $40 earned in the US (`pppFactor 1.0`) maps to ~฿540 of equivalent local purchasing power in Thailand (`pppFactor 13.5`). Approximate by design.

The **feels-like** framing ("$40 here feels like ~$107 in Thailand") comes from the gap between `pppFactor` and `marketFxRate` — the "Big Mac index" effect:

```
priceLevel(C) = pppFactor(C) / marketFxRate(C)
multiplier    = priceLevel(home) / priceLevel(target)
equivalentInHomeCurrency = amountHome * multiplier
```

- `data.ts` — hand-curated `COUNTRIES` record (~20 countries), bundled at build time. Each row carries `pppFactor` + `marketFxRate`.
- `convert.ts` — `convertPpp`, `convertFeelsLike`, `toIntlDollars`, `fromIntlDollars`. Pure.
- `flag.ts` — `flagEmoji`: ISO alpha-2 → regional-indicator emoji. Pure, data-free.
- `format.ts` — `Intl.NumberFormat` wrapper that respects per-currency fractional-digit quirks.
- `types.ts` — `Country`, `ConversionResult`, `FeelsLikeResult`, zod schema.

No I/O, no React, no server functions. Web app and extension both consume directly.

## v2 (planned, not implemented)

Move the dataset from a bundled constant to D1, refreshed on a cron schedule. The conversion math does **not** change; the surface area added is data plumbing.

Required to ship v2:

1. `PppRate` table in `packages/db` (Prisma): `countryCode PK`, all `Country` fields, `updatedAt`.
2. Cron-triggered Worker that fetches World Bank `PA.NUS.PPP` and upserts rows quarterly.
3. Server functions in `apps/web/src/data/ppp-rate/`: `get-ppp-rates.ts` (public, cached) and `get-user-ppp-prefs.ts` (protected).
4. User schema gains `homeCountryCode` + `comparisonCountryCodes`; localStorage becomes the anonymous fallback.
5. ~~Optional second number per country (`marketFxRate`) to enable the "feels like $80 back home" framing~~ — **shipped in v1.** `marketFxRate` and `convertFeelsLike` now power the live timer "feels-like" footer. The v2 D1 dataset must carry `marketFxRate` alongside `pppFactor`.

`data.ts` stays as the seed / offline fallback. The package's public API (`convertPpp`, `formatAmount`, types) is stable across v1 and v2 — only the source of `Country` records changes.

## Refreshing v1 data

Edit `data.ts`. Numbers come from <https://data.worldbank.org/indicator/PA.NUS.PPP>. Bump `dataYear` when you do.
