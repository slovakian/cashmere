# WageSlav3 browser extension

The extension converts every price you see on the web into **life-time cost** — how
much of your working life a purchase costs at your wage. A `$60` game gets a small
` (3h 0m)` badge next to it. Conversion must be accurate, fast, and it must **never
break the page it runs on**.

This folder documents how the extension works. The code lives in
[`apps/extension`](../../apps/extension); the design spec it was built from is
[`docs/superpowers/specs/2026-05-31-extension-price-engine-design.md`](../superpowers/specs/2026-05-31-extension-price-engine-design.md).

## Read in this order

1. **[architecture.md](./architecture.md)** — the content-script pipeline, data
   flow, and how the modules fit together.
2. **[price-engine.md](./price-engine.md)** — detection: currencies, international
   number formats, symbol ambiguity, and how a price is found and parsed.
3. **[dom-and-rendering.md](./dom-and-rendering.md)** — how the engine touches the
   page safely: scanning, the Shadow-DOM badge, the scheduler/freeze defence, and
   the controller lifecycle.
4. **[conversion-and-wage.md](./conversion-and-wage.md)** — FX conversion, wage
   resolution from settings/account, and badge formatting.
5. **[settings.md](./settings.md)** — every setting, its default, and what changing
   it does.
6. **[testing.md](./testing.md)** — the test strategy and the deferred Playwright
   E2E work.
7. **[known-limitations.md](./known-limitations.md)** — the problems that are not
   fully solvable and the deliberate trade-offs we made.

## One-paragraph summary

A plain-TypeScript content script runs on every page. It reads the user's wage
(manual, or a job's rate when signed in), walks the DOM for currency-bearing text,
parses each amount in a locale-aware way, resolves which currency an ambiguous
symbol means, converts it to the wage currency via a **bundled** FX table, computes
work-time, and injects an always-visible inline badge inside a Shadow root. A
MutationObserver + idle scheduler keeps badges current on SPAs and infinite scroll
without re-scanning the whole document, and permanently ignores nodes that mutate
many times per second (timers) so the page never freezes. React is used **only** in
the popup, never in the page.

## Foundation (unchanged, supporting context)

- **WXT (MV3)** across Chrome (primary), Firefox, and Safari.
- The **account bridge**: `wageslav-bridge.content.ts` listens for
  `wageslav3:auth-changed` on the app origin; the background fetches
  `/api/extension/snapshot` and caches it in `storage.local`.
- Shared packages `@wageslav3/schemas` (snapshot schema), `@wageslav3/config`,
  `@wageslav3/ui` (popup only).

See [`apps/extension/README.md`](../../apps/extension/README.md) for dev/build/release
commands.
