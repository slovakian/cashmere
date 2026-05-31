# WageSlav3

Monorepo for the WageSlav3 product: shift earnings in the web app, a browser extension that turns prices into time-at-work context, and shared packages for UI, auth, and data.

## Stack (high level)

- **Runtime & tooling**: [Bun](https://bun.sh/), [Turborepo](https://turbo.build/repo), Oxlint/Oxfmt and dev/build CLI via **vite-plus** (`vp`)
- **Web app** (`apps/web`): React 19, [TanStack Start](https://tanstack.com/start) + Router, Vite-class dev/build via vite-plus
- **Extension** (`apps/extension`): [WXT](https://wxt.dev/)
- **API / hosting**: Cloudflare Workers, D1 (SQLite), [Alchemy](https://alchemy.run/) for infra as code
- **Data**: Prisma (`packages/db`), Zod schemas (`packages/schemas`)
- **Auth**: [Better Auth](https://better-auth.com/) (`packages/auth`)

## Prerequisites

- **[mise](https://mise.jdx.dev/)** for Bun version management (this repo needs **1.3.5**; other tools on your machine may need **≥ 1.3.14**).
- **`apps/web` env**: Copy `apps/web/.env.example` → `apps/web/.env` and fill in values for local OAuth, auth secret, DB URL as needed for your setup.

### Bun via mise (one-time)

```bash
curl https://mise.run | sh
# Add to ~/.zshrc if the installer did not: eval "$(mise activate zsh)"

mise install bun@1.3.14 bun@1.3.5
mise use -g bun@1.3.14          # oh-my-pi and other CLIs outside this repo
cd /path/to/wageslav3
mise trust                      # trust this repo's mise.toml (first visit)
mise install                    # installs bun 1.3.5 from mise.toml
```

Inside this repo, `bun --version` should be **1.3.5**. Outside, **1.3.14**. Do not use `bun upgrade` for version changes—use `mise install` / edit `mise.toml` instead.

The pin matches `packageManager` in `package.json` and `.bun-version`. **1.3.14+** currently segfaults `bun run dev` here (Alchemy `bun --watch` on macOS).
- **Deploy / preview (optional)**: For `bun run deploy` / `bun run destroy` from your machine you also need `packages/infra/.env` (see `packages/infra/.env.example`). CI uses repository secrets instead.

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
|--------|----------------|
| **Push to `main`** | Deploy production (`STAGE`: `prod`). |
| **PR opened / updated** | Deploy a **preview** stage (`STAGE`: `pr-<number>`). |
| **PR closed** | Destroy that preview (`cleanup` job; never targets prod). |

The workflow installs dependencies with Bun and runs `bun run deploy` (root script → infra package). Required **repository secrets** (Cloudflare, Alchemy state, auth/OAuth/API keys used at build/deploy time) must be configured on the repo; forks and outside contributors typically **won’t** have access to those—local development and MR review still work without them.

Maintainers run the same deploy/destroy scripts locally when needed (`bun run deploy`, `bun run destroy` from the repo root).

## Lint & format

- `bun run check` — format + lint with fixes (preferred before pushing)
- `bun run fmt` / `bun run fmt:check` — Oxfmt
- `bun run lint` / `bun run lint:fix` — Oxlint  
- Typecheck: `bun run check-types`

## Project layout

```
wageslav3/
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

Shared components and tokens live under `packages/ui`. Add primitives with the **shadcn CLI** targeting that package (see `packages/ui/components.json`), then import from `@wageslav3/ui` in apps. Prefer changing global tokens in `packages/ui/src/styles/globals.css` over one-off duplication in apps.

Example (from repo root; adjust components to taste):

```bash
npx shadcn@latest add accordion dialog -c packages/ui
```

```tsx
import { Button } from "@wageslav3/ui/components/button";
```

## Browser extension (Safari)

Chrome/Firefox: Bun + repo install is enough. **Safari** also needs macOS with **Xcode** or Command Line Tools for Apple’s converter. See `apps/extension/README.md`.

## Contributing

Open issues or PRs against this repo. For anything that touches the DB, include a **Prisma migration** and run `check-types` plus `check` on touched surfaces. Full migration and D1 nuance lives in **`AGENTS.md`**—read that once before substantive backend work.
