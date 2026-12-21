# Zero-dependency extension inside an Effect and Alchemy Bun monorepo

Cashmere uses a Bun monorepo with Effect TS and Alchemy for the website (`apps/web`) and Cloudflare infrastructure (`packages/infra`), while keeping the browser extension (`apps/extension`) and shared core logic (`packages/shared`) pure, zero-dependency TypeScript. Because browser extensions execute a fresh content-script realm in every matching tab and Cashmere's extension is 100% offline with minimal background logic, avoiding runtime dependencies in the extension guarantees sub-millisecond startup and a few-kilobyte footprint without sacrificing Effect TS where it fits best.

## Considered Options

- **Effect TS everywhere (including content script):** Uniform stack, but loads Effect's runtime into every open tab's content-script world for little benefit given the extension has no network or complex effect orchestration.
- **Effect TS in extension popup/background only:** Protects webpage startup, but adds bundle and build complexity for a tiny offline settings UI and command listener.

## Consequences

- `packages/shared` must remain zero-dependency pure TypeScript so both `apps/extension` and `apps/web` can import it cleanly.
- Dev-only verification tools like `tla` (`tla-ts`) are used heavily to model-check extension state machines and race conditions at zero runtime cost.
