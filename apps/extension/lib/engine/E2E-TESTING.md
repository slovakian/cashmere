# Price engine — testing status & deferred E2E work

## What is covered now (Vitest)

The whole engine is built test-first (the spec mandates `test-driven-development`,
red-green-refactor). Every module under `lib/engine/` ships with a `*.test.ts`:

| Module              | Environment         | What the tests assert                                                 |
| ------------------- | ------------------- | --------------------------------------------------------------------- |
| `currency-registry` | node                | symbol→codes, code→metadata, decimals (0/2/3), longest-first order    |
| `number-parser`     | node                | §6.1 separator disambiguation, non-Latin digits, whitespace grouping  |
| `currency-resolver` | node                | §6.2 chain (explicit → user → locale → TLD → default)                 |
| `fx-table`          | node                | USD-pivot conversion, override merge, convert-foreign-off             |
| `time-format`       | node                | badge text (hoursMinutes / workDays) + aria label                     |
| `price-detector`    | node                | prefix/suffix/code, ranges, sale pairs, per-unit, no false positives  |
| `badge`             | node                | FX→threshold→work-time→format glue                                    |
| `dom-scanner`       | jsdom               | reject contexts, visibility gate, fragmented grouping, self-collision |
| `renderer`          | jsdom               | shadow-DOM sibling injection (no node split), idempotency, cleanup    |
| `scheduler`         | jsdom + fake timers | coalescing, idle flush, high-frequency blacklist                      |
| `engine-controller` | jsdom               | meta self-exclusion, annotate, rescan, start/stop, mutation feed      |

Run: `bun run test` (from `apps/extension`) — wraps `vp test run` (Vitest).

These cover the spec's **per-module** coverage requirements (§9). The jsdom tests
satisfy the "DOM-aware units tested with jsdom" requirement.

## What is deferred — real-browser E2E (Playwright)

The spec's §9 "Integration" bullet calls for a few **realistic page fixtures**
asserting end-to-end annotation and, crucially, the _absence of freezing_ on a
live-timer page. jsdom cannot prove the freeze fix: it has no layout, no real
`requestIdleCallback`, and a synchronous-ish MutationObserver. Those need a real
Chromium via Playwright, loading the built extension.

### How to implement (for a future agent)

WXT documents both layers — read these first, and load the **`wxt-browser-extensions`**
skill (performance + content-script patterns) before writing the harness:

- Unit testing (what we already use): <https://wxt.dev/guide/essentials/unit-testing.md>
- **E2E testing (to add): <https://wxt.dev/guide/essentials/e2e-testing.md>**

The E2E doc's recommended approach:

1. `wxt build` (or `wxt build -b chrome`) to produce `.output/chrome-mv3`.
2. Launch Chromium with the unpacked extension via Playwright's
   `launchPersistentContext` (`--disable-extensions-except` + `--load-extension`).
3. Drive fixture pages and assert on the injected `[data-ws3]` badges in the page.

### Fixtures worth building (from §9)

1. **Static shop** — several prices in plain text nodes → each gets one badge.
2. **Fragmented price** (Amazon-style `$`/`15`/`99` spans) → a single badge on the
   last segment (§6.5).
3. **SPA mutation burst** — swap a route's subtree → new prices annotated, old
   cleaned up (§6.9/§6.10).
4. **Live-timer page** — a node mutating >2×/sec (e.g. a countdown, or our own
   earnings clock) → assert it is **blacklisted**: badge is _not_ re-injected on
   every tick and the page does not freeze (§6.6). This is the key regression test
   for the freeze the previous build hit.
5. **Self-exclusion** — a page carrying
   `<meta name="wageslav3-extension" content="disabled">` (as `apps/web` now does)
   → zero badges (§6.14).

### Suggested location

`apps/extension/e2e/` with its own Playwright config, kept out of the Vitest
`include` glob (`**/*.{test,spec}.{ts,tsx}`) so the two runners don't collide —
e.g. name them `*.e2e.ts` and add a separate `playwright.config.ts`.
