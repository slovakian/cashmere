<!-- intent-skills:start -->

## Skill Loading

Before substantial work:

- Skill check: run `bunx @tanstack/intent@latest list`, or use skills already listed in context.
- Skill guidance: if one local skill clearly matches the task, run `bunx @tanstack/intent@latest load <package>#<skill>` and follow the returned `SKILL.md`.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.

<!-- intent-skills:end -->

# Seneca Agent Guide

**IMPORTANT: The product name is spelled "Seneca". Tagline: "Measure prices in hours of your life." Domain/code may still say wagesav3; do not rename packages, storage keys, or the Chrome extension ID. Use Seneca in new user-facing copy.**

Seneca (repo/packages may still say wagesav3) is a lightweight monorepo for a "time is money" product:

- A web app where users manage jobs / wage assumptions and get guided AI help estimating life-cost wages.
- A browser extension that translates product prices into "life time cost" (how much work time is needed to afford something).
- The on-site shift timer was removed (WAG-6). Keep the extension life-cost path.

## Monorepo shape

- `apps/web`: Main Seneca site and product experience.
- `apps/extension`: Browser extension experience.
- `packages/ui`: Shared UI components and styles.
- `packages/auth`: Shared authentication logic.
- `packages/db`: Shared database schema and access code. See `packages/db/AGENTS.md` for the model layout (auth models, `Job`, and legacy `WorkSession` / `WorkSessionBreak` tables retained without app UI) and money/snapshot conventions.
- `packages/schemas`: Zod 4 validation schemas mirroring the Prisma models. See `packages/schemas/src/db/AGENTS.md` for the full/Input/Result schema convention.

## Product principles

- Keep the core loop simple: estimate wage -> see prices as work time (extension) -> motivate better money decisions.
- Favor practical, understandable features over feature bloat.
- Treat values shown to users (earnings, time-cost estimates) as product-critical data.

## Page layout (apps/web `_main` routes)

Routes under `_main` are a single column with **no chrome sidebars and no top nav bar**. Site links live in page content (home prose + `SiteLinks` on Chat/Jobs). Chat is `/chat`. Pages compose with the `Page` compound component at `apps/web/src/components/page.tsx`.

```tsx
import { Page } from "~/components/page";

export function MyRoute() {
	return (
		<Page>
			<Page.Header>{/* optional page title / controls */}</Page.Header>
			<Page.Content className="...">{/* main body */}</Page.Content>
		</Page>
	);
}
```

- Home should feel like a short mid-page text document: only **Seneca** bolded in the title line; explainer + static price→hours example; link-style CTAs (`senecaLinkClass` — dashed underline, solid on hover), no traditional buttons; Chrome Web Store link is direct (Firefox/Safari not supported yet).
- Site background is the warm create-page `--surface` token applied as `--background` on `html`/`body` (not a contrasting `section-soft` box on home).
- `Page.Header` is optional on inner routes.
- Theme is light-only (no dark mode / theme switcher).

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/) on the subject line:

```
type(optional-scope): short imperative summary
```

- **Types:** `feat` (user-facing change), `fix` (bug), `chore` (tooling/deps/config), `docs`, `test`, `refactor` (no behavior change).
- **Scope** (optional): area or package when it helps scan history — e.g. `web`, `extension`, `ai`, `db`, `ui`.
- **Subject:** imperative, lowercase, no trailing period; one line, ~72 chars or less. Say what changed, not how you changed it.

Examples: `feat(web): show annual salary on job list`, `fix(ai): skip usage cap in local dev`, `chore: pin Bun to 1.3.5`.

Body/footer are optional; use them only when the subject line is not enough (breaking changes, issue refs).

## Working agreement for agents

- Prefer small, focused changes that preserve the current architecture.
- Keep copy and UX straightforward; this project should feel lightweight and useful.
- Validate changes before finishing (types/lint/tests relevant to touched code).
- Do not modify unrelated files in this dirty working tree.
- Never manually edit files in `packages/ui/src/components` unless the user explicitly instructs you to do so. These shadcn components should be managed through the shadcn CLI using the project config.
- Use **HugeIcons** (`@hugeicons/core-free-icons` + `@hugeicons/react`) exclusively for icons in app code. Never import from `lucide-react` in `apps/web` or `apps/extension`. The `packages/ui` package retains `lucide-react` as a shadcn dependency only.

## Database migrations (Prisma + Cloudflare D1)

The database is Cloudflare D1 (SQLite). Prisma generates migration SQL files locally, and Alchemy applies them to D1 automatically on deploy. **There is no separate migration step in CI/CD.**

### When changing the Prisma schema

1. Edit the schema in `packages/db/prisma/schema/` (e.g., `schema.prisma`, `auth.prisma`).
2. Run `bun run db:migrate -- --name <descriptive-name>` from the repo root (e.g., `--name add-user-avatar`, `--name create-shifts-table`). The `--name` flag is required for agents — without it, `prisma migrate dev` prompts interactively and will hang. This creates a new migration directory under `packages/db/prisma/migrations/` with a `migration.sql` file and applies it to a local Prisma-managed SQLite dev DB (`packages/db/dev.db`) used only for authoring.
3. The Prisma client is regenerated automatically (via `postinstall` and the migrate command). If needed, run `bun run db:generate` manually.
4. Commit the new migration directory. That's the agent's job — done.

### How migrations get applied

- **Local runtime (`bun run dev`)**: runs `alchemy dev` from `packages/infra`, which executes the v2 `Alchemy.Stack` in `alchemy.run.ts`. Alchemy injects its Cloudflare Vite plugin at runtime (do not add `alchemy()` or `@cloudflare/vite-plugin` to `apps/web/vite.config.ts`). Local D1 is emulated; `Cloudflare.D1.Database` `migrations` apply on reconcile. Restart `bun run dev` after authoring a migration.
  - State: `Cloudflare.state()` (Durable Object + Secrets Store). Local emulation still uses `.alchemy/` on disk. If local D1 looks stale, delete `.alchemy/` under the infra/dev persist path and restart. Do **not** `alchemy destroy` the v1 app after adopting into v2 — that would delete the same physical D1/Worker.
- **Production / preview**: `alchemy deploy --yes --adopt` (via `bun run deploy`, or GitHub Actions) applies pending migrations to real D1. First v2 deploys **must** use `--adopt` so existing `wageslav3-{id}-{stage}` resources are taken over. **No separate prod migration command — committing the migration is sufficient.**
- Alchemy v2 only reads `{YYYYMMDDHHMMSS}_{name}/migration.sql` folders, so Prisma's `0001_init` is copied to `20260508173244_init` (original prod apply time) under `packages/infra/.alchemy/prisma-migrations-v2` at deploy. Existing D1s that still record `0001_init/migration.sql` in `d1_migrations` get that row renamed to match — table data is not rewritten. On first contact Alchemy copies applied history into `__alchemy_migrations` and leaves the old `d1_migrations` table frozen.

### Key points

- **Always use `db:migrate`** (i.e., `prisma migrate dev`), not `db:push`. `db:push` updates a database directly without creating migration files, so Alchemy would have nothing to apply.
- **`packages/db/dev.db`** is the Prisma-managed authoring DB used by `prisma migrate dev`. It is _not_ the DB the app talks to at runtime — that's the Alchemy-emulated D1 in local `alchemy dev`. Don't conflate them.
- **Do not edit migration files after committing them.** Create a new migration instead. Alchemy tracks applied migrations by name; editing a committed file will cause a hash mismatch in production.

## Bun version

Pin is **Bun 1.3.5** via `.bun-version` and `packageManager` in `package.json` (no mise). Install with `curl -fsSL https://bun.sh/install | bash -s -- bun-v1.3.5` if `bun --version` does not match. CI uses `oven-sh/setup-bun` with `bun-version-file: .bun-version`.

Do not bump to **1.3.14+** without re-testing `bun run dev` on macOS: Bun previously segfaulted when Alchemy ran `alchemy.run.ts` (with or without `--watch`). Alchemy is on **2.0.0-beta.85** (Effect ^4.1). Re-test that combo before raising the pin.

Providers live in `@alchemy.run/cloudflare` / `@alchemy.run/github` (not `alchemy/Cloudflare`). First deploy with beta.85 upgrades the Cloudflare state store to v8 — upgrade every machine and CI together; do not run older Alchemy against that store afterward.

## Common commands

- Install deps: `vp install` (or `bun install`, which runs `vp config` via `prepare`)
- Run web app (Alchemy + D1 + Vite): `bun run dev` (same as `bun run dev:infra`)
- Run web Vite only (`bun run dev:web`): HMR without Alchemy bindings. Prefer `bun run dev` (`alchemy dev`) for D1/auth/env.
- Run extension dev: `bun run dev:extension` or `cd apps/extension && bun run dev`
- Typecheck: `bun run check-types`
- Lint/format/type hygiene: `vp check` (use `vp check --fix` to apply safe fixes). Scripts `bun run fmt`, `bun run lint`, and `bun run check` delegate to `vp fmt`, `vp lint`, and `vp check` respectively.
- Full monorepo build (web + extension, etc.): `bun run build` / `vp run build` (Turbo). To build only the web app from the repo root with correct cwd, use `vp run web#build` (no separate package script required).
- Create migration: `bun run db:migrate`
- Generate Prisma client: `bun run db:generate`
