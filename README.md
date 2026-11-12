# WageSav3

Monorepo for the WageSav3 product: shift earnings in the web app, a browser extension that turns prices into time-at-work context, and shared packages for UI, auth, and data.

## Stack (high level)

- **Runtime & tooling**: [Bun](https://bun.sh/), [Turborepo](https://turbo.build/repo), Oxlint/Oxfmt and dev/build CLI via **vite-plus** (`vp`)
- **Web app** (`apps/web`): React 19, [TanStack Start](https://tanstack.com/start) + Router, Vite-class dev/build via vite-plus
- **Extension** (`apps/extension`): [WXT](https://wxt.dev/)
- **API / hosting**: Cloudflare Workers, D1 (SQLite), [Alchemy](https://alchemy.run/) for infra as code
- **Data**: Prisma (`packages/db`), Zod schemas (`packages/schemas`)
- **Auth**: [Better Auth](https://better-auth.com/) (`packages/auth`)

## Prerequisites

- **[Bun](https://bun.sh/) 1.3.5** (see `.bun-version` and `packageManager` in `package.json`). Install or switch with:

  ```bash
  curl -fsSL https://bun.sh/install | bash -s -- bun-v1.3.5
  ```

  Newer stable Bun (1.3.14+) currently segfaults when running local Alchemy (`bun run dev`) on macOS; retry only after verifying `packages/infra` + `alchemy dev` on your machine.

- **`apps/web` env**: Copy `apps/web/.env.example` → `apps/web/.env` and fill in values for local OAuth, auth secret, DB URL as needed for your setup.
- **Deploy / preview (optional)**: Cloudflare auth is `alchemy profile edit --add Cloudflare` on a laptop. CI uses `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` (see `packages/infra/.env.example`). App secrets (`BETTER_AUTH_SECRET`, Google OAuth, `OPENROUTER_API_KEY`) still come from GitHub Actions secrets / `apps/web/.env`.

## Getting started

```bash
bun install
bun run dev
```

Then open the URL printed by the dev server (the web app listens on port **3000** by default).

`bun install` runs `prepare` (Vite-plus / monorepo config). You can use `vp install` from the repo root if you prefer that entrypoint.

## Local development notes

- **Turbo** delegates to workspaces; common commands live in root `package.json` (`dev`, `dev:web`, `dev:extension`, `dev:infra`, `build`, `check-types`, etc.).
- **Database**: Production and previews use **Cloudflare D1** (SQLite). Local dev wires a Miniflare-backed D1 and applies Prisma migrations from `packages/db/prisma/migrations` when the Alchemy-backed dev stack runs—restart dev after adding a migration if schema changes don’t show up (see `AGENTS.md` in the repo for the full migration story).
- **Schema changes**: Use migrations, not ad-hoc push, when you intend to merge: `bun run db:migrate -- --name <short-description>`. **`db:push`** exists but is easy to misuse for this workflow; prefer migrate + committed SQL for anything that ships.

## Deployment & CI

GitHub Actions (`.github/workflows/deploy.yml`) drive environments:

| Trigger | What happens |
| --- | --- |
| **Push to `main`** | Deploy production (`STAGE`: `prod`). |
| **PR opened / updated** | Deploy a **preview** stage (`STAGE`: `pr-<number>`). |
| **PR closed** | Destroy that preview (`cleanup` job; never targets prod). |

The workflow installs dependencies with Bun and runs `bun run deploy` (root script → infra package). Required **repository secrets** (Cloudflare token/account, auth/OAuth/API keys) must be configured on the repo; forks typically **won’t** have access—local development still works without them. Alchemy v2 no longer needs `ALCHEMY_PASSWORD` or `CLOUDFLARE_EMAIL`. Optional `ALCHEMY_STATE_STORE_TOKEN` (v2 HTTP state-store bearer) keeps preview destroy/state shared; without it, GitHub Actions deploys with local state plus `--adopt` so the v1 Cloudflare token is not asked to bootstrap Secrets Store. To use `Cloudflare.state()` in CI, grant the token **Account Secrets Store Write**.

Maintainers run the same deploy/destroy scripts locally when needed (`bun run deploy`, `bun run destroy` from the repo root).

## Lint & format

Lint/format live in the root `vite.config.ts` via **Vite+** (`vp`): Oxlint + Oxfmt, with **Ultracite** presets (React/TanStack/Vitest) and the opt-in **anti-slop** JS plugin. No separate `oxlint.config.*` / `oxfmt.config.*`.

- `bun run check` — format + lint (preferred before pushing; `vp check --fix` to autofix)
- `bun run fmt` / `bun run fmt:check` — Oxfmt
- `bun run lint` / `bun run lint:fix` — Oxlint
- Typecheck: `bun run check-types`
- Pre-commit (`.vite-hooks/pre-commit`): staged token budget (`tokens = bytes/4`, max 5000) then `vp staged`

## Project layout

```
wagesav3/
├── apps/
│   ├── web/          # TanStack Start site
│   └── extension/    # WXT extension
├── packages/
│   ├── infra/       # Alchemy / Cloudflare deploy
│   ├── ui/           # Shared shadcn-based UI (prefer shadcn CLI for new primitives)
│   ├── auth/
│   ├── db/
│   └── schemas/
```

Detailed conventions for AI/human contributors: **`AGENTS.md`** (repo root); package-specific **`AGENTS.md`** files where present.

## UI (shared package)

Shared components and tokens live under `packages/ui`. Add primitives with the **shadcn CLI** targeting that package (see `packages/ui/components.json`), then import from `@wagesav3/ui` in apps. Prefer changing global tokens in `packages/ui/src/styles/globals.css` over one-off duplication in apps.

Example (from repo root; adjust components to taste):

```bash
npx shadcn@latest add accordion dialog -c packages/ui
```

```tsx
import { Button } from "@wagesav3/ui/components/button";
```

## Browser extension (Safari)

Chrome/Firefox: Bun + repo install is enough. **Safari** also needs macOS with **Xcode** or Command Line Tools for Apple’s converter. See `apps/extension/README.md`.

## Contributing

Open issues or PRs against this repo. For anything that touches the DB, include a **Prisma migration** and run `check-types` plus `check` on touched surfaces. Full migration and D1 nuance lives in **`AGENTS.md`**—read that once before substantive backend work.
