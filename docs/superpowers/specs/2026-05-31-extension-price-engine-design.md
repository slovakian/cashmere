# WageSlav3 Extension — Price Detection Engine (v1 technical spec)

**Status:** Draft for review · **Date:** 2026-05-31 · **Scope owner:** extension

This is a technical specification, not an implementation plan. It defines _what the
price-detection engine must do, under which real-world conditions, and how each
technical challenge is addressed_. It is meant to be a durable guide that an
implementing agent (or a human) can follow, and to make explicit the few problems
that are genuinely hard or not fully solvable so we make conscious trade-offs.

We are rebuilding the engine **from scratch**. Forget the current
`apps/extension/lib/{annotate,parse-price,...}.ts` implementation. We keep the
_foundation_ — WXT (MV3), the monorepo, the account-snapshot bridge, the shared
packages — and replace the DOM/parsing engine entirely.

---

## 1. Goal & thesis

Convert every price the user sees on the web into **life-time cost**: how much of
their working life that purchase costs at their wage. A `$60` game next to a
`(5h 0m)` badge is the product. The conversion must be _accurate_, _fast_, and it
must **never break the page it runs on**.

### In scope (v1)

- Detect prices in **any currency** anywhere on a page.
- Convert each price to work-time using the user's wage and a **bundled, hard-coded
  FX table** (no live exchange-rate network calls). FX behaviour is configurable in
  settings.
- Render an **always-visible inline badge** immediately after each price.
- Survive SPAs, infinite scroll, live-updating widgets, and fragmented price markup
  without freezing or corrupting the host page.
- Be driven by user settings, backed by the account database when signed in.

### Out of scope (v1) — explicitly deferred

- PPP "feels-like" framing and the iconic-items basket (separate spec; the engine
  must not foreclose it — see §11).
- **Live** exchange rates. Rates are bundled and user-overridable, not fetched.
- Tax/net-vs-gross deduction math inside the badge (wage resolution may already
  yield a net rate via the snapshot; the engine treats the resolved rate as opaque).
- OCR / prices baked into images or `<canvas>`.

### Non-negotiable constraints

- **TDD is mandatory.** The implementing agent MUST use the `test-driven-development`
  (red-green-refactor) skill and write a failing test before each unit of behaviour.
  Every module in §4 ships with tests covering the cases in §6. No production code
  for a behaviour exists before a test that exercises it. See §10.
- **Never mutate the page in a way the user or a framework can observe as
  corruption.** Concretely: never change a price's own text node, never touch form
  inputs, never re-process unchanged DOM.

---

## 2. Stack & reuse decisions

| Concern         | Decision                                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | **WXT**, MV3, React for the popup only. Content script is plain TS — no React in the page.                                                                                 |
| Targets         | Chrome (primary), Firefox, Safari — all via WXT, as today.                                                                                                                 |
| Shared packages | Reuse `@wageslav3/schemas` (snapshot + settings schemas), `@wageslav3/config`, `@wageslav3/ui` (popup only). The PPP package is **not** a v1 engine dependency.            |
| Account data    | Reuse the existing bridge: `wageslav-bridge.content.ts` (listens for `wageslav3:auth-changed`) + background fetch of `/api/extension/snapshot`, cached in `storage.local`. |
| Storage         | WXT `storage.defineItem` for settings, snapshot, and the FX-table overrides.                                                                                               |

The bridge and snapshot plumbing are **kept as-is** and treated as supporting
context (§9). The rewrite is the content-script engine: detection, parsing,
conversion, rendering, and scheduling.

---

## 3. Architecture overview

The content script is a pipeline of small, pure, independently-testable units
orchestrated by one stateful controller. Pure units take strings/plain data and
return plain data — no DOM, no globals — so they are trivially unit-tested. Only
the controller and the renderer touch the live DOM.

```
                         ┌─────────────────────────────────────────────┐
                         │              EngineController                 │
                         │  (the only stateful, DOM-aware orchestrator)  │
                         └─────────────────────────────────────────────┘
   settings/snapshot ──▶  │            ▲ MutationObserver events
   (storage, watched)     │            │
                          ▼            │
   ┌───────────┐   ┌────────────┐   ┌───────────────┐   ┌──────────────┐
   │ Scheduler │──▶│ DOM Scanner│──▶│ Price Detector │──▶│   Renderer   │
   │ (coalesce │   │ (TreeWalker│   │  (pure parse + │   │ (Shadow-DOM  │
   │  + idle)  │   │  + frag.   │   │   FX convert)  │   │  badge inject│
   └───────────┘   │  grouping) │   └───────────────┘   │  + cleanup)  │
                   └────────────┘            │           └──────────────┘
                                             ▼
                                  ┌────────────────────┐
                                  │  Pure libraries     │
                                  │  • currency-registry│
                                  │  • number-parser    │
                                  │  • currency-resolver│
                                  │  • fx-table         │
                                  │  • wage / time-format│
                                  └────────────────────┘
```

**Data flow, one tick:** Scheduler decides _when_ → Scanner finds candidate text
(and groups fragmented runs) and yields plain `{ text, anchor }` work items →
Detector parses prices from the text and converts them to work-time (pure) →
Renderer injects badges for the results and records what it annotated. The
controller wires these together and owns all lifecycle/teardown.

---

## 4. Module decomposition (each is a TDD unit)

Pure units (no DOM, fully unit-testable in isolation):

1. **`currency-registry`** — static data + lookups. `Currency { code, symbols[],
decimals, isoNumberCode, defaultSymbolPosition }`. Resolves symbol→candidate
   codes and code→metadata. Source of truth for how many decimal places a currency
   has (USD 2, JPY 0, BHD 3) and which symbols are ambiguous.
2. **`number-parser`** — `parseAmount(raw: string, opts): number | null`. Turns a
   numeric token (`"1.234,56"`, `"1,23,456"`, `"١٢٣"`, `"1 234,56"`) into a Number,
   given a decimal-count hint and an optional locale hint. Owns all
   separator-disambiguation logic (§6.1). Pure and exhaustively tested.
3. **`currency-resolver`** — `resolveCurrency(match, context): string | null`.
   Decides _which_ ISO code an ambiguous symbol means, using the resolution chain
   in §6.2. Context = `{ explicitCode?, userSymbolDefaults, pageLocale, tld,
globalDefault }`. Pure; context is passed in, never read from globals.
4. **`price-detector`** — `findPrices(text, ctx): PriceMatch[]` where
   `PriceMatch { start, end, amount, currencyCode, raw }`. Combines registry +
   number-parser + currency-resolver. Handles prefix/suffix symbols, ISO codes,
   ranges, "from", per-unit, sale pairs (§6.12). Pure.
5. **`fx-table`** — bundled rate map keyed by ISO code (units per 1 USD pivot, say),
   `convert(amount, from, to)`. Carries an `asOf` date stamp. Merges user overrides
   on top of bundled defaults. Pure given a rate map.
6. **`wage`** — `minutesToAfford(amount, hourlyRate)` and resolution of the active
   rate/currency from settings + snapshot (`resolveActiveWage`). Pure.
7. **`time-format`** — `formatBadge(minutes, displayFormat)` → `" (5h 0m)"` /
   `" (1.2 days)"`. Pure.

DOM-aware units (tested with jsdom + targeted integration tests):

8. **`dom-scanner`** — given a root node and a currency context, walks text nodes,
   skips disallowed contexts (§6.7) and invisible nodes (§6.8), groups fragmented
   runs (§6.5), and yields work items without mutating anything. Returns plain
   descriptors that point back at nodes.
9. **`renderer`** — creates the Shadow-DOM badge host, injects it as a sibling
   (never splits the price node — §5), records annotations in a `WeakSet`/`WeakMap`,
   and provides idempotent re-render and full cleanup. The _only_ writer to the page.
10. **`scheduler`** — coalesces mutation events, flushes on `requestIdleCallback`
    (with a timeout fallback), and owns the per-node high-frequency blacklist
    (§6.6). Testable with fake timers and a stubbed observer.
11. **`engine-controller`** — wires 8–10 together, subscribes to settings/snapshot
    changes, handles SPA navigation, and tears everything down on invalidation.

Keeping 1–7 pure is what makes the TDD mandate cheap: the genuinely tricky logic
(number formats, ambiguity, FX, fragmentation grouping decisions) lives in
functions that take data and return data.

---

## 5. Rendering & injection (Approach A, in detail)

The freeze the previous build hit comes from two things the new renderer must never
do: (a) re-scanning/re-touching the whole document on every mutation, and (b)
**splitting the price's own text node** to insert a badge. React/Vue/Svelte keep a
reference to that text node; splitting or rewriting it desyncs their virtual DOM and
they either throw or stop updating.

**Rules of the renderer:**

- The badge is a **separate host element** (`<ws3-cost>` custom-element-like span,
  or a `<span data-ws3="1">`) carrying a **Shadow root**. The shadow boundary means
  the page's CSS can't bleed in and frameworks see one opaque foreign node. The host
  carries `contenteditable="false"`, `aria-label`, and `data-ws3`.
- **Insert as a sibling, never split the price node.** For a contiguous price in a
  single text node, insert the badge as that node's `nextSibling`. For a price that
  ends mid-text, **append the badge after the nearest inline ancestor element**
  rather than calling `splitText`. We trade pixel-perfect placement for VDOM safety;
  this is a deliberate, documented choice.
- **Idempotency.** Before annotating, the renderer checks its `WeakSet` of
  already-annotated anchors and skips. It also never treats its own badge text as a
  price (the scanner rejects any node inside a `[data-ws3]` subtree — §6.11).
- **Cleanup** removes every `[data-ws3]` host and restores the page to its original
  shape. Cleanup runs on full resets only (settings/wage/currency/FX change, SPA
  navigation), never per mutation tick.
- Frameworks that aggressively reconcile a parent _may_ still remove a foreign
  sibling. Mitigation: re-injection is cheap and idempotent, and the high-frequency
  blacklist (§6.6) stops us from fighting a node that re-renders constantly. If a
  badge is removed, the next scheduled scan re-adds it once; if the node is
  high-frequency, we give up on it by design.

**Why not the overlay layer (Approach B):** it never mutates page DOM and is the
safest against freezes, but positioning badges over prices via `getBoundingClientRect`
is fragile and expensive on scroll/transform/virtualized/reflow-heavy pages and the
badges drift. We keep it on file as the fallback if a class of sites proves
impossible to annotate inline (§11).

---

## 6. Challenge catalog

Each challenge states the problem, the conditions it appears under, and the
solution. Items flagged **HARD** are not fully solvable; we state the residual risk
and the mitigation.

### 6.1 International number formats

**Problem.** The same digits mean different values across locales:
`1,234.56` (en) vs `1.234,56` (de) vs `1 234,56` (fr, with thin/no-break space) vs
Indian grouping `1,23,456.78`. Plus non-Latin digits: Arabic-Indic (`١٢٣`), Persian,
and CJK. CJK myriad words (`万`, `억`) and abbreviations (`1.2k`, `3M`) also appear.

**Solution (`number-parser`, pure, exhaustively tested):**

- Normalise digits first: map Arabic-Indic/Persian/fullwidth digit code points to
  ASCII `0-9` via a lookup before parsing.
- **Separator disambiguation rule (the core of the unit):**
  1. If both `.` and `,` appear, the **rightmost** of the two is the decimal
     separator; the other is grouping. (`1.234,56`→1234.56, `1,234.56`→1234.56.)
  2. If only one separator appears and it is followed by exactly the currency's
     decimal-count digits at end-of-token (default 2), treat it as decimal.
     (`12,99`→12.99 for EUR; `12.99`→12.99 for USD.)
  3. If only one separator appears and it groups in 3s (or Indian 3-then-2s) and is
     **not** a valid decimal under rule 2, treat it as grouping. (`1.234`→1234,
     `1,23,456`→123456.)
  4. Ambiguous leftovers (e.g. `1.234` for a 3-decimal currency, or `1,234` with no
     other signal) resolve using the currency's decimal count, then the page locale
     hint, then default to grouping. Document the chosen default.
- Whitespace grouping (`1 234`, NBSP, thin space, narrow NBSP) → strip as grouping.
- `k/m/b` and CJK myriad suffixes: support behind a flag, **off by default** (too
  ambiguous — "2k" is rarely a checkout price). Flagged as a low-priority extension.

**HARD aspect.** Single-separator tokens like `1,234` are genuinely ambiguous in
isolation (one-thousand-two-hundred vs one-point-two-three-four). The rule above
picks a deterministic answer per currency/locale; some inputs will still be wrong.
We accept this and make the rule explicit and tested rather than pretending it's
solved.

### 6.2 Currency symbol ambiguity — **HARD**

**Problem.** `$` is USD, CAD, AUD, NZD, MXN, SGD, HKD, ARS, CLP and more. `¥` is JPY
and CNY. `kr` is SEK/NOK/DKK/ISK. `£` vs `₤`. From the symbol alone you cannot know
the currency, and the conversion math depends on knowing it.

**Solution (`currency-resolver`, deterministic chain):**

1. **Explicit ISO code in or adjacent to the match wins** (`US$12`, `CA$12`,
   `12 USD`, `R$12`). Always trust it.
2. **User per-symbol default** (setting): "treat bare `$` as **_", "treat `kr` as
   _**". Defaulted from the user's wage currency / locale on first run.
3. **Page locale** — `document.documentElement.lang`, then `<meta>` content-language,
   then `Intl.DateTimeFormat().resolvedOptions()` as a weak hint.
4. **TLD / hostname** heuristic (`.ca`→CAD, `.com.au`→AUD) — weak, last resort.
5. **Global default** currency setting.

**Residual risk.** A US user browsing a `.com` site that quotes Canadian dollars
with a bare `$` will be converted as USD. There is no general fix without per-site
knowledge. Mitigations: (a) the per-symbol default setting lets power users correct
it; (b) we can ship a small **site→currency override** map later; (c) the badge
could optionally show the resolved currency code on hover so the user can spot a
mismatch. We **flag this as not fully solvable** and ship the deterministic chain.

### 6.3 Symbol position, spacing, and code-vs-symbol

**Problem.** `$12`, `12 €`, `12€`, `USD 12`, `12.00 USD`, `$ 12`, `Rs.12`,
`12,99 €`, `CHF 12.–`.

**Solution (`price-detector`).** Match three shapes against the registry's symbol
list (longest-first to avoid `kr` vs `k`): prefix-symbol, suffix-symbol, and ISO
code on either side. Allow optional whitespace (incl. NBSP) between symbol and
number. The registry stores each currency's symbols and default position; matching
accepts either position regardless, because real pages violate conventions.

### 6.4 Decimal-count variation (zero- and three-decimal)

**Problem.** JPY/KRW/VND have **no** minor unit (`¥1200` is 1200, not 12.00).
BHD/KWD/OMR have **three** (`1.234 BHD` is one-point-two-three-four). A 2-decimal
assumption corrupts these.

**Solution.** `currency-registry.decimals` drives both `number-parser` (rule 6.1.2
uses the currency's decimal count, not a hard-coded 2) and `time-format`. Resolve
the currency _before_ finalising the number when possible; when symbol resolution is
ambiguous, parse with the resolved currency's decimal count from §6.2.

### 6.5 Fragmented DOM ("the Amazon problem")

**Problem.** Retailers split prices for styling:
`<span>$</span><span>15</span><span class=frac>99</span>` renders as `$15.99` but no
single text node contains it.

**Solution (`dom-scanner`).** After the per-text-node pass, run a **grouping pass**:
for each element whose concatenated `textContent` is short (cap ~120 chars) and
contains a currency marker, concatenate its child text segments _with offset
bookkeeping_, run `price-detector` on the concatenation, and keep only matches that
**span more than one segment** (single-segment matches were already handled). Insert
the badge after the **last** segment's inline ancestor (per §5 — no node splitting).
Process deepest candidates first and dedupe via a `WeakSet` so a price isn't
annotated twice. This is the one place where careful offset→node mapping is required;
it gets dedicated tests with realistic fragmented fixtures.

### 6.6 VDOM/SPA freeze + high-frequency blacklisting

**Problem.** Live timers/tickers (a cart countdown, a stock price, _our own web
app's earnings timer_) mutate a node many times per second. Re-annotating on every
mutation freezes the page and fights the framework.

**Solution (`scheduler`).**

- MutationObserver records **only changed subtrees** into a pending set; we never
  re-walk the whole document.
- Flush on `requestIdleCallback` (timeout ~500ms fallback for browsers/conditions
  without idle time), processing the coalesced set once.
- **Per-node mutation-rate counter** in a `WeakMap`: if a node mutates more than N
  times within a rolling window (e.g. >2/sec), **permanently blacklist** it and its
  descendants from annotation. This is what stops timers from being chased.
- Debounce SPA bursts (route changes dump large subtrees at once).

This is the direct, three-layer fix for the freeze: no full re-scans, idle
scheduling, and self-removal of fast nodes.

### 6.7 Inputs, editable, and structural elements — never touch

**Problem.** Mutating `<input>`/`<textarea>` values, `contenteditable` regions, or
`<option>` text breaks data entry, form submission, and selects.

**Solution (`dom-scanner` reject list).** Skip text whose ancestor chain includes
`script, style, noscript, textarea, input, select, option`, anything
`isContentEditable`, and any `[data-ws3]` subtree. Inputs are never annotated; their
visible value is owned by the page.

### 6.8 Hidden / offscreen content & visibility gating

**Problem.** Converting text inside `display:none` menus, collapsed accordions, or
`aria-hidden` dialogs wastes CPU and can inject badges into things the user never
sees — sometimes breaking measured layouts.

**Solution.** Cheap gate first: skip if an ancestor has `hidden`, `display:none`, or
`visibility:hidden` via a single `offsetParent`/`getComputedStyle` check at the
candidate-element level (not per text node). Off-screen-but-visible content (below
the fold, virtualized) is **allowed** — the MutationObserver will pick up newly
revealed nodes. Do not over-filter; the goal is to skip truly hidden trees, not
lazy ones.

### 6.9 SPA navigation, infinite scroll, lazy content

**Problem.** React/Vue apps swap content without a full navigation; infinite scroll
and lazy images stream new prices in continuously.

**Solution.** The persistent MutationObserver feeds the scheduler, so new content is
annotated incrementally as it arrives. Listen to WXT's `wxt:locationchange` for SPA
route changes → run a full cleanup + rescan (route changes legitimately replace the
page's meaning). Infinite scroll needs no special case; it is just more mutations.

### 6.10 Cleanup & re-render on settings / wage / currency / FX change

**Problem.** When the user changes wage, currency defaults, display format, or the
FX table, every existing badge is now wrong.

**Solution.** `storage.watch` on settings, snapshot, and FX overrides → controller
runs full cleanup (remove all `[data-ws3]`) then a fresh scan with the new context.
Cleanup is idempotent and only triggered on these resets, never per tick.

### 6.11 Self-collision & idempotency

**Problem.** Our badge text (`(5h 0m)`) or any currency-looking text we inject must
never be parsed as a new price, and prices must never be double-annotated, including
across the per-node and fragmented passes.

**Solution.** Scanner hard-rejects any node within a `[data-ws3]` subtree. Renderer
records annotated anchors in a `WeakSet` and checks before inserting. Badge content
contains no currency markers by construction.

### 6.12 Price ranges, "from", sale pairs, per-unit

**Problem.** `$10–$20`, `from $5`, `$19.99 $9.99` (strikethrough sale), `$3.99/lb`,
`$1,200/mo`.

**Solution (`price-detector`).** Each currency-bearing amount is matched
independently, so ranges and sale pairs each get their own badge (a range shows two
badges — acceptable and arguably clearer than guessing). Per-unit suffixes (`/lb`,
`/mo`) are left in the page text untouched; we annotate the amount only. "from"/"up
to" are ignored qualifiers. v1 does **not** try to collapse a range into one badge;
documented as a possible later refinement.

### 6.13 Bundled FX table: storage, staleness, overrides

**Problem.** We convert any currency to the wage currency without live rates.

**Solution (`fx-table`).**

- Ship a static rate map (units per USD pivot) with an `asOf` date constant in the
  bundle. Conversions pivot through USD.
- Setting **"Convert foreign currencies"** (default **on**): when off, only the
  user's wage currency is annotated and foreign prices are skipped.
- Setting **user rate overrides**: a `storage.local` map merged over the bundled
  defaults, so a user can correct or update any rate without a new extension build.
- Badge for a converted-from-foreign price MAY carry a subtle marker / `aria-label`
  noting the source currency and that the rate is approximate (so a stale rate never
  looks authoritative). Staleness is **accepted by design** — this is a motivational
  tool, not a forex terminal (consistent with PRODUCT.md "out of scope: financial-
  grade accuracy").
- Refreshing the bundled table is a normal extension release; document the source
  and cadence in the table file's header.

### 6.14 Main-site exclusion

**Problem.** Running the engine on the WageSlav3 app itself is pointless and risks
fighting our own React timer. URL matching is brittle across preview/staging
domains.

**Solution.** Two belts: (a) the engine's content-script `matches` excludes nothing,
but the **first action** on init is `document.querySelector('meta[name="wageslav3-
extension"][content="disabled"]')` — if present, return immediately. Add this meta
tag to `apps/web` `index.html`/document head. (b) Keep the existing origin allowlist
on the _bridge_ script. The meta tag is domain-independent and survives preview
branches — Gemini's recommendation, adopted.

### 6.15 Wage resolution & account snapshot (supporting context)

Reused from current design, treated as a dependency not a rebuild: settings hold a
manual wage + currency; when signed in, the background fetches `/api/extension/
snapshot` (cached in `storage.local`), and `resolveActiveWage(settings, snapshot)`
yields `{ hourlyRate, currency, source }`. If unavailable or rate ≤ 0, the engine
does nothing. The bridge script signals auth changes via `wageslav3:auth-changed`.
The engine consumes the **resolved rate as opaque** — net vs gross is decided
upstream.

### 6.16 Performance budget on huge pages

**Problem.** A search-results or docs page can have tens of thousands of text nodes.

**Solution.** TreeWalker with a `NodeFilter` that rejects non-currency-bearing text
cheaply (substring check before regex). Process work in idle-time batches with a
node cap per tick and continue next idle slot. `WeakSet` dedupe prevents rework.
Visibility gate (§6.8) prunes hidden trees early. Target: no single tick blocks the
main thread > ~16ms; measure in tests/manual profiling.

### 6.17 Shadow-DOM styling, theme, accessibility

**Solution.** Badge styles live inside the Shadow root (constructable stylesheet or
inline `<style>`), immune to page CSS. Respect `prefers-color-scheme`; keep the
badge visually subordinate to the price. Provide `aria-label` with the full,
spelled-out time ("Life cost: 5 hours 0 minutes") while the visible text stays
compact. Badge is not focusable and adds no tab stops.

### 6.18 Cross-browser

**Solution.** WXT abstracts MV3 across Chrome/Firefox/Safari. Use `wxt/browser` APIs
only. `requestIdleCallback` is polyfilled (Safari lacks it) with a `setTimeout`
fallback in the scheduler. Shadow DOM and MutationObserver are universally
supported. Safari packaging follows the existing README flow.

---

## 7. Settings (supporting context)

Backed by `storage` locally and by the account DB when signed in (migrated on
sign-in per PRODUCT.md). Engine-relevant settings:

- **Master enable** toggle.
- **Manual wage + currency** (used when no job is selected).
- **Selected job** (signed-in; swaps in the job's gross/net rate + currency).
- **Display format**: `(34h 15m)` vs `(4.2 work days)`.
- **Minimum price threshold** — skip amounts below it to reduce clutter.
- **Convert foreign currencies** (on/off) + **per-symbol defaults** (§6.2) +
  **FX rate overrides** (§6.13).
- **Domain allow/block list** — never run on listed domains (banking, dashboards).

Each setting maps to a clean reset+rescan via §6.10. Settings shape is defined in
`@wageslav3/schemas` so web and extension agree.

## 8. Account snapshot bridge (supporting context)

Unchanged from current design — see §6.15. Documented here only so the implementing
agent knows it is a dependency, not part of the rewrite.

---

## 9. Testing strategy (TDD — mandatory)

**The implementing agent MUST follow `test-driven-development` (red-green-refactor)
for every unit below. Write the failing test first.** This spec is structured so the
hard logic is pure and therefore cheap to test.

Per-module coverage requirements:

- **`number-parser`** — a table-driven suite covering every format in §6.1:
  en/de/fr grouping, Indian grouping, NBSP/thin-space, Arabic-Indic & fullwidth
  digits, zero/two/three-decimal currencies, and the documented ambiguous fallbacks.
- **`currency-registry`** — symbol→codes and code→metadata, longest-match ordering,
  decimal counts.
- **`currency-resolver`** — every step of the resolution chain in §6.2, including
  the documented residual-ambiguity outcomes (assert the deterministic choice).
- **`fx-table`** — pivot conversion, override merging, asOf presence,
  convert-foreign-off behaviour.
- **`price-detector`** — prefix/suffix/code shapes, ranges, sale pairs, per-unit,
  "from", multiple prices in one string, no false positives on dates/phone numbers/
  version numbers.
- **`wage` / `time-format`** — minutes-to-afford math, format variants, edge rates.
- **`dom-scanner`** (jsdom) — disallowed-context rejection, visibility gate,
  fragmented-grouping fixtures (Amazon-style), self-collision rejection.
- **`renderer`** (jsdom) — sibling injection without node splitting, idempotency,
  cleanup restores original DOM, Shadow-root presence/`aria-label`.
- **`scheduler`** (fake timers) — coalescing, idle flush, high-frequency blacklist
  triggering and persistence.
- **Integration** — a few realistic page fixtures (static shop, fragmented price,
  SPA mutation burst, live-timer page that must be left alone) asserting end-to-end
  annotation and the absence of freezing behaviour (no re-annotation of blacklisted
  nodes).

Watch the pinned-toolchain hazard noted in project memory (a floated `latest`
vite-plus can break `bun run test`); pin before relying on the suite.

---

## 10. Phased implementation plan

Each phase is shippable and fully tested before the next. TDD throughout.

- **Phase 0 — Pure core.** `currency-registry`, `number-parser`,
  `currency-resolver`, `fx-table`, `wage`, `time-format`, `price-detector`. No DOM.
  This is where the hard parsing/ambiguity/FX logic is nailed down with tests.
- **Phase 1 — Static annotation.** `dom-scanner` (single-text-node path) + `renderer`
  (Shadow-DOM sibling injection) + a minimal controller. Annotate simple, static
  pages on load. Meta-tag self-exclusion (§6.14).
- **Phase 2 — Dynamic & scheduled.** `scheduler` (coalescing idle flush) +
  MutationObserver + high-frequency blacklist + SPA `locationchange` handling. This
  is the phase that proves the freeze is solved.
- **Phase 3 — Fragmented & international hardening.** Fragmented-grouping pass
  (§6.5), full international format/ambiguity coverage wired into the live scanner,
  visibility/perf gating, large-page batching.
- **Phase 4 — Settings & polish.** Popup UI, settings→reset wiring, FX overrides,
  per-symbol defaults, domain block/allow list, display-format options, theme/a11y.

## 11. Flagged hard / not-fully-solvable problems (summary)

1. **Currency symbol ambiguity (§6.2)** — unsolvable in general from the symbol
   alone. We ship a deterministic resolution chain + user overrides + (later) a
   site→currency map, and accept residual mis-resolution. The overlay/hover marker
   showing the resolved code is the cheapest user-facing safety valve.
2. **Single-separator number ambiguity (§6.1)** — `1,234`-style tokens are
   genuinely ambiguous; the rule picks a deterministic, currency/locale-aware answer
   that will sometimes be wrong. Made explicit and tested rather than hidden.
3. **Framework-reconciled sibling removal (§5)** — a few aggressively-reconciling
   parents may strip our badge; we re-inject once per scan and rely on the
   high-frequency blacklist to avoid an infinite fight. If a whole class of sites
   proves impossible inline, the overlay approach (B) is the documented fallback.
4. **Stale bundled FX rates (§6.13)** — accepted by design; mitigated by an `asOf`
   stamp, an "approximate" marker, and user-editable overrides. Not a correctness
   bug; a deliberate scope choice.

## 12. Forward-compatibility note (PPP)

PPP "feels-like" is out of scope for v1 but should not be foreclosed: keep the
resolved-currency code on each `PriceMatch`, keep the renderer capable of richer
badge content, and keep conversion as a discrete step. A later spec can add a PPP
display mode that consumes the same detector output.
