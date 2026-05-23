# `@wageslav3/db`

Prisma schema, generated client, and DB access layer. Runtime DB is Cloudflare D1 (SQLite). The Prisma client targets the `workerd` runtime and is generated to `prisma/generated/`.

For migration workflow (when to run `db:migrate`, how Alchemy applies migrations to D1) see the root `AGENTS.md`.

## Schema files (`prisma/schema/`)

The schema is split by concern:

- `schema.prisma` — generator + datasource config only.
- `auth.prisma` — Better Auth models (`User`, `Session`, `Account`, `Verification`). `Session` here is the **auth session**, not a work session.
- `work.prisma` — work-tracking models (`Job`, `WorkSession`, `WorkSessionBreak`) + `WageType` enum.

When adding new models, prefer creating a new `*.prisma` file scoped to that concern rather than dumping into an existing file. Prisma merges everything in this directory.

## Work-tracking models (`work.prisma`)

These persist the signed-in user's earnings history. Anonymous users do not have rows here — their timer state lives in localStorage only.

### `Job` (`@@map("job")`)

A user-defined income source.

- `wageType: WageType` — `HOURLY` or `SALARY`. Enum is forward-compatible (e.g., `DAY_RATE`).
- **Money is stored as integer minor units** (e.g. cents) in `hourlyRateMinor` and `annualSalaryMinor`. Never store money as `Float`/`Decimal` here — Prisma-on-D1 has known precision quirks and we want exact arithmetic.
- `annualHours` — assumed hours/year for `SALARY` jobs (default 2080 at the app layer). Used to derive an effective hourly rate when starting a `WorkSession`.
- `currency` — ISO 4217 string. A Job has exactly one currency.
- `isActive: Boolean` — there is a **partial unique index** `job_user_active_unique` (`userId` WHERE `isActive = 1`) enforcing at most one active Job per user at the DB level. To switch the active Job, deactivate the old one and activate the new one inside a single transaction. The index is declared in raw SQL inside the migration (`20260514032550_add_jobs_and_work_sessions/migration.sql`) because Prisma's DSL doesn't express SQLite partial indexes cleanly — if you re-create this index in a future migration, do it in raw SQL the same way.
- Soft constraint to validate at the app layer: when `wageType = HOURLY`, `hourlyRateMinor` is required; when `SALARY`, both `annualSalaryMinor` and `annualHours` are required. The DB allows nulls so the model can host either shape — Zod schemas in `@wageslav3/schemas` mirror that.

### `WorkSession` (`@@map("work_session")`)

A single tracked work period for a signed-in user, owned by exactly one Job.

- `startedAt` / `endedAt` — `endedAt = null` means **the session is currently live**. The timer should always be able to query the user's at-most-one live session via `endedAt IS NULL`.
- **Snapshot fields are frozen at session creation** and must never be updated when the parent Job is edited later. The whole point of snapshotting is that historical earnings stay stable when the user changes their wage going forward.
  - `wageTypeSnapshot`
  - `hourlyRateMinorSnapshot` — the **effective hourly rate** (in minor units of `currencySnapshot`). For `SALARY` jobs, compute this at session-create time as `annualSalaryMinor / annualHours`. Earnings calculations read this field, not the Job's current wage.
  - `currencySnapshot`
  - `homeCountrySnapshot` — nullable. Reserved for the home-country feature (digital-nomad case in PRODUCT.md). Leave null until that feature lands.
- `note: String?` — free-form user note.
- **PPP factors are NOT snapshotted.** Per PRODUCT.md, "feels-like" comparisons recompute live from current World Bank data — we want the user to see what old earnings would feel like today. Only the home country is snapshotted (when that feature lands), so the PPP pivot is anchored correctly.
- `job` relation uses `onDelete: Restrict` — you cannot delete a Job that has historical sessions. Either keep the Job, or first reassign/delete the sessions.

### `WorkSessionBreak` (`@@map("work_session_break")`)

Discrete pause intervals inside a `WorkSession`. Lunch break, coffee, etc.

- One row per break. `endedAt = null` means **the user is currently on break** (timer paused). When they resume, set `endedAt`. When the session ends with the user still on break, close the break first.
- A `WorkSession` may have any number of breaks; ordering is by `startedAt`.
- Earnings = (`endedAt - startedAt`) of the session minus the sum of (`break.endedAt - break.startedAt`) for closed breaks. A still-open break should subtract `now - break.startedAt` for live displays.
- Cascade-deletes with the parent `WorkSession`.

### Why not store breaks as JSON on `WorkSession`?

Two reasons: (1) live pause/resume becomes a single-row insert/update instead of a JSON rewrite; (2) we want to support per-break editing in the UI ("actually lunch was 45 not 30 minutes"), which is cleaner as relational rows. PRODUCT.md also hints at AI-driven session composition ("I worked 9 to 5, took a 40-minute lunch") — that maps to inserting structured break rows.

## Conventions

- New money fields → integer minor units + a sibling currency string.
- New "frozen at session time" snapshot fields → suffix with `Snapshot` (e.g. `homeCountrySnapshot`).
- Adding a model? Also add the matching Zod schemas under `packages/schemas/src/db/schemas/` per the conventions in that package's `AGENTS.md` (full / Input / Result variants, plus barrel re-export).
- Adding a partial / functional index that Prisma's DSL can't express? Generate the migration with `--create-only`, hand-edit the SQL, then `db:migrate` again to apply.
