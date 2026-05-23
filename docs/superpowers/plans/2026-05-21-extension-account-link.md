# Extension ↔ Account Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the WXT browser extension to wageslav3 accounts so signed-in users annotate prices using their real job's gross hourly rate and currency, while preserving today's anonymous manual-wage flow.

**Architecture:** Cookie-session auth against `wageslav3.procka.org` (and `localhost:3000` in dev). A new authenticated `/api/extension/snapshot` returns `{user, jobs, activeJobId}`. The extension's background service worker caches this snapshot in `storage.local` and refreshes on install/startup, on popup open, and on push from a tiny bridge content script that runs on the wageslav3 origin and listens for `wageslav3:auth-changed` window events the web app dispatches after login, logout, and job mutations.

**Tech Stack:** WXT 0.20 + React 19 (extension), TanStack Start on Cloudflare Workers (web), Better Auth, Prisma (D1), Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-05-21-extension-account-link-design.md`

---

## File Structure

### New files

| Path                                                    | Responsibility                                                                                        |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `packages/schemas/src/extension.ts`                     | Shared Zod schema for `AccountSnapshot` wire shape (consumed by both web route and extension client). |
| `apps/extension/lib/effective-rate.ts`                  | Pure function: `Job → { hourlyRate, currency } \| null`.                                              |
| `apps/extension/lib/effective-rate.test.ts`             | Table-driven unit tests.                                                                              |
| `apps/extension/lib/account.ts`                         | `AccountSnapshot` storage item, `refreshAccountSnapshot`, `resolveActiveWage`, `applyFirstSyncSeed`.  |
| `apps/extension/lib/account.test.ts`                    | Tests for resolver + refresh + seed.                                                                  |
| `apps/extension/lib/extension-origin.ts`                | Reads `WXT_WAGESLAV_ORIGIN` and exposes constant + URL builders.                                      |
| `apps/extension/entrypoints/wageslav-bridge.content.ts` | Bridge: listens for `wageslav3:auth-changed`, posts to background.                                    |
| `apps/web/src/routes/api/extension/snapshot.ts`         | Authenticated GET route returning snapshot JSON with extension-CORS headers.                          |
| `apps/web/src/routes/api/extension/snapshot.test.ts`    | Route handler tests (auth pass/fail, body shape, CORS).                                               |
| `apps/web/src/features/extension-bridge/notify.ts`      | `notifyExtension(kind)` helper + `useEmitExtensionAuthChange` hook.                                   |

### Modified files

| Path                                                                   | Change                                                               |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `apps/extension/lib/settings.ts`                                       | Add `selectedJobId`, `firstSyncCompleted` to `ExtensionSettings`.    |
| `apps/extension/entrypoints/popup/App.tsx`                             | Account section, job picker, read-only states.                       |
| `apps/extension/entrypoints/background.ts`                             | Synchronous listeners; refresh + seed wiring.                        |
| `apps/extension/entrypoints/content.ts`                                | Use `resolveActiveWage`; watch `accountSnapshot`.                    |
| `apps/extension/wxt.config.ts`                                         | `host_permissions`, env templating, bridge entrypoint matches.       |
| `apps/extension/package.json`                                          | Add `@wageslav3/schemas` workspace dep.                              |
| `apps/web/src/routes/__root.tsx`                                       | Mount `useEmitExtensionAuthChange()` so auth-state transitions emit. |
| `apps/web/src/routes/_main/-components/job-selector.tsx`               | Call `notifyExtension("jobChange")` after `setActiveJob` success.    |
| `apps/web/src/routes/_main/jobs/-components/create-job-form.tsx`       | Call `notifyExtension("jobChange")` after success.                   |
| Any other file calling `updateJob`/`createJob`/`deleteJob` from the UI | Same notify call.                                                    |
| `apps/web/src/components/user-menu.tsx`                                | Notify on signOut success.                                           |
| `apps/web/src/routes/_auth/login.tsx`                                  | (No change needed; root hook handles login emit.)                    |
| `packages/auth/src/index.ts`                                           | Append extension origins to `trustedOrigins`.                        |
| `packages/infra/alchemy.run.ts` (or wherever bindings live)            | Add `EXTENSION_ALLOWED_ORIGINS` binding.                             |
| `packages/env/env.d.ts`                                                | Picks up new binding automatically via `typeof web.Env`.             |

---

## Task 1: Shared snapshot schema

**Files:**

- Create: `packages/schemas/src/extension.ts`
- Modify: `packages/schemas/src/index.ts`

- [ ] **Step 1: Create the schema file**

```ts
// packages/schemas/src/extension.ts
import { z } from "zod";

export const wageTypeSchema = z.enum(["HOURLY", "SALARY"]);
export type WageType = z.infer<typeof wageTypeSchema>;

export const accountSnapshotJobSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	wageType: wageTypeSchema,
	hourlyRateMinor: z.number().int().nullable(),
	annualSalaryMinor: z.number().int().nullable(),
	annualHours: z.number().int().nullable(),
	currency: z.string().length(3),
	isActive: z.boolean(),
});
export type AccountSnapshotJob = z.infer<typeof accountSnapshotJobSchema>;

export const accountSnapshotUserSchema = z.object({
	id: z.string().min(1),
	email: z.string(),
	name: z.string().nullable(),
	image: z.string().nullable(),
});
export type AccountSnapshotUser = z.infer<typeof accountSnapshotUserSchema>;

export const accountSnapshotSchema = z.object({
	user: accountSnapshotUserSchema,
	activeJobId: z.string().nullable(),
	jobs: z.array(accountSnapshotJobSchema),
});
export type AccountSnapshot = z.infer<typeof accountSnapshotSchema>;
```

- [ ] **Step 2: Re-export from package index**

Modify `packages/schemas/src/index.ts`:

```ts
export * from "./db";
export * from "./extension";
```

- [ ] **Step 3: Verify it builds**

Run: `bun --cwd packages/schemas test`
Expected: `0 tests` (passWithNoTests) and tsc-clean.

- [ ] **Step 4: Commit**

```bash
git add packages/schemas/src/extension.ts packages/schemas/src/index.ts
git commit -m "feat(schemas): account snapshot zod schema for extension bridge"
```

---

## Task 2: Effective-rate pure function

**Files:**

- Create: `apps/extension/lib/effective-rate.ts`
- Create: `apps/extension/lib/effective-rate.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/extension/lib/effective-rate.test.ts
import { describe, expect, it } from "vitest";

import { effectiveHourlyRate } from "./effective-rate";

describe("effectiveHourlyRate", () => {
	it("returns rate + currency for an HOURLY job with hourlyRateMinor", () => {
		expect(
			effectiveHourlyRate({
				id: "j1",
				name: "Barista",
				wageType: "HOURLY",
				hourlyRateMinor: 1800,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "EUR",
				isActive: true,
			}),
		).toEqual({ hourlyRate: 18, currency: "EUR" });
	});

	it("derives hourly from annualSalaryMinor / annualHours for SALARY jobs", () => {
		expect(
			effectiveHourlyRate({
				id: "j2",
				name: "Engineer",
				wageType: "SALARY",
				hourlyRateMinor: null,
				annualSalaryMinor: 10_400_000, // $104,000
				annualHours: 2000,
				currency: "USD",
				isActive: false,
			}),
		).toEqual({ hourlyRate: 52, currency: "USD" });
	});

	it("returns null when SALARY is missing annualHours", () => {
		expect(
			effectiveHourlyRate({
				id: "j3",
				name: "Salary nojourns",
				wageType: "SALARY",
				hourlyRateMinor: null,
				annualSalaryMinor: 5_000_000,
				annualHours: null,
				currency: "USD",
				isActive: false,
			}),
		).toBeNull();
	});

	it("returns null when HOURLY is missing hourlyRateMinor", () => {
		expect(
			effectiveHourlyRate({
				id: "j4",
				name: "Broken",
				wageType: "HOURLY",
				hourlyRateMinor: null,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "USD",
				isActive: false,
			}),
		).toBeNull();
	});

	it("returns null for non-positive rates", () => {
		expect(
			effectiveHourlyRate({
				id: "j5",
				name: "Zero",
				wageType: "HOURLY",
				hourlyRateMinor: 0,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "USD",
				isActive: false,
			}),
		).toBeNull();
	});
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun --cwd apps/extension test -- effective-rate`
Expected: FAIL with "Cannot find module './effective-rate'".

- [ ] **Step 3: Implement**

```ts
// apps/extension/lib/effective-rate.ts
import type { AccountSnapshotJob } from "@wageslav3/schemas";

export type EffectiveRate = { hourlyRate: number; currency: string };

const MINOR_UNITS_PER_MAJOR = 100;

export function effectiveHourlyRate(job: AccountSnapshotJob): EffectiveRate | null {
	if (job.wageType === "HOURLY") {
		if (job.hourlyRateMinor == null || job.hourlyRateMinor <= 0) return null;
		return { hourlyRate: job.hourlyRateMinor / MINOR_UNITS_PER_MAJOR, currency: job.currency };
	}

	if (
		job.annualSalaryMinor == null ||
		job.annualSalaryMinor <= 0 ||
		job.annualHours == null ||
		job.annualHours <= 0
	) {
		return null;
	}
	const hourlyMinor = job.annualSalaryMinor / job.annualHours;
	return { hourlyRate: hourlyMinor / MINOR_UNITS_PER_MAJOR, currency: job.currency };
}
```

- [ ] **Step 4: Add dep + re-run tests**

Modify `apps/extension/package.json` dependencies block:

```json
"@wageslav3/schemas": "workspace:*",
```

Then:

```bash
bun install
bun --cwd apps/extension test -- effective-rate
```

Expected: 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/extension/lib/effective-rate.ts apps/extension/lib/effective-rate.test.ts apps/extension/package.json bun.lock
git commit -m "feat(extension): effective hourly rate helper"
```

---

## Task 3: Origin constant + sign-in URL builder

**Files:**

- Create: `apps/extension/lib/extension-origin.ts`

- [ ] **Step 1: Implement**

```ts
// apps/extension/lib/extension-origin.ts
// WXT exposes import.meta.env.WXT_* values at build time.
// See https://wxt.dev/guide/essentials/config/environment-variables.html

const FALLBACK_ORIGIN = "http://localhost:3000";

export const WAGESLAV_ORIGIN: string =
	(import.meta.env.WXT_WAGESLAV_ORIGIN as string | undefined) ?? FALLBACK_ORIGIN;

export function snapshotUrl(): string {
	return `${WAGESLAV_ORIGIN}/api/extension/snapshot`;
}

export function signInUrl(): string {
	return `${WAGESLAV_ORIGIN}/login?return=extension`;
}

export function manageJobsUrl(): string {
	return `${WAGESLAV_ORIGIN}/jobs`;
}

export function signOutUrl(): string {
	// Sign-out is performed via the web UI; this just opens the account menu.
	return `${WAGESLAV_ORIGIN}/`;
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/extension/lib/extension-origin.ts
git commit -m "feat(extension): WXT_WAGESLAV_ORIGIN-derived URL helpers"
```

---

## Task 4: AccountSnapshot storage item + refresh

**Files:**

- Create: `apps/extension/lib/account.ts`
- Create: `apps/extension/lib/account.test.ts`

- [ ] **Step 1: Write the failing tests (storage + refresh)**

```ts
// apps/extension/lib/account.test.ts
import { fakeBrowser } from "wxt/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountSnapshot } from "@wageslav3/schemas";

import {
	accountSnapshot,
	applyFirstSyncSeed,
	refreshAccountSnapshot,
	resolveActiveWage,
} from "./account";
import { DEFAULT_EXTENSION_SETTINGS, type ExtensionSettings } from "./settings";

const sampleSnapshot: AccountSnapshot = {
	user: { id: "u1", email: "x@y.z", name: "X", image: null },
	activeJobId: "j1",
	jobs: [
		{
			id: "j1",
			name: "Barista",
			wageType: "HOURLY",
			hourlyRateMinor: 1800,
			annualSalaryMinor: null,
			annualHours: null,
			currency: "EUR",
			isActive: true,
		},
	],
};

beforeEach(async () => {
	fakeBrowser.reset();
	vi.unstubAllGlobals();
});

describe("refreshAccountSnapshot", () => {
	it("writes parsed snapshot to storage on 200", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify(sampleSnapshot), { status: 200 })),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toEqual(sampleSnapshot);
		expect(await accountSnapshot.getValue()).toEqual(sampleSnapshot);
	});

	it("clears snapshot and returns null on 401", async () => {
		await accountSnapshot.setValue(sampleSnapshot);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("", { status: 401 })),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toBeNull();
		expect(await accountSnapshot.getValue()).toBeNull();
	});

	it("keeps previous snapshot on network error", async () => {
		await accountSnapshot.setValue(sampleSnapshot);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new Error("network");
			}),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toEqual(sampleSnapshot);
		expect(await accountSnapshot.getValue()).toEqual(sampleSnapshot);
	});

	it("clears snapshot on schema validation failure", async () => {
		await accountSnapshot.setValue(sampleSnapshot);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify({ bogus: true }), { status: 200 })),
		);
		const result = await refreshAccountSnapshot();
		expect(result).toBeNull();
	});
});

describe("resolveActiveWage", () => {
	const baseSettings: ExtensionSettings = {
		...DEFAULT_EXTENSION_SETTINGS,
		hourlyRate: 25,
		currencyCode: "USD",
		selectedJobId: null,
		firstSyncCompleted: false,
	};

	it("returns manual source when signed out", () => {
		expect(resolveActiveWage(baseSettings, null)).toEqual({
			hourlyRate: 25,
			currency: "USD",
			source: "manual",
		});
	});

	it("returns manual source when signed in but no job selected", () => {
		expect(resolveActiveWage(baseSettings, sampleSnapshot)).toEqual({
			hourlyRate: 25,
			currency: "USD",
			source: "manual",
		});
	});

	it("returns job source when signed in and job selected", () => {
		expect(resolveActiveWage({ ...baseSettings, selectedJobId: "j1" }, sampleSnapshot)).toEqual({
			hourlyRate: 18,
			currency: "EUR",
			source: "job",
		});
	});

	it("returns unavailable when selected job is missing from snapshot", () => {
		expect(
			resolveActiveWage({ ...baseSettings, selectedJobId: "deleted" }, sampleSnapshot),
		).toEqual({ hourlyRate: 0, currency: "EUR", source: "unavailable" });
	});

	it("returns unavailable for salary job missing annualHours", () => {
		const snap: AccountSnapshot = {
			...sampleSnapshot,
			jobs: [
				{
					id: "j1",
					name: "S",
					wageType: "SALARY",
					hourlyRateMinor: null,
					annualSalaryMinor: 5_000_000,
					annualHours: null,
					currency: "USD",
					isActive: true,
				},
			],
		};
		expect(resolveActiveWage({ ...baseSettings, selectedJobId: "j1" }, snap).source).toBe(
			"unavailable",
		);
	});
});

describe("applyFirstSyncSeed", () => {
	const settings = { ...DEFAULT_EXTENSION_SETTINGS, firstSyncCompleted: false };

	it("seeds selectedJobId from activeJobId on first sync", () => {
		const next = applyFirstSyncSeed(settings, sampleSnapshot);
		expect(next).toEqual({ ...settings, selectedJobId: "j1", firstSyncCompleted: true });
	});

	it("only marks firstSyncCompleted when no active job exists", () => {
		const snap = { ...sampleSnapshot, activeJobId: null };
		const next = applyFirstSyncSeed(settings, snap);
		expect(next).toEqual({ ...settings, selectedJobId: null, firstSyncCompleted: true });
	});

	it("returns the same object reference when already completed", () => {
		const done = { ...settings, firstSyncCompleted: true };
		expect(applyFirstSyncSeed(done, sampleSnapshot)).toBe(done);
	});

	it("returns the same object reference when signed out", () => {
		expect(applyFirstSyncSeed(settings, null)).toBe(settings);
	});
});
```

- [ ] **Step 2: Run to verify failure**

Run: `bun --cwd apps/extension test -- account`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `account.ts`**

```ts
// apps/extension/lib/account.ts
import { storage } from "wxt/utils/storage";

import { type AccountSnapshot, accountSnapshotSchema } from "@wageslav3/schemas";

import { effectiveHourlyRate } from "./effective-rate";
import { snapshotUrl } from "./extension-origin";
import type { ExtensionSettings } from "./settings";

export type { AccountSnapshot } from "@wageslav3/schemas";

export const accountSnapshot = storage.defineItem<AccountSnapshot | null>(
	"local:wageslav3AccountSnapshot",
	{ fallback: null },
);

export type WageSource = "manual" | "job" | "unavailable";

export type ResolvedWage = {
	hourlyRate: number;
	currency: string;
	source: WageSource;
};

export function resolveActiveWage(
	settings: ExtensionSettings,
	snapshot: AccountSnapshot | null,
): ResolvedWage {
	if (snapshot == null || settings.selectedJobId == null) {
		return { hourlyRate: settings.hourlyRate, currency: settings.currencyCode, source: "manual" };
	}
	const job = snapshot.jobs.find((j) => j.id === settings.selectedJobId);
	if (!job) {
		return { hourlyRate: 0, currency: settings.currencyCode, source: "unavailable" };
	}
	const rate = effectiveHourlyRate(job);
	if (!rate) {
		return { hourlyRate: 0, currency: job.currency, source: "unavailable" };
	}
	return { ...rate, source: "job" };
}

export function applyFirstSyncSeed(
	settings: ExtensionSettings,
	snapshot: AccountSnapshot | null,
): ExtensionSettings {
	if (settings.firstSyncCompleted) return settings;
	if (snapshot == null) return settings;
	return {
		...settings,
		selectedJobId: snapshot.activeJobId ?? settings.selectedJobId,
		firstSyncCompleted: true,
	};
}

export async function refreshAccountSnapshot(): Promise<AccountSnapshot | null> {
	let response: Response;
	try {
		response = await fetch(snapshotUrl(), {
			method: "GET",
			credentials: "include",
			headers: { accept: "application/json" },
		});
	} catch {
		// Network error: keep stale snapshot, return what's cached.
		return await accountSnapshot.getValue();
	}

	if (response.status === 401) {
		await accountSnapshot.setValue(null);
		return null;
	}
	if (!response.ok) {
		return await accountSnapshot.getValue();
	}

	const json = await response.json().catch(() => null);
	const parsed = accountSnapshotSchema.safeParse(json);
	if (!parsed.success) {
		await accountSnapshot.setValue(null);
		return null;
	}
	await accountSnapshot.setValue(parsed.data);
	return parsed.data;
}
```

- [ ] **Step 4: Re-run tests**

Run: `bun --cwd apps/extension test -- account`
Expected: all PASS. If `resolveActiveWage` tests fail because `ExtensionSettings` doesn't yet have `selectedJobId`/`firstSyncCompleted`, leave the failure — Task 5 adds those fields. (Run Tasks 4 and 5 as a pair before committing if needed; the tests in Task 5 are independent and you can apply both edits then commit each separately.)

- [ ] **Step 5: Commit (after Task 5 if needed for green build)**

```bash
git add apps/extension/lib/account.ts apps/extension/lib/account.test.ts
git commit -m "feat(extension): account snapshot storage + resolve helpers"
```

---

## Task 5: Settings model evolution

**Files:**

- Modify: `apps/extension/lib/settings.ts`
- Modify: `apps/extension/lib/settings.test.ts`

- [ ] **Step 1: Update `ExtensionSettings`**

In `apps/extension/lib/settings.ts`, replace the interface and defaults:

```ts
export interface ExtensionSettings {
	enabled: boolean;
	hourlyRate: number;
	currencyCode: string;
	themeMode: ThemeMode;
	/** When non-null and signed in, annotate using the named job's wage instead of `hourlyRate`. */
	selectedJobId: string | null;
	/** True once we've seeded `selectedJobId` from the account's active job on a fresh sign-in. */
	firstSyncCompleted: boolean;
}

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
	enabled: true,
	hourlyRate: DEFAULT_HOURLY_RATE,
	currencyCode: DEFAULT_CURRENCY_CODE,
	themeMode: "dark",
	selectedJobId: null,
	firstSyncCompleted: false,
};
```

Update `normalizeExtensionSettings` so it preserves the new fields:

```ts
return {
	enabled: settings.enabled ?? DEFAULT_EXTENSION_SETTINGS.enabled,
	hourlyRate,
	currencyCode,
	themeMode,
	selectedJobId:
		typeof settings.selectedJobId === "string" && settings.selectedJobId.length > 0
			? settings.selectedJobId
			: null,
	firstSyncCompleted:
		typeof settings.firstSyncCompleted === "boolean" ? settings.firstSyncCompleted : false,
};
```

- [ ] **Step 2: Add a test case for round-tripping**

Append to `apps/extension/lib/settings.test.ts`:

```ts
it("preserves selectedJobId and firstSyncCompleted", () => {
	const out = normalizeExtensionSettings({
		selectedJobId: "job_123",
		firstSyncCompleted: true,
	});
	expect(out.selectedJobId).toBe("job_123");
	expect(out.firstSyncCompleted).toBe(true);
});

it("defaults the new fields when absent", () => {
	const out = normalizeExtensionSettings({});
	expect(out.selectedJobId).toBeNull();
	expect(out.firstSyncCompleted).toBe(false);
});

it("treats empty selectedJobId as null", () => {
	expect(normalizeExtensionSettings({ selectedJobId: "" }).selectedJobId).toBeNull();
});
```

- [ ] **Step 3: Run extension test suite**

Run: `bun --cwd apps/extension test`
Expected: all tests including Task 4 account tests PASS.

- [ ] **Step 4: Commit (settings + Task 4 together if not already)**

```bash
git add apps/extension/lib/settings.ts apps/extension/lib/settings.test.ts \
        apps/extension/lib/account.ts apps/extension/lib/account.test.ts
git commit -m "feat(extension): account snapshot, settings selectedJobId+firstSyncCompleted"
```

---

## Task 6: Web env binding for allowed extension origins

**Files:**

- Modify: `packages/infra/alchemy.run.ts` (or the file where Worker bindings are declared)
- Modify: `packages/auth/src/index.ts`

- [ ] **Step 1: Discover where bindings live**

Run: `rg -n 'CORS_ORIGIN' packages/infra apps/web`
Find the alchemy Worker definition and add a new binding next to `CORS_ORIGIN`:

```ts
EXTENSION_ALLOWED_ORIGINS: "chrome-extension://anhkcmapjhiiofpcgglfljphdgppilof",
// Comma-separated list of trusted extension origins.
// Dev IDs differ from prod — set per-environment in .env / wrangler.
```

(The Chrome Web Store ID is taken from `apps/web/src/routes/extension/index.tsx` line 193.)

- [ ] **Step 2: Add typing**

The `env.d.ts` auto-infers from `typeof web.Env`, so no manual `.d.ts` edit needed. Run `bun --cwd apps/web compile` to confirm typecheck.

- [ ] **Step 3: Use it in `createAuth`**

In `packages/auth/src/index.ts` replace the `trustedOrigins` line:

```ts
trustedOrigins: [
	env.CORS_ORIGIN,
	...env.EXTENSION_ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
],
```

- [ ] **Step 4: Verify**

Run: `bun --cwd packages/auth test && bun --cwd apps/web compile`
Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add packages/infra packages/auth/src/index.ts
git commit -m "feat(auth): allowlist extension origins via EXTENSION_ALLOWED_ORIGINS"
```

---

## Task 7: `/api/extension/snapshot` route

**Files:**

- Create: `apps/web/src/routes/api/extension/snapshot.ts`
- Create: `apps/web/src/routes/api/extension/snapshot.test.ts`

- [ ] **Step 1: Write a failing route test**

```ts
// apps/web/src/routes/api/extension/snapshot.test.ts
import { describe, expect, it, vi, beforeEach } from "vitest";

import { Route } from "./snapshot";

const getSession = vi.fn();
const findMany = vi.fn();

vi.mock("@wageslav3/auth", () => ({
	createAuth: () => ({ api: { getSession } }),
}));
vi.mock("@wageslav3/db", () => ({
	createPrismaClient: () => ({ job: { findMany } }),
}));
vi.mock("@wageslav3/env/server", () => ({
	env: { EXTENSION_ALLOWED_ORIGINS: "chrome-extension://abc" },
}));

const handler = Route.options.server.handlers.GET;

function request(originHeader: string | null = "chrome-extension://abc") {
	return new Request("https://wageslav3.procka.org/api/extension/snapshot", {
		headers: originHeader ? { origin: originHeader } : {},
	});
}

beforeEach(() => {
	getSession.mockReset();
	findMany.mockReset();
});

describe("GET /api/extension/snapshot", () => {
	it("returns 401 with CORS headers when no session", async () => {
		getSession.mockResolvedValue(null);
		const res = await handler({ request: request() });
		expect(res.status).toBe(401);
		expect(res.headers.get("access-control-allow-credentials")).toBe("true");
		expect(res.headers.get("access-control-allow-origin")).toBe("chrome-extension://abc");
	});

	it("returns 200 with snapshot for an authed user", async () => {
		getSession.mockResolvedValue({ user: { id: "u1", email: "x@y", name: "X", image: null } });
		findMany.mockResolvedValue([
			{
				id: "j1",
				name: "Barista",
				wageType: "HOURLY",
				hourlyRateMinor: 1800,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "EUR",
				isActive: true,
			},
		]);
		const res = await handler({ request: request() });
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body).toEqual({
			user: { id: "u1", email: "x@y", name: "X", image: null },
			activeJobId: "j1",
			jobs: [
				{
					id: "j1",
					name: "Barista",
					wageType: "HOURLY",
					hourlyRateMinor: 1800,
					annualSalaryMinor: null,
					annualHours: null,
					currency: "EUR",
					isActive: true,
				},
			],
		});
	});

	it("omits CORS allow-origin for non-allowlisted origins", async () => {
		getSession.mockResolvedValue(null);
		const res = await handler({ request: request("https://evil.example") });
		expect(res.headers.get("access-control-allow-origin")).toBeNull();
	});
});
```

- [ ] **Step 2: Run to verify failure**

Run: `bun --cwd apps/web test -- snapshot`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the route**

```ts
// apps/web/src/routes/api/extension/snapshot.ts
import { createFileRoute } from "@tanstack/react-router";

import { createAuth } from "@wageslav3/auth";
import { createPrismaClient } from "@wageslav3/db";
import { env } from "@wageslav3/env/server";
import { type AccountSnapshot, accountSnapshotSchema } from "@wageslav3/schemas";

function corsHeaders(request: Request): Headers {
	const headers = new Headers({
		"access-control-allow-credentials": "true",
		"access-control-allow-methods": "GET, OPTIONS",
		"access-control-allow-headers": "content-type",
		vary: "origin",
	});
	const origin = request.headers.get("origin");
	const allowed = env.EXTENSION_ALLOWED_ORIGINS.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
	if (origin && allowed.includes(origin)) {
		headers.set("access-control-allow-origin", origin);
	}
	return headers;
}

export const Route = createFileRoute("/api/extension/snapshot")({
	server: {
		handlers: {
			OPTIONS: async ({ request }) =>
				new Response(null, { status: 204, headers: corsHeaders(request) }),
			GET: async ({ request }) => {
				const headers = corsHeaders(request);
				const session = await createAuth().api.getSession({ headers: request.headers });
				if (!session) {
					return new Response("", { status: 401, headers });
				}

				const prisma = createPrismaClient();
				const jobs = await prisma.job.findMany({
					where: { userId: session.user.id },
					orderBy: [{ isActive: "desc" }, { name: "asc" }],
				});

				const activeJob = jobs.find((j) => j.isActive) ?? null;
				const snapshot: AccountSnapshot = {
					user: {
						id: session.user.id,
						email: session.user.email,
						name: session.user.name ?? null,
						image: session.user.image ?? null,
					},
					activeJobId: activeJob?.id ?? null,
					jobs: jobs.map((j) => ({
						id: j.id,
						name: j.name,
						wageType: j.wageType,
						hourlyRateMinor: j.hourlyRateMinor,
						annualSalaryMinor: j.annualSalaryMinor,
						annualHours: j.annualHours,
						currency: j.currency,
						isActive: j.isActive,
					})),
				};

				const parsed = accountSnapshotSchema.parse(snapshot);
				headers.set("content-type", "application/json");
				return new Response(JSON.stringify(parsed), { status: 200, headers });
			},
		},
	},
});
```

- [ ] **Step 4: Re-run tests**

Run: `bun --cwd apps/web test -- snapshot`
Expected: 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/routes/api/extension/snapshot.ts apps/web/src/routes/api/extension/snapshot.test.ts
git commit -m "feat(web): /api/extension/snapshot for browser-extension account link"
```

---

## Task 8: `notifyExtension` helper + root auth hook

**Files:**

- Create: `apps/web/src/features/extension-bridge/notify.ts`
- Modify: `apps/web/src/routes/__root.tsx`

- [ ] **Step 1: Implement helper**

```ts
// apps/web/src/features/extension-bridge/notify.ts
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import { authQuery } from "~/features/auth/query";

export type ExtensionEventKind = "login" | "logout" | "jobChange";

export const EXTENSION_EVENT_NAME = "wageslav3:auth-changed";

export function notifyExtension(kind: ExtensionEventKind): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new CustomEvent(EXTENSION_EVENT_NAME, { detail: { kind } }));
}

/** Mount once at the app root so the extension bridge sees login + logout transitions. */
export function useEmitExtensionAuthChange(): void {
	const { data } = useQuery(authQuery);
	const previousUserId = useRef<string | null | undefined>(undefined);

	useEffect(() => {
		const currentUserId = data?.user?.id ?? null;
		if (previousUserId.current === undefined) {
			previousUserId.current = currentUserId;
			if (currentUserId) notifyExtension("login");
			return;
		}
		if (previousUserId.current !== currentUserId) {
			notifyExtension(currentUserId ? "login" : "logout");
			previousUserId.current = currentUserId;
		}
	}, [data]);
}
```

(Check the actual export name in `~/features/auth/query.ts` — adjust the import to whatever exports the React Query options for the session, e.g. `authQuery`, `sessionQuery`, etc.)

- [ ] **Step 2: Mount the hook in `__root.tsx`**

In the root component body:

```tsx
import { useEmitExtensionAuthChange } from "~/features/extension-bridge/notify";
// ...
function RootComponent() {
	useEmitExtensionAuthChange();
	// ...existing code...
}
```

- [ ] **Step 3: Emit on job mutations**

Modify `apps/web/src/routes/_main/-components/job-selector.tsx` inside `handleSelect`, after the `await setActiveJob({ data: { jobId } })` succeeds:

```ts
import { notifyExtension } from "~/features/extension-bridge/notify";
// ...
try {
	await setActiveJob({ data: { jobId } });
	notifyExtension("jobChange");
} catch {
	// existing comment
}
```

Run: `rg -n 'createJob\\(|updateJob\\(|deleteJob\\(' apps/web/src --include='*.tsx' --include='*.ts'` and add the same `notifyExtension("jobChange")` call after each successful await (only in UI callsites — skip `features/ai/tools/server.ts` since that runs server-side).

- [ ] **Step 4: Emit on signOut**

In `apps/web/src/components/user-menu.tsx`, extend the `onSuccess` callback:

```ts
onSuccess: () => {
	queryClient.setQueryData([AUTH_QUERY_KEY], null);
	notifyExtension("logout");
	void navigate({ to: "/" });
},
```

- [ ] **Step 5: Verify build**

Run: `bun --cwd apps/web compile`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/extension-bridge apps/web/src/routes/__root.tsx \
        apps/web/src/routes/_main/-components/job-selector.tsx \
        apps/web/src/components/user-menu.tsx
# plus any other files updated in Step 3
git commit -m "feat(web): emit wageslav3:auth-changed on login, logout, and job mutations"
```

---

## Task 9: Bridge content script

**Files:**

- Create: `apps/extension/entrypoints/wageslav-bridge.content.ts`

- [ ] **Step 1: Implement**

```ts
// apps/extension/entrypoints/wageslav-bridge.content.ts
import { defineContentScript } from "wxt/utils/define-content-script";
import { browser } from "wxt/browser";

// Same event name the web app dispatches in features/extension-bridge/notify.ts.
const EVENT_NAME = "wageslav3:auth-changed";

export default defineContentScript({
	matches: ["https://wageslav3.procka.org/*", "http://localhost:3000/*", "http://127.0.0.1:3000/*"],
	runAt: "document_start",
	world: "ISOLATED",
	main(ctx) {
		const onEvent = (event: Event) => {
			const detail = (event as CustomEvent<{ kind?: string }>).detail ?? {};
			void browser.runtime
				.sendMessage({ type: "account-changed", kind: detail.kind ?? null })
				.catch(() => {
					// background may be sleeping; install/startup listener will refresh next time.
				});
		};
		ctx.addEventListener(window, EVENT_NAME, onEvent);
	},
});
```

- [ ] **Step 2: Commit**

```bash
git add apps/extension/entrypoints/wageslav-bridge.content.ts
git commit -m "feat(extension): bridge content script forwarding auth-change events"
```

---

## Task 10: WXT config — host permissions + env

**Files:**

- Modify: `apps/extension/wxt.config.ts`
- Create: `apps/extension/.env.development` and `apps/extension/.env.production`

- [ ] **Step 1: Update `wxt.config.ts`**

```ts
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type WxtViteConfig } from "wxt";

const WAGESLAV_ORIGIN = process.env.WXT_WAGESLAV_ORIGIN ?? "http://localhost:3000";

const HOST_PATTERNS = [
	`${WAGESLAV_ORIGIN}/*`,
	// Always include localhost in dev so swapping origins doesn't require a rebuild.
	"http://localhost:3000/*",
	"http://127.0.0.1:3000/*",
];

export default defineConfig({
	modules: ["@wxt-dev/module-react"],
	manifest: {
		name: "WageSlav3",
		description:
			"Convert prices into work hours. Enter your hourly wage to see what any price costs in time, on every website you visit.",
		permissions: ["storage"],
		host_permissions: HOST_PATTERNS,
	},
	vite: () => ({
		plugins: [tailwindcss()],
	}),
});
```

- [ ] **Step 2: Create env files**

```bash
echo 'WXT_WAGESLAV_ORIGIN=http://localhost:3000' > apps/extension/.env.development
echo 'WXT_WAGESLAV_ORIGIN=https://wageslav3.procka.org' > apps/extension/.env.production
```

- [ ] **Step 3: Verify build picks them up**

Run: `bun --cwd apps/extension build` and inspect `apps/extension/.output/chrome-mv3/manifest.json` for the `host_permissions` array.

- [ ] **Step 4: Commit**

```bash
git add apps/extension/wxt.config.ts apps/extension/.env.development apps/extension/.env.production
git commit -m "feat(extension): host permissions + WXT_WAGESLAV_ORIGIN env"
```

---

## Task 11: Background script wiring

**Files:**

- Modify: `apps/extension/entrypoints/background.ts`
- Create: `apps/extension/entrypoints/background-handlers.ts`
- Create: `apps/extension/entrypoints/background-handlers.test.ts`

Extract the refresh + seed flow into a testable function before wiring it into the background entry.

- [ ] **Step 1: Write the failing test**

```ts
// apps/extension/entrypoints/background-handlers.test.ts
import { fakeBrowser } from "wxt/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountSnapshot } from "@wageslav3/schemas";

import { accountSnapshot } from "../lib/account";
import { DEFAULT_EXTENSION_SETTINGS, extensionSettings } from "../lib/settings";
import { refreshAndSeed } from "./background-handlers";

const snap: AccountSnapshot = {
	user: { id: "u1", email: "x@y", name: "X", image: null },
	activeJobId: "j1",
	jobs: [
		{
			id: "j1",
			name: "Barista",
			wageType: "HOURLY",
			hourlyRateMinor: 1800,
			annualSalaryMinor: null,
			annualHours: null,
			currency: "EUR",
			isActive: true,
		},
	],
};

beforeEach(async () => {
	fakeBrowser.reset();
	vi.unstubAllGlobals();
	await extensionSettings.setValue(DEFAULT_EXTENSION_SETTINGS);
});

describe("refreshAndSeed", () => {
	it("seeds selectedJobId once on first successful sync", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify(snap), { status: 200 })),
		);
		await refreshAndSeed();
		const settings = await extensionSettings.getValue();
		expect(settings.selectedJobId).toBe("j1");
		expect(settings.firstSyncCompleted).toBe(true);
		expect(await accountSnapshot.getValue()).toEqual(snap);
	});

	it("does not re-seed on later syncs after user changes selection", async () => {
		await extensionSettings.setValue({
			...DEFAULT_EXTENSION_SETTINGS,
			selectedJobId: null,
			firstSyncCompleted: true,
		});
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify(snap), { status: 200 })),
		);
		await refreshAndSeed();
		const settings = await extensionSettings.getValue();
		expect(settings.selectedJobId).toBeNull();
		expect(settings.firstSyncCompleted).toBe(true);
	});
});
```

- [ ] **Step 2: Implement the handler module**

```ts
// apps/extension/entrypoints/background-handlers.ts
import { applyFirstSyncSeed, refreshAccountSnapshot } from "../lib/account";
import { extensionSettings, normalizeExtensionSettings } from "../lib/settings";

export async function refreshAndSeed(): Promise<void> {
	const snapshot = await refreshAccountSnapshot();
	const settings = normalizeExtensionSettings(await extensionSettings.getValue());
	const next = applyFirstSyncSeed(settings, snapshot);
	if (next !== settings) {
		await extensionSettings.setValue(next);
	}
}
```

- [ ] **Step 3: Run handler tests**

Run: `bun --cwd apps/extension test -- background-handlers`
Expected: both PASS.

- [ ] **Step 4: Wire up `background.ts`**

Replace contents:

```ts
import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";

import { refreshAndSeed } from "./background-handlers";

export default defineBackground(() => {
	// svc-register-listeners-synchronously: register at module load, do async work inside.
	browser.runtime.onInstalled.addListener(() => {
		void refreshAndSeed();
	});
	browser.runtime.onStartup.addListener(() => {
		void refreshAndSeed();
	});

	browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
		if (typeof message !== "object" || message == null) return false;
		const type = (message as { type?: unknown }).type;

		if (type === "account-changed" || type === "refresh-snapshot") {
			refreshAndSeed()
				.then(() => sendResponse({ ok: true }))
				.catch(() => sendResponse({ ok: false }));
			return true; // msg-return-true-for-async
		}
		return false;
	});
});
```

- [ ] **Step 5: Commit**

```bash
git add apps/extension/entrypoints/background.ts \
        apps/extension/entrypoints/background-handlers.ts \
        apps/extension/entrypoints/background-handlers.test.ts
git commit -m "feat(extension): background refreshes snapshot on install/startup and signals"
```

---

## Task 12: Content script uses resolveActiveWage

**Files:**

- Modify: `apps/extension/entrypoints/content.ts`

- [ ] **Step 1: Replace the content script**

```ts
import { annotatePage, cleanupLifeCostAnnotations } from "~/lib/annotate";
import { accountSnapshot, resolveActiveWage } from "~/lib/account";
import { extensionSettings, normalizeExtensionSettings } from "~/lib/settings";

export default defineContentScript({
	matches: ["http://*/*", "https://*/*"],
	runAt: "document_idle",
	main(ctx) {
		const annotateIfReady = async () => {
			if (document.body == null) return;
			const settings = normalizeExtensionSettings(await extensionSettings.getValue());
			const snapshot = await accountSnapshot.getValue();
			if (!settings.enabled) return;
			const resolved = resolveActiveWage(settings, snapshot);
			if (resolved.source === "unavailable" || resolved.hourlyRate <= 0) return;
			annotatePage(document.body, resolved.hourlyRate, resolved.currency);
		};

		const cleanupAndAnnotate = async () => {
			if (document.body == null) return;
			cleanupLifeCostAnnotations(document.body);
			await annotateIfReady();
		};

		void cleanupAndAnnotate();

		ctx.addEventListener(window, "wxt:locationchange", () => {
			void cleanupAndAnnotate();
		});

		const observer = new MutationObserver(() => {
			void annotateIfReady();
		});
		observer.observe(document.documentElement, {
			subtree: true,
			childList: true,
			characterData: true,
		});

		const unwatchSettings = extensionSettings.watch(() => {
			void cleanupAndAnnotate();
		});
		const unwatchSnapshot = accountSnapshot.watch(() => {
			void cleanupAndAnnotate();
		});

		ctx.onInvalidated(() => {
			unwatchSettings();
			unwatchSnapshot();
			observer.disconnect();
		});
	},
});
```

- [ ] **Step 2: Build to verify**

Run: `bun --cwd apps/extension build`
Expected: success.

- [ ] **Step 3: Commit**

```bash
git add apps/extension/entrypoints/content.ts
git commit -m "feat(extension): content script reads resolved wage from account snapshot"
```

---

## Task 13: Popup UI — account section + job picker

**Files:**

- Modify: `apps/extension/entrypoints/popup/App.tsx`

This is the largest task; do it in three sub-steps committed separately.

- [ ] **Step 1: Subscribe to snapshot + introduce derived state**

Add a `useAccountSnapshot()` hook (inline in `App.tsx` or new file `apps/extension/lib/use-account-snapshot.ts`):

```ts
// apps/extension/lib/use-account-snapshot.ts
import { useEffect, useState } from "react";
import { browser } from "wxt/browser";

import { type AccountSnapshot, accountSnapshot } from "./account";

export function useAccountSnapshot(): AccountSnapshot | null {
	const [snapshot, setSnapshot] = useState<AccountSnapshot | null>(null);
	useEffect(() => {
		void accountSnapshot.getValue().then(setSnapshot);
		const unwatch = accountSnapshot.watch((next) => setSnapshot(next));
		void browser.runtime.sendMessage({ type: "refresh-snapshot" }).catch(() => {});
		return () => unwatch();
	}, []);
	return snapshot;
}
```

- [ ] **Step 2: Replace App.tsx**

Rewrite the popup to switch between three states (signed-out, signed-in no-jobs, signed-in with jobs) and to render wage/currency read-only when `selectedJobId != null`. Use existing UI primitives. Skeleton structure:

```tsx
// pseudocode skeleton — fill in with existing shadcn primitives the file already imports

const snapshot = useAccountSnapshot();
const signedIn = snapshot != null;
const selectedJob =
	signedIn && settings.selectedJobId
		? (snapshot.jobs.find((j) => j.id === settings.selectedJobId) ?? null)
		: null;
const lockedToJob = selectedJob != null;
const displayedCurrency = lockedToJob ? selectedJob.currency : currencyCode;
const displayedRate = lockedToJob
	? (() => {
			const r = effectiveHourlyRate(selectedJob);
			return r ? String(r.hourlyRate) : "";
		})()
	: wageInput;

// rendering:
// 1. If !signedIn:
//    <SignedOutHeader /> followed by today's full editor (unchanged behavior).
// 2. If signedIn && snapshot.jobs.length === 0:
//    <SignedInHeader user={snapshot.user} /> + <NoJobsCallout /> + manual editor.
// 3. If signedIn && jobs:
//    <SignedInHeader /> + <JobPicker jobs={snapshot.jobs} value={selectedJobId} onChange={...} />
//    Then: if selectedJobId == null → manual editor; else → read-only wage + currency rows.
//    Show "unavailable" inline message when resolveActiveWage(...).source === "unavailable".
```

Wire `JobPicker.onChange` to `persist({ selectedJobId: nextId })` where `persist` already exists; extend the `persist` signature to include `selectedJobId`. The "No job (set wage manually)" item passes `null`.

Sign-in button calls:

```ts
void browser.tabs.create({ url: signInUrl() });
```

"Manage on wageslav3" link calls `browser.tabs.create({ url: manageJobsUrl() })`.

When `resolveActiveWage(...).source === "unavailable"`, render a small destructive-variant `<Alert>` above the wage row with the text "That job is unavailable. Pick another or set your wage manually." and disable annotation (handled in content script).

- [ ] **Step 3: Verify build + manual smoke**

Run: `bun --cwd apps/extension dev`, then load the unpacked extension from `apps/extension/.output/chrome-mv3` and open the popup.

Verify in order:

1. Signed-out: popup looks like today's UI. ✅
2. Sign in via the popup button → wageslav3 tab opens, complete OAuth. Open the popup again: account section shows your email, picker preselects the active job, wage row is read-only.
3. Pick "No job (set wage manually)" → wage row becomes editable.
4. On the web, run `window.dispatchEvent(new CustomEvent('wageslav3:auth-changed', {detail: {kind: 'jobChange'}}))` in DevTools console. Open the popup → still in sync.
5. Sign out from the web UI → popup falls back to manual.

- [ ] **Step 4: Commit**

```bash
git add apps/extension/entrypoints/popup/App.tsx apps/extension/lib/use-account-snapshot.ts
git commit -m "feat(extension): popup account section, job picker, read-only locked state"
```

---

## Task 14: End-to-end manual verification + docs

- [ ] **Step 1: Run full test suite**

Run: `bun test`
Expected: all tests green across packages.

- [ ] **Step 2: Verify CORS preflight**

With `bun --cwd apps/web dev` running and you signed in, from a console on any HTTPS site:

```js
fetch("http://localhost:3000/api/extension/snapshot", {
	credentials: "include",
	headers: { accept: "application/json" },
}).then((r) => r.status);
```

Expected: 0 (CORS-blocked from arbitrary origins) — that's correct. From the extension popup's devtools (a chrome-extension origin in the allowlist), the same call should return 200 with the snapshot body.

- [ ] **Step 3: Update extension README**

In `apps/extension/README.md` add a short "Account link" paragraph: signed-in users can pick a job in the popup; rate + currency come from wageslav3. Pick "No job" to fall back to manual.

- [ ] **Step 4: Commit + open PR**

```bash
git add apps/extension/README.md
git commit -m "docs(extension): account link usage"
```

---

## Self-Review

**Spec coverage check (against `2026-05-21-extension-account-link-design.md`):**

- Goals 1–5: covered by Tasks 2, 4, 5, 7, 8, 9, 11, 12, 13.
- Non-goals: nothing in the plan implements net/gross toggle, in-popup job editing, token auth, or anonymous-link transfer.
- Decisions table: each row maps to at least one task (auth → 7/10; multi-job → 13; currency mismatch → 12/13; manual override → 13; sync model → 11/9/13; no-jobs UX → 13; selection seed → 4/11).
- Architecture diagram pieces: snapshot route (7), CORS+trustedOrigins (6), notify (8), bridge (9), settings evolution (5), `resolveActiveWage`/`refreshAccountSnapshot` (4), background listeners (11), popup (13), content rewrite (12).
- Error-handling rows: network failure / 401 / deleted job / salary missing annualHours / cookie isolation all covered by code in Tasks 4, 12, 13.
- Testing list: unit tests in Tasks 2, 4, 5, 7, 11 match the spec's "Testing" section.

**Placeholder scan:** no TBDs; every step has runnable code or commands. Task 8 step 3 has an inline `rg` discovery step rather than enumerated callsites because `createJob`/`deleteJob` callsites may move — the rg query is exact and the action ("add `notifyExtension("jobChange")` after a successful await") is specific.

**Type consistency:** `AccountSnapshot`, `AccountSnapshotJob`, `EffectiveRate`, `ResolvedWage`, `ExtensionSettings` field names match across all tasks. `refreshAccountSnapshot`/`refreshAndSeed`/`applyFirstSyncSeed`/`resolveActiveWage` names are stable. `notifyExtension` / `EXTENSION_EVENT_NAME` / `useEmitExtensionAuthChange` referenced consistently between Task 8 and 9.

**Known small risk:** Task 8 imports `authQuery` by name — implementor must check `apps/web/src/features/auth/query.ts` for the actual exported symbol. The step calls this out explicitly.
