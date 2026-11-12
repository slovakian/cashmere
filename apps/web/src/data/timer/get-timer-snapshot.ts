import { createServerFn } from "@tanstack/react-start";

import { createPrismaClient } from "@wagesav3/db";
import type { CountryCode } from "@wagesav3/schemas";
import { optionalAuthMiddleware } from "~/data/middleware/optional";
import type { Comparison } from "~/features/timer/lib/compute-comparisons";

import { buildSsrComparisons } from "./build-ssr-comparisons";

export interface TimerSnapshotJob {
	id: string;
	name: string;
	wageType: "HOURLY" | "SALARY";
	hourlyRateMinor: number | null;
	annualSalaryMinor: number | null;
	annualHours: number | null;
	currency: string;
	// DB column is TEXT; writes go through countryCodeEnum so the value is a valid
	// CountryCode (or null). The cast at the read boundary is the single seam.
	countryCode: CountryCode | null;
	isActive: boolean;
	notes: string | null;
}

export interface TimerSnapshotBreak {
	id: string;
	startedAt: number;
	endedAt: number | null;
}

export interface TimerSnapshotSession {
	id: string;
	jobId: string;
	startedAt: number;
	wageTypeSnapshot: "HOURLY" | "SALARY";
	hourlyRateMinorSnapshot: number;
	currencySnapshot: string;
	homeCountrySnapshot: string | null;
	breaks: TimerSnapshotBreak[];
}

export interface TimerSnapshotPreferences {
	hourlyWage: string;
	homeCountryCode: string;
	comparisonCountryCodes: string[];
}

export interface TimerSnapshot {
	signedIn: boolean;
	jobs: TimerSnapshotJob[];
	activeJob: TimerSnapshotJob | null;
	liveSession: TimerSnapshotSession | null;
	// Server-persisted timer preferences for signed-in users. `null` for anonymous
	// visitors, whose preferences live in localStorage and load after hydration.
	preferences: TimerSnapshotPreferences | null;
	/** Loader-derived rows for SSR (signed-in users with pinned countries). */
	ssrComparisons: Comparison[];
}

/** Tolerant decode of the JSON-encoded `comparisonCountryCodes` column. */
function parseComparisonCodes(raw: string): string[] {
	try {
		const parsed = JSON.parse(raw);

		if (Array.isArray(parsed) && parsed.every((c) => typeof c === "string")) {
			return parsed;
		}
	} catch {
		// Malformed JSON → fall back to no comparisons rather than throwing.
	}

	return [];
}

/**
 * Loader-callable read of everything the timer store needs to initialize:
 * the user's active Job and their currently-live WorkSession (with breaks).
 * Returns `signedIn: false` and nulls for anonymous visitors.
 */
export const getTimerSnapshot = createServerFn({ method: "GET" })
	.middleware([optionalAuthMiddleware])
	.handler(async ({ context }): Promise<TimerSnapshot> => {
		const userId = context.session?.user.id;

		if (!userId) {
			return {
				signedIn: false,
				jobs: [],
				activeJob: null,
				liveSession: null,
				preferences: null,
				ssrComparisons: [],
			};
		}

		const prisma = createPrismaClient();

		const [jobs, session, preferencesRow] = await Promise.all([
			prisma.job.findMany({
				where: { userId },
				orderBy: [{ isActive: "desc" }, { name: "asc" }],
			}),
			prisma.workSession.findFirst({
				where: { userId, endedAt: null },
				orderBy: { startedAt: "desc" },
				include: { breaks: { orderBy: { startedAt: "asc" } } },
			}),
			prisma.userPreferences.findUnique({ where: { userId } }),
		]);

		// `null` when no row exists yet — signals the store to run a one-time
		// localStorage→DB migration for users who set preferences before this
		// feature persisted them server-side.
		const preferences: TimerSnapshotPreferences | null = preferencesRow
			? {
					hourlyWage: preferencesRow.hourlyWage,
					homeCountryCode: preferencesRow.homeCountryCode,
					comparisonCountryCodes: parseComparisonCodes(
						preferencesRow.comparisonCountryCodes
					),
				}
			: null;

		const mappedJobs = jobs.map((job) => ({
			id: job.id,
			name: job.name,
			wageType: job.wageType,
			hourlyRateMinor: job.hourlyRateMinor,
			annualSalaryMinor: job.annualSalaryMinor,
			annualHours: job.annualHours,
			currency: job.currency,
			// SAFETY: `countryCode` is validated as ISO alpha-2 on job create/update.
			countryCode: job.countryCode as CountryCode | null,
			isActive: job.isActive,
			notes: job.notes,
		}));

		const activeJob = mappedJobs.find((job) => job.isActive) ?? null;

		return {
			signedIn: true,
			jobs: mappedJobs,
			activeJob,
			preferences,
			ssrComparisons: buildSsrComparisons(preferences),
			liveSession: session
				? {
						id: session.id,
						jobId: session.jobId,
						startedAt: session.startedAt.getTime(),
						wageTypeSnapshot: session.wageTypeSnapshot,
						hourlyRateMinorSnapshot: session.hourlyRateMinorSnapshot,
						currencySnapshot: session.currencySnapshot,
						homeCountrySnapshot: session.homeCountrySnapshot,
						breaks: session.breaks.map((b) => ({
							id: b.id,
							startedAt: b.startedAt.getTime(),
							endedAt: b.endedAt ? b.endedAt.getTime() : null,
						})),
					}
				: null,
		};
	});
