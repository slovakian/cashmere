import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Prisma's first D1 migration is `0001_init`. Alchemy v2's directory reader
 * only loads `{YYYYMMDDHHMMSS}_{name}/migration.sql` folders, so it skips
 * that init SQL. Preview DBs then come up without auth tables, and prod
 * adopt fails because v1 recorded `0001_init/migration.sql` in `d1_migrations`.
 *
 * Copy init under the timestamp of its original prod apply so Alchemy loads
 * it. `alignLegacyInitMigrationName` rewrites the v1 bookkeeping row to match
 * before convert — schema is unchanged.
 */
export const PRISMA_INIT_MIGRATION = "0001_init";
export const ALCHEMY_INIT_MIGRATION = "20260508173244_init";
export const LEGACY_INIT_D1_NAME = `${PRISMA_INIT_MIGRATION}/migration.sql`;
export const ALCHEMY_INIT_D1_NAME = `${ALCHEMY_INIT_MIGRATION}/migration.sql`;

const HERE = import.meta.dirname;
const PRISMA_MIGRATIONS_DIR = join(HERE, "../db/prisma/migrations");
const GENERATED_MIGRATIONS_DIR = join(HERE, ".alchemy/prisma-migrations-v2");

export function prismaMigrationsDir(): string {
	return PRISMA_MIGRATIONS_DIR;
}

export function materializeAlchemyMigrationsDir(): string {
	rmSync(GENERATED_MIGRATIONS_DIR, { recursive: true, force: true });
	mkdirSync(GENERATED_MIGRATIONS_DIR, { recursive: true });

	for (const entry of readdirSync(PRISMA_MIGRATIONS_DIR)) {
		const src = join(PRISMA_MIGRATIONS_DIR, entry);

		if (!statSync(src).isDirectory()) {
			continue;
		}

		const destName =
			entry === PRISMA_INIT_MIGRATION ? ALCHEMY_INIT_MIGRATION : entry;

		cpSync(src, join(GENERATED_MIGRATIONS_DIR, destName), { recursive: true });
	}

	return GENERATED_MIGRATIONS_DIR;
}

interface D1Database {
	uuid?: string;
	id?: string;
	name?: string;
}

async function cfJson(
	method: string,
	path: string,
	body?: unknown
): Promise<{ status: number; body: Record<string, unknown> }> {
	const token = process.env.CLOUDFLARE_API_TOKEN;
	const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

	if (!token || !accountId) {
		return { status: 0, body: { skipped: true } };
	}

	const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});

	return {
		status: res.status,
		body: await res.json(),
	};
}

async function findD1ByName(
	name: string,
	page = 1
): Promise<D1Database | undefined> {
	const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

	if (!accountId || page > 20) {
		return undefined;
	}

	const { status, body } = await cfJson(
		"GET",
		`/accounts/${accountId}/d1/database?per_page=50&page=${page}`
	);

	if (status !== 200 || body.success === false) {
		return undefined;
	}

	// SAFETY: Cloudflare list-databases success payload puts rows in `result`.
	const rows = (body.result as D1Database[] | undefined) ?? [];
	const hit = rows.find((row) => row.name === name);

	if (hit) {
		return hit;
	}

	if (rows.length < 50) {
		return undefined;
	}

	return await findD1ByName(name, page + 1);
}

/**
 * Rewrite v1 Alchemy's `0001_init/migration.sql` row so v2 convert can match
 * the generated `{YYYYMMDDHHMMSS}_init` folder. No-op when the DB or table
 * is missing (new previews) or credentials are unset.
 */
export async function alignLegacyInitMigrationName(
	databaseName: string
): Promise<void> {
	const db = await findD1ByName(databaseName);
	const databaseId = db?.uuid ?? db?.id;

	if (!databaseId) {
		return;
	}

	const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

	if (!accountId) {
		return;
	}

	const { status, body } = await cfJson(
		"POST",
		`/accounts/${accountId}/d1/database/${databaseId}/query`,
		{
			sql: `UPDATE d1_migrations SET name = '${ALCHEMY_INIT_D1_NAME}' WHERE name = '${LEGACY_INIT_D1_NAME}'`,
		}
	);

	if (status === 0) {
		return;
	}

	if (status === 400) {
		// SAFETY: CF API error bodies expose `errors` as an array of `{ message }`.
		const errors = body.errors as { message?: string }[] | undefined;
		const message = errors?.map((e) => e.message).join("; ") ?? "";

		if (message.includes("no such table: d1_migrations")) {
			return;
		}
	}

	if (status !== 200 || body.success === false) {
		throw new Error(
			`Failed to align d1_migrations on ${databaseName}: HTTP ${status} ${JSON.stringify(body.errors ?? body)}`
		);
	}

	// SAFETY: D1 query API returns `result` rows with optional `meta.changes`.
	const results = body.result as { meta?: { changes?: number } }[] | undefined;

	const changes = results?.[0]?.meta?.changes ?? 0;

	if (changes > 0) {
		console.info(
			`[alchemy-migrations] renamed ${changes} d1_migrations row(s) ${LEGACY_INIT_D1_NAME} → ${ALCHEMY_INIT_D1_NAME} on ${databaseName}`
		);
	}
}
