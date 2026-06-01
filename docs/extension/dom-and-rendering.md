# DOM scanning, rendering & scheduling

The previous build of the extension **froze pages**. Two things caused it:
re-scanning the whole document on every mutation, and splitting a price's own text
node to insert a badge (which desyncs React/Vue/Svelte virtual DOM). The current
design avoids both, by construction.

## `dom-scanner.ts` — find prices without touching anything

`scanForPrices(root, context) → { anchor, matches }[]`. Two passes, mutating
nothing:

1. **Per-text-node pass.** A `TreeWalker` over text nodes with a `NodeFilter` that
   rejects:
   - structural/editable contexts — `script`, `style`, `noscript`, `textarea`,
     `input`, `select`, `option`, anything `contenteditable`, and any `[data-ws3]`
     subtree (so we never read our own badge — **self-collision** guard);
   - hidden subtrees — `hidden` attribute, `display:none`, `visibility:hidden`
     (checked at the element level, not per text node);
   - a cheap reject: text with no digit. Off-screen-but-visible content (below the
     fold, virtualized) is **allowed** — the observer picks it up when revealed.

2. **Fragmented-grouping pass** (the "Amazon problem"). Retailers split prices for
   styling: `<span>$</span><span>15.99</span>` renders `$15.99` but no single text
   node contains it. For each short element (≤120 chars) containing a digit, the
   scanner concatenates its child text segments **with offset bookkeeping**, runs
   the detector on the concatenation, and keeps only matches that **span more than
   one segment** (single-segment ones were already handled). The badge anchors to
   the **last** segment. Deepest elements are processed first and a `WeakSet`
   dedupes, so a price is never annotated twice.

## `renderer.ts` — the only writer to the page

`createRenderer()` → `{ annotate, cleanup }`.

- **Sibling injection, never a split.** The badge is a `<span data-ws3="1">` host
  inserted as the price text node's `nextSibling`. We trade pixel-perfect placement
  for virtual-DOM safety — a deliberate, documented choice.
- **Shadow DOM.** The host carries an open shadow root with the badge text. The
  shadow boundary means page CSS can't bleed in and frameworks see one opaque
  foreign node. Styles live inside the shadow; the badge **inherits the page's font
  and color** (an earlier bug forced serif via `all: initial` — fixed by inheriting
  `font`/`color` on the host) and sits at `0.85em`, visually subordinate.
- **Accessibility.** The host has an `aria-label` with the spelled-out time
  ("Life cost: 5 hours 0 minutes"); the visible badge is `aria-hidden`,
  `contenteditable="false"`, not focusable, and adds no tab stops.
- **Idempotency.** Annotated anchors are tracked in a `WeakSet`; re-annotating an
  anchor is a no-op.
- **Cleanup** removes every `[data-ws3]` host and resets state so a removed badge
  can be re-injected on the next scan. Runs only on full resets, never per tick.

> A few aggressively-reconciling frameworks may still strip our foreign sibling.
> Mitigation: re-injection is cheap and idempotent, and the high-frequency blacklist
> (below) stops us fighting a node that re-renders constantly.

## `scheduler.ts` — the freeze defence

`createScheduler({ onFlush, … })` → `{ notify, isBlacklisted, dispose }`. Three
layers:

1. **Coalesce.** `notify(node)` records a changed subtree into a pending set; we
   never re-walk the whole document.
2. **Idle flush.** The pending set is flushed once on `requestIdleCallback` (with a
   `setTimeout` fallback, ~500 ms, for Safari and idle-starved pages), then cleared.
3. **High-frequency blacklist.** A per-node mutation-rate counter (`WeakMap` of
   timestamps): if a node mutates more than the rate limit within a rolling window
   (default >2/sec), it and its descendants are **permanently blacklisted** from
   annotation. This is what stops a cart countdown, a live stock ticker, or our own
   earnings timer from being chased forever.

## `engine-controller.ts` — orchestration & lifecycle

`createEngineController(deps)` → `{ isDisabled, annotate, rescan, start, stop }`.

- **Self-exclusion (§6.14).** On `start()`, if the page carries
  `<meta name="wageslav3-extension" content="disabled">`, the controller returns
  immediately. The WageSlav3 app sets this tag (see
  [`apps/web/src/routes/__root.tsx`](../../apps/web/src/routes/__root.tsx)), so the
  engine never fights our own React timer — and it's domain-independent, surviving
  preview/staging branches.
- **Initial scan + observe.** `start()` does a full scan, then attaches a
  `MutationObserver` (subtree, childList, characterData) that feeds every changed
  target to `scheduler.notify`. The scheduler's flush re-annotates only those
  subtrees.
- **SPA navigation.** Listens for WXT's `wxt:locationchange`; a route change is a
  full cleanup + rescan (the page's meaning changed). Infinite scroll needs no
  special case — it's just more mutations.
- **Reset semantics.** `rescan()` = cleanup all badges, then re-annotate. The
  content entrypoint calls a full stop/start on any settings or snapshot change, so
  wage/currency/format/FX edits take effect immediately and cleanly.
- **Teardown.** `stop()` disconnects the observer, disposes the scheduler, removes
  the locationchange listener, and cleans up all badges. The content script wires
  this to `ctx.onInvalidated`.

## `content.ts` — the entrypoint

[`apps/extension/entrypoints/content.ts`](../../apps/extension/entrypoints/content.ts)
reads settings + snapshot, builds the currency `context` (wage currency, per-symbol
defaults, page locale, TLD) and the badge builder (FX overrides, display format,
threshold, convert-foreign), checks the domain blocklist, and starts the controller.
It re-runs this whole `sync` on every settings/snapshot change (a clean reset) and
tears down on invalidation.
