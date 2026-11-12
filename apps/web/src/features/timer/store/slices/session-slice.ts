import { getHomeCountry, HOME_COUNTRIES } from "~/lib/currency-meta";

import type {
	SessionSlice,
	TimerPersistence,
	TimerSliceCreator,
	TimerStore,
	WageSnapshot,
} from "../types";
import { findSelectedJob } from "./job-slice";
import { DEFAULT_HOME_COUNTRY } from "./preferences-slice";

/** Most currencies use 2 minor digits; good enough for a motivational tool. */
const MINOR_PER_MAJOR = 100;

function computeWageSnapshot(state: TimerStore): WageSnapshot {
	const job = findSelectedJob(state.jobs, state.selectedJobId);

	if (job) {
		if (job.wageType === "HOURLY" && job.hourlyRateMinor != null) {
			return {
				wageType: "HOURLY",
				hourlyRateMinor: job.hourlyRateMinor,
				currency: job.currency,
			};
		}

		if (
			job.wageType === "SALARY" &&
			job.annualSalaryMinor != null &&
			job.annualHours
		) {
			return {
				wageType: "SALARY",
				hourlyRateMinor: Math.round(job.annualSalaryMinor / job.annualHours),
				currency: job.currency,
			};
		}
	}

	const rate = Math.max(0, Number.parseFloat(state.hourlyWage) || 0);

	const country =
		getHomeCountry(state.homeCountryCode) ??
		HOME_COUNTRIES[DEFAULT_HOME_COUNTRY];

	return {
		wageType: "HOURLY",
		hourlyRateMinor: Math.round(rate * MINOR_PER_MAJOR),
		currency: country.currency,
	};
}

export function createSessionSlice(
	persistence: TimerPersistence
): TimerSliceCreator<SessionSlice> {
	return (set, get) => ({
		session: null,

		startSession: async () => {
			const current = get().session;

			if (current && current.endedAt === null) {
				return;
			}

			const startedAt = Date.now();
			const wage = computeWageSnapshot(get());

			set({
				session: {
					id: `local-${startedAt}`,
					persisted: false,
					startedAt,
					endedAt: null,
					wage,
				},
				breaks: [],
			});

			try {
				const persisted = await persistence.createSession();

				if (persisted) {
					set({
						session: {
							id: persisted.id,
							persisted: true,
							startedAt: persisted.startedAt,
							endedAt: null,
							wage: persisted.wage,
						},
					});
				}
			} catch {
				// Persistence failed — keep the in-memory session running so the
				// timer stays usable. A later iteration can surface a retry.
			}
		},

		endSession: async () => {
			const { session } = get();

			if (!session || session.endedAt !== null) {
				return;
			}

			const endedAt = Date.now();
			set((state) => ({
				session: state.session ? { ...state.session, endedAt } : state.session,
				breaks: state.breaks.map((b) =>
					b.endedAt === null ? { ...b, endedAt } : b
				),
			}));

			if (session.persisted) {
				try {
					await persistence.endSession(session.id);
				} catch {
					// Local state already reflects the end; ignore network failure.
				}
			}
		},

		resetSession: async () => {
			const { session } = get();

			if (session && session.endedAt === null) {
				await get().endSession();
			}

			set({ session: null, breaks: [] });
		},
	});
}
