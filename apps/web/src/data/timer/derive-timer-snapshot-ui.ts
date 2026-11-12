import { findSelectedJob } from "~/features/timer/store/slices/job-slice";
import {
	DEFAULT_HOME_COUNTRY,
	DEFAULT_HOURLY_WAGE,
} from "~/features/timer/store/slices/preferences-slice";
import { getHomeCountry, HOME_COUNTRIES } from "~/lib/currency-meta";

import type { TimerSnapshot, TimerSnapshotJob } from "./get-timer-snapshot";

/** Header/timer UI fields derived from a loader snapshot (SSR-safe, serializable). */
export interface TimerSnapshotUi {
	jobs: TimerSnapshotJob[];
	selectedJobId: string | null;
	selectedJob: TimerSnapshotJob | null;
	usesManualWage: boolean;
	hourlyWage: string;
	homeCountryCode: string;
	earningsCurrency: string;
	countryPickerLocked: boolean;
}

/** Same selection rule as `createTimerStore` — live session job, else active job, else manual. */
export function resolveSelectedJobId(snapshot: TimerSnapshot): string | null {
	if (!snapshot.signedIn) {
		return null;
	}

	return snapshot.liveSession?.jobId ?? snapshot.activeJob?.id ?? null;
}

/**
 * Pure view-model for homepage header controls during SSR / pre-hydration.
 * Mirrors store selectors without reading Zustand (which is not hydrated yet).
 */
export function deriveTimerSnapshotUi(
	snapshot: TimerSnapshot
): TimerSnapshotUi {
	if (!snapshot.signedIn) {
		const homeCountry = HOME_COUNTRIES[DEFAULT_HOME_COUNTRY];

		return {
			jobs: [],
			selectedJobId: null,
			selectedJob: null,
			usesManualWage: true,
			hourlyWage: DEFAULT_HOURLY_WAGE,
			homeCountryCode: DEFAULT_HOME_COUNTRY,
			earningsCurrency: homeCountry.currency,
			countryPickerLocked: false,
		};
	}

	const selectedJobId = resolveSelectedJobId(snapshot);
	const selectedJob = findSelectedJob(snapshot.jobs, selectedJobId);
	const usesManualWage = selectedJobId === null;
	const hourlyWage = snapshot.preferences?.hourlyWage ?? DEFAULT_HOURLY_WAGE;

	const homeCountryCode =
		snapshot.preferences?.homeCountryCode ?? DEFAULT_HOME_COUNTRY;

	const homeCountry =
		getHomeCountry(homeCountryCode) ?? HOME_COUNTRIES[DEFAULT_HOME_COUNTRY];

	let earningsCurrency: string;

	if (snapshot.liveSession) {
		earningsCurrency = snapshot.liveSession.currencySnapshot;
	} else if (selectedJob) {
		earningsCurrency = selectedJob.currency;
	} else {
		earningsCurrency = homeCountry.currency;
	}

	const countryPickerLocked = snapshot.liveSession !== null || !usesManualWage;

	return {
		jobs: snapshot.jobs,
		selectedJobId,
		selectedJob,
		usesManualWage,
		hourlyWage,
		homeCountryCode,
		earningsCurrency,
		countryPickerLocked,
	};
}
