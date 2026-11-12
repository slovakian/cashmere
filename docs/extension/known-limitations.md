# Known limitations & deliberate trade-offs

Some problems in this domain are genuinely not fully solvable. Rather than hide
them, the engine makes a deterministic, tested choice and we document the residual
risk. Others are conscious v1 scope cuts.

## Not fully solvable (we ship a deterministic answer)

### 1. Currency symbol ambiguity

`$` is USD/CAD/AUD/NZD/MXN/SGD/HKD/…; `¥` is JPY/CNY; `kr` is SEK/NOK/DKK/ISK. From
the symbol alone you cannot know the currency. We ship the resolution chain (explicit
code → user per-symbol default → page locale → TLD → global default) and accept that
a US user on a `.com` site quoting Canadian dollars with a bare `$` will be read as
USD. **Mitigations:** the per-symbol default setting; a future site→currency override
map; optionally showing the resolved code on hover.

### 2. Single-separator number ambiguity

`1,234` is ambiguous (1234 vs 1.234). The parser picks a deterministic,
currency/locale-aware answer that will sometimes be wrong. Made explicit and
exhaustively tested rather than pretended solved.

### 3. Framework-reconciled sibling removal

A few aggressively-reconciling parents may strip our foreign badge sibling. We
re-inject once per scan (idempotent) and rely on the high-frequency blacklist to
avoid an infinite fight. If a whole class of sites proves impossible inline, an
overlay-layer approach (positioning badges over prices) is the documented fallback —
kept on file but not built, because it's fragile and expensive on scroll/transform/
virtualized pages.

### 4. Stale bundled FX rates

We convert without live rates. Staleness is accepted by design; mitigated by the
`asOf` stamp, an "approximate" framing, and user-editable overrides. Not a
correctness bug — a deliberate scope choice (this is a motivational tool, not a forex
terminal).

## Conscious v1 scope cuts

- **Single bare ASCII-letter symbols are not matched** (`L`, `P`, `R`, `K`, `D`,
  `G`, `Q`, `B`). They're far too noisy ("L" = litres, "P" = page). Those currencies
  still match via their ISO code or a multi-character symbol.
- **One badge per text node.** Because we never split text nodes, multiple prices in
  a _single_ text node (e.g. `"$3 and $5"` all in one node) get one badge. Prices in
  separate nodes — the overwhelmingly common case — each get their own.
- **Ranges show two badges.** `$10–$20` is annotated as two amounts; we don't
  collapse a range into a single combined badge in v1.
- **`k`/`M`/`B` and CJK myriad suffixes** (`2k`, `3M`, `万`, `억`) are not parsed by
  default — too ambiguous for checkout prices.
- **No OCR.** Prices baked into images or `<canvas>` are out of scope.
- **Multi-currency / alternate display modes** are out of scope for v1; the engine keeps the resolved
  currency code on each match and conversion as a discrete step so a future display mode
  can consume the same detector output later.

## Implementation follow-ups (not blockers)

- Surface the new settings (`displayFormat`, `minThreshold`, `convertForeign`,
  `symbolDefaults`, `fxOverrides`, `blockedDomains`) in the popup UI (Phase 4).
- Move the settings schema into `@wagesav3/schemas` if signed-in sync of the new
  fields is wanted.
- Build the Playwright E2E suite (see [testing.md](./testing.md)).
- Refresh `BUNDLED_FX` on a regular release cadence and bump its `asOf`.
