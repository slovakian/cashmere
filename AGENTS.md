<!-- intent-skills:start -->

## Skill Loading

Before substantial work:

- Skill check: run `npx @tanstack/intent@latest list`, or use skills already listed in context.
- Skill guidance: if one local skill clearly matches the task, run `npx @tanstack/intent@latest load <package>#<skill>` and follow the returned `SKILL.md`.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

# WageSlav3 Agent Guide

WageSlav3 is a lightweight monorepo for a "time is money" product:

- A web app where users track earnings in real time during a shift.
- A browser extension that translates product prices into "life time cost" (how much work time is needed to afford something).
- PPP-based comparisons so users can see what their earnings are worth across different countries.

## Monorepo shape

- `apps/web`: Main WageSlav3 site and product experience.
- `apps/extension`: Browser extension experience.
- `packages/ui`: Shared UI components and styles.
- `packages/auth`: Shared authentication logic.
- `packages/db`: Shared database schema and access code.

## Product principles

- Keep the core loop simple: track earnings -> contextualize value -> motivate better money decisions.
- Favor practical, understandable features over feature bloat.
- Treat values shown to users (earnings, PPP conversions, time-cost estimates) as product-critical data.

## Working agreement for agents

- Prefer small, focused changes that preserve the current architecture.
- Keep copy and UX straightforward; this project should feel lightweight and useful.
- Validate changes before finishing (types/lint/tests relevant to touched code).
- Do not modify unrelated files in this dirty working tree.
- Never manually edit files in `packages/ui/src/components` unless the user explicitly instructs you to do so. These shadcn components should be managed through the shadcn CLI using the project config.

## Database migrations (Prisma + Cloudflare D1)

The database is Cloudflare D1 (SQLite). Prisma generates migration SQL files locally, and Alchemy applies them to D1 automatically on deploy. **There is no separate migration step in CI/CD.**

### When changing the Prisma schema

1. Edit the schema in `packages/db/prisma/schema/` (e.g., `schema.prisma`, `auth.prisma`).
2. Run `bun run db:migrate` from the repo root. Give the migration a descriptive name (e.g., `add-user-avatar`, `create-shifts-table`). This creates a new migration directory under `packages/db/prisma/migrations/` with a `migration.sql` file and applies it to the local SQLite dev database (`packages/db/dev.db`).
3. The Prisma client is regenerated automatically (via `postinstall` and the migrate command). If needed, run `bun run db:generate` manually.
4. Commit the new migration directory — Alchemy reads these files on deploy and applies any that haven't been recorded in D1's `d1_migrations` table yet.

### Key points

- **Always use `db:migrate`** (i.e., `prisma migrate dev`), not `db:push`. `db:push` updates a database directly without creating migration files, so Alchemy would have nothing to apply on deploy.
- **Local dev DB** is a SQLite file at `packages/db/dev.db`, configured in `packages/db/prisma.config.ts`. It is gitignored.
- **Alchemy applies migrations on deploy** — when `alchemy deploy` runs (locally or in GitHub Actions), it reads `.sql` files from `packages/db/prisma/migrations/` and applies pending ones to D1 via the Cloudflare API. Preview deploys (PRs) and production deploys both run through this same flow.
- **Do not edit migration files after committing them.** Create a new migration instead. Alchemy tracks applied migrations by name; editing a committed file will cause a hash mismatch.

## Common commands

- Install deps: `bun install`
- Run web app: `bun run dev` (same as `bun run dev:web`)
- Run extension dev: `bun run dev:extension` or `cd apps/extension && bun run dev`
- Run infra dev: `bun run dev:infra`
- Typecheck: `bun run check-types`
- Lint/format fix: `bun run check` (Oxfmt + Oxlint `--fix`). Use `bun run fmt:check` and `bun run lint` for check-only CI-style runs.
- Create migration: `bun run db:migrate`
- Generate Prisma client: `bun run db:generate`
