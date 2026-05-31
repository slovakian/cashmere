import { createServerFn } from "@tanstack/react-start";
import { createPrismaClient } from "@wageslav3/db";
import type { CountryCode } from "@wageslav3/schemas";
import { optionalAuthMiddleware } from "~/data/middleware/optional";

export type TimerSnapshotJob = {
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
};

export type TimerSnapshotBreak = {
	id: string;
	startedAt: number;
	endedAt: number | null;
};

export type TimerSnapshotSession = {
	id: string;
	jobId: string;
	startedAt: number;
	wageTypeSnapshot: "HOURLY" | "SALARY";
	hourlyRateMinorSnapshot: number;
	currencySnapshot: string;
	homeCountrySnapshot: string | null;
	breaks: TimerSnapshotBreak[];
};

export type TimerSnapshot = {
	signedIn: boolean;
	jobs: TimerSnapshotJob[];
	activeJob: TimerSnapshotJob | null;
	liveSession: TimerSnapshotSession | null;
};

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
			return { signedIn: false, jobs: [], activeJob: null, liveSession: null };
		}

		const prisma = createPrismaClient();

		const [jobs, session] = await Promise.all([
			prisma.job.findMany({
				where: { userId },
				orderBy: [{ isActive: "desc" }, { name: "asc" }],
			}),
			prisma.workSession.findFirst({
				where: { userId, endedAt: null },
				orderBy: { startedAt: "desc" },
				include: { breaks: { orderBy: { startedAt: "asc" } } },
			}),
		]);

		const mappedJobs = jobs.map((job) => ({
			id: job.id,
			name: job.name,
			wageType: job.wageType,
			hourlyRateMinor: job.hourlyRateMinor,
			annualSalaryMinor: job.annualSalaryMinor,
			annualHours: job.annualHours,
			currency: job.currency,
			countryCode: job.countryCode as CountryCode | null,
			isActive: job.isActive,
			notes: job.notes,
		}));

		const activeJob = mappedJobs.find((job) => job.isActive) ?? null;

		return {
			signedIn: true,
			jobs: mappedJobs,
			activeJob,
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
