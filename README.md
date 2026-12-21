# Cashmere

> Free, open-source (MIT), 100% offline browser extension and single-page site that translates online **Purchase Prices** into **Time Cost** (for example, `$29.99 (1h 32m)`), calculated from your after-tax **Effective Wage**.

## Monorepo Structure

- [`packages/shared`](./packages/shared) — Zero-dependency pure TypeScript core: **Time Cost** calculation & formatting, offline 40-currency USD-pivot table, **Purchase Price** parser, settings schema/normalization, and canonical **Wage Prompt**.
- [`apps/extension`](./apps/extension) — Zero-dependency Chrome (MV3) & Firefox (MV2) browser extension built with [Extension.js](https://extension.js.org), formally verified with [TLA-ts](https://tla-ts.com).
- [`apps/web`](./apps/web) — Single-page static site built with `effect/ui` SSG + progressive enhancement reusing `@cashmere/shared`.
- [`packages/infra`](./packages/infra) — [Alchemy](https://alchemy.run) infrastructure deploying `apps/web` to Cloudflare Workers Static Assets.

## Key Engineering Properties

- **Zero layout shift (CLS = 0):** Content script runs at `document_start`, annotating non-cramped prices inline pre-paint via CSS `::after` (zero extra DOM nodes, zero framework text-node mutations) and automatically falling back to an out-of-flow Shadow DOM floating pill for cramped containers or post-paint SPA updates.
- **Only things people buy:** Stays completely asleep until an **Effective Wage** is configured, stays asleep on banks/brokerages/email/docs/code/news, activates conservatively on commerce & pricing contexts, and offers 1-click **Site Overrides**.
- **100% offline & zero tracking:** Bundled offline USD-pivot currency table (`A -> USD -> B`), zero network requests, minimal permissions (`storage`, `activeTab`), `storage.sync` with `storage.local` fallback.
- **Formally verified state machines:** TLA+ proofs in [`apps/extension/spec/`](./apps/extension/spec) verify multi-tab settings convergence, first-install asleep guarantees, zero double-annotation, and zero-CLS placement invariants.

## Commands

```bash
bun install

# Run all unit & headless browser tests
bun test

# Run TLA+ formal model checks
bun run tla

# Typecheck all workspaces
bun run typecheck

# Build Chrome & Firefox extensions + static website
bun run build
bun run build:chrome
bun run build:firefox
bun run build:web

# Run extension dev server / Extension.js doctor
bun run dev:extension
bun run doctor

# Local Cloudflare Workers Static Assets dev / deploy (via Alchemy)
bun run --cwd packages/infra dev
bun run --cwd packages/infra deploy
```

## Documentation

- [`GLOSSARY.md`](./GLOSSARY.md) — Canonical domain vocabulary
- [`docs/adr/`](./docs/adr) — Architecture Decision Records
- [`AGENTS.md`](./AGENTS.md) — Extension.js headless verification workflow & rules
