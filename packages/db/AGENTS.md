# `@wagesav3/db`

Prisma schema, generated client, and DB access layer. Runtime DB is Cloudflare D1 (SQLite). The Prisma client targets the `workerd` runtime and is generated to `prisma/generated/`.

For migration workflow (when to run `db:migrate`, how Alchemy applies migrations to D1) see the root `AGENTS.md`.

## Schema files (`prisma/schema/`)

The schema is split by concern:

- `schema.prisma` — generator + datasource config only.
- `auth.prisma` — Better Auth models (`User`, `Session`, `Account`, `Verification`). `Session` here is the **auth session**, not a work session.
- `work.prisma` — work-tracking models (`Job`, `WorkSession`, `WorkSessionBreak`) + `WageType` enum.

When adding new models, prefer creating a new `*.prisma` file scoped to that concern rather than dumping into an existing file. Prisma merges everything in this directory.

## Work-tracking models (`work.prisma`)

`Job` is the live product surface (web jobs UI + extension account snapshot). `WorkSession` / `WorkSessionBreak` remain in the schema for now but the on-site timer and `/sessions` UI were removed (WAG-6) — do not build new app features on them without an explicit product decision. Deleting a job cascades leftover session rows in the app data layer so `onDelete: Restrict` does not trap users.

### `Job` (`@@map("job")`)

A user-defined income source.

- `wageType: WageType` — `HOURLY` or `SALARY`. Enum is forward-compatible (e.g., `DAY_RATE`).
- **Money is stored as integer minor units** (e.g. cents) in `hourlyRateMinor` and `annualSalaryMinor`. Never store money as `Float`/`Decimal` here — Prisma-on-D1 has known precision quirks and we want exact arithmetic.
- `annualHours` — assumed hours/year for `SALARY` jobs (default 2080 at the app layer). Used to derive an effective hourly rate for life-cost math (extension + AI).
- `currency` — ISO 4217 string. A Job has exactly one currency.
- `isActive: Boolean` — there is a **partial unique index** `job_user_active_unique` (`userId` WHERE `isActive = 1`) enforcing at most one active Job per user at the DB level. The active job feeds the extension snapshot. To switch the active Job, deactivate the old one and activate the new one inside a single transaction. The index is declared in raw SQL inside the migration (`20260514032550_add_jobs_and_work_sessions/migration.sql`) because Prisma's DSL doesn't express SQLite partial indexes cleanly — if you re-create this index in a future migration, do it in raw SQL the same way.
- Soft constraint to validate at the app layer: when `wageType = HOURLY`, `hourlyRateMinor` is required; when `SALARY`, both `annualSalaryMinor` and `annualHours` are required. The DB allows nulls so the model can host either shape — Zod schemas in `@wagesav3/schemas` mirror that.

### `WorkSession` / `WorkSessionBreak` (legacy)

Legacy tables from the removed site timer. App routes and AI session tools no longer read or write them. Schema drop is a follow-up migration decision; until then treat them as inert history. The Job relation still uses `onDelete: Restrict` at the DB level — `deleteJob` deletes leftover sessions first. Breaks cascade-delete with their parent session.

## Conventions

- New money fields → integer minor units + a sibling currency string.
- New "frozen at session time" snapshot fields → suffix with `Snapshot` (e.g. `homeCountrySnapshot`).
- Adding a model? Also add the matching Zod schemas under `packages/schemas/src/db/schemas/` per the conventions in that package's `AGENTS.md` (full / Input / Result variants, plus barrel re-export).
- Adding a partial / functional index that Prisma's DSL can't express? Generate the migration with `--create-only`, hand-edit the SQL, then `db:migrate` again to apply.
