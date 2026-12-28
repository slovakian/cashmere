# Zero-dependency TypeScript monorepo with GitHub Pages static hosting

Cashmere uses a minimal Bun monorepo where `packages/shared`, `apps/extension`, and `apps/web` all have zero runtime framework dependencies. Because browser extensions execute a fresh content-script realm in every matching tab and Cashmere's website consists of two static pages (landing page + extension privacy policy) with a small interactive script, plain TypeScript built directly with Bun keeps bundle sizes tiny, build times near-instant, and maintenance close to zero.

## Considered Options

- **Effect TS + Alchemy + Cloudflare Workers Static Assets:** Previously used for `apps/web` and `packages/infra`, but maintaining a separate IaC package, cloud state, and UI framework added unnecessary operational and dependency overhead for two static HTML pages.
- **Effect TS everywhere (including content script):** Uniform stack, but loads Effect's runtime into every open tab's content-script world for little benefit given the extension has no network or complex effect orchestration.

## Consequences

- `packages/shared` remains zero-dependency pure TypeScript so both `apps/extension` and `apps/web` can import it cleanly.
- `apps/web` renders static HTML directly in TypeScript (`bun run build:web`) and deploys to GitHub Pages via `.github/workflows/pages.yml` using relative asset paths (`./`, `../`) so it works on both project subpaths and custom domains.
- Dev-only verification tools like `tla` (`tla-ts`) are used to model-check extension state machines and race conditions at zero runtime cost.
