# Testing

The engine was built **test-first** (red → green → refactor) per the spec's
mandate. Every module ships with a `*.test.ts` next to it.

## Running

From `apps/extension`:

```bash
bun run test                 # whole extension suite (wraps `vp test run`, i.e. Vitest)
bun run test lib/engine/     # just the engine
bun run compile              # tsc --noEmit
```

> ⚠️ **Toolchain hazard.** The root catalog pins the vite-plus test toolchain to
> `latest`, so a `bun install` can float it to a broken release and kill
> `bun run test`. If the runner suddenly dies with a vite-plus/rolldown binding
> error after an install, restore the working `bun.lock` and re-validate with
> `bun install --frozen-lockfile`. A stale local vite cache can also cause a
> spurious "No projects matched the filter" — clearing `node_modules/.vite` fixes
> it.

## Coverage (Vitest)

| Module              | Env                 | What's asserted                                                                |
| ------------------- | ------------------- | ------------------------------------------------------------------------------ |
| `currency-registry` | node                | symbol→codes, code→metadata, decimals (0/2/3), longest-first order             |
| `number-parser`     | node                | separator disambiguation, non-Latin digits, whitespace grouping                |
| `currency-resolver` | node                | the full resolution chain incl. residual-ambiguity outcomes                    |
| `fx-table`          | node                | USD-pivot conversion, override merge, `asOf`, convert-foreign-off              |
| `time-format`       | node                | badge text (hoursMinutes / workDays) + aria label                              |
| `price-detector`    | node                | prefix/suffix/code shapes, ranges, sale pairs, per-unit, no false positives    |
| `badge`             | node                | FX → threshold → work-time → format glue                                       |
| `dom-scanner`       | jsdom               | reject contexts, visibility gate, fragmented grouping, self-collision          |
| `renderer`          | jsdom               | sibling injection without node split, idempotency, cleanup, shadow root + aria |
| `scheduler`         | jsdom + fake timers | coalescing, idle flush, high-frequency blacklist + persistence                 |
| `engine-controller` | jsdom               | meta self-exclusion, annotate, rescan, start/stop, mutation feed               |
| `settings`          | node + fakeBrowser  | normalisation/validation of every field                                        |

The jsdom tests satisfy the spec's "DOM-aware units tested with jsdom" requirement.

## Deferred — real-browser E2E (Playwright)

jsdom **cannot** prove the freeze fix: it has no layout, no real
`requestIdleCallback`, and a simplified MutationObserver. The end-to-end integration
fixtures — especially the **live-timer page that must be left alone** — need a real
Chromium loading the built extension.

The full implementation guide (WXT docs links, `launchPersistentContext` setup, and
the five fixtures to build) lives in
[`apps/extension/lib/engine/E2E-TESTING.md`](../../apps/extension/lib/engine/E2E-TESTING.md).
A future agent should load the **`wxt-browser-extensions`** skill before writing the
harness. Key links:

- Unit testing (what we use): <https://wxt.dev/guide/essentials/unit-testing.md>
- E2E testing (to add): <https://wxt.dev/guide/essentials/e2e-testing.md>

Fixtures to build: static shop, fragmented price, SPA mutation burst, **live-timer
blacklist/freeze regression**, and meta self-exclusion.
