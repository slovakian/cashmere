# The price engine (detection & parsing)

This is the hard part: finding prices in arbitrary text, in any currency, and
turning them into a `{ amount, currencyCode }` pair. Four pure modules cooperate.

## `currency-registry.ts`

Static currency data and lookups. Built from the popup's `CURRENCY_OPTIONS` (the
single source of truth for symbols) and augmented with two facts the rest of the
engine needs:

- **`decimals`** — how many minor-unit digits a currency has. Most are 2; JPY, KRW,
  VND, ISK, HUF, the CFA francs etc. are **0**; the Gulf dinars (BHD, KWD, OMR, …)
  are **3**. This drives both number parsing and formatting.
- **`defaultSymbolPosition`** — informational only; matching accepts either position
  because real pages violate conventions.

Key functions:

- `getCurrency(code)` → metadata (case-insensitive).
- `currencyDecimals(code)` → decimal count, defaulting to 2.
- `symbolToCurrencyCodes(symbol)` → candidate ISO codes for a symbol.
- `allSymbolsLongestFirst()` → every marker, longest-first, for greedy matching.

Two non-obvious bits:

- **Ambiguous symbol families.** The popup data assigns disambiguated symbols
  (`CA$`, `A$`), so a bare `$` would otherwise map to a single code. A small
  `SYMBOL_FAMILIES` map records that bare `$` is `USD/CAD/AUD/…`, `¥` is `JPY/CNY`,
  `kr` is `SEK/NOK/DKK/ISK`, etc. The order is a weak prior — most common first.
- **ISO codes as markers.** `USD`/`EUR`/`GBP` don't list their code in the symbol
  data, so the registry also indexes each code as a marker for itself; that's how
  `USD 12` / `12 EUR` are recognised.

ℹ️ The spec's `isoNumberCode` field is intentionally omitted — nothing consumes it,
so populating ~160 of them would be dead data. Add it later for multi-currency display if needed.

## `number-parser.ts`

`parseAmount(raw, { decimals }) → number | null`. Owns all separator
disambiguation. Steps:

1. **Normalise digits** — Arabic-Indic (`١٢٣`), Persian (`۱۲۳`), and fullwidth
   (`１２３`) digits are mapped to ASCII first.
2. **Strip grouping whitespace** — regular space, NBSP, thin space, narrow NBSP,
   figure/hair space are always grouping.
3. **Disambiguate `.` vs `,`:**
   - Both present → the **rightmost** is the decimal separator
     (`1.234,56` → 1234.56, `1,234.56` → 1234.56).
   - One separator, exactly `decimals` trailing digits → decimal
     (`12,99` → 12.99 for a 2-decimal currency).
   - One separator, a clean three-digit group that isn't a valid decimal → grouping
     (`1.234` → 1234, `1,23,456` → 123456 Indian grouping).
   - A short non-grouping trailing run → decimal (`12,5` → 12.5).
   - Zero-decimal currency → the separator is always grouping
     (`¥1.200` → 1200).

Returns `null` for empty or non-numeric tokens.

> **Hard, unsolvable case:** a single-separator token like `1,234` is genuinely
> ambiguous (one-thousand-two-hundred vs one-point-two-three-four). The rule above
> picks a deterministic, currency/locale-aware answer; some inputs will still be
> wrong. We made the rule explicit and exhaustively tested rather than pretend it's
> solved. See [known-limitations.md](./known-limitations.md).

## `currency-resolver.ts`

`resolveCurrency(match, context) → string | null` decides which ISO code an
ambiguous symbol means, via a deterministic chain (highest priority first):

1. **Explicit ISO code** in/adjacent to the match (`US$`, `12 USD`, `R$`) — always
   trusted.
2. **User per-symbol default** (a setting: "treat bare `$` as CAD").
3. **Page locale** — `document.documentElement.lang`'s region/language.
4. **TLD / hostname** heuristic (`.ca` → CAD, `.com.au` → AUD).
5. **Global default** currency (the wage currency), else the first/most-common
   candidate.

A hint is only applied when it names one of the _symbol's_ candidates — e.g. a
German locale won't turn a `$` into EUR. Pure: every signal arrives via `context`,
nothing is read from globals.

> **Hard, unsolvable case:** the symbol alone can't tell you `$` means USD vs CAD on
> a `.com` site that quotes Canadian dollars. We ship the deterministic chain plus
> user overrides and accept residual mis-resolution.

## `price-detector.ts`

`findPrices(text, context) → PriceMatch[]` ties the three together. A `PriceMatch`
is `{ start, end, amount, currencyCode, raw }` (offsets into the text; the resolved
code is kept on the match for multi-currency display later).

How it matches:

- Four regex passes — symbol-prefix (`$12`), symbol-suffix (`12 €`), code-prefix
  (`USD 12`), code-suffix (`12 USD`) — over a number grammar that allows grouped
  digits, non-Latin digits, and grouping spaces.
- Overlapping raw matches are deduped, preferring the earliest start and longest
  span.
- Each marker is classified (`getCurrency(marker)` → explicit code, else symbol),
  resolved to a currency, and the amount parsed with **that currency's decimal
  count**.
- Amounts that resolve to `null` or `≤ 0` are dropped.

Behaviours worth knowing:

- **Ranges and sale pairs each get their own match** — `$10–$20` → two, `$19.99
$9.99` → two. v1 does not collapse a range into one badge (a documented later
  refinement).
- **Per-unit suffixes are left alone** — `$3.99/lb` matches `$3.99`; `/lb` stays in
  the page text.
- **"from" / "up to" are ignored qualifiers.**
- **False-positive avoidance** — dates (`12/31/2024`), phone numbers (`555-1234`),
  and version strings (`v1.2.3`) have no adjacent currency marker, so they don't
  match. **Single bare ASCII letters are dropped as symbols** (`L`, `P`, `R`, `K`,
  …) because they're far too noisy; those currencies still match via their ISO
  code.

See [conversion-and-wage.md](./conversion-and-wage.md) for what happens to a
`PriceMatch` next.
