import { describe, expect, it } from "vitest";

import {
	deriveTimerSnapshotUi,
	resolveSelectedJobId,
} from "./derive-timer-snapshot-ui";
import type { TimerSnapshot, TimerSnapshotJob } from "./get-timer-snapshot";

const hourlyJob: TimerSnapshotJob = {
	id: "job-1",
	name: "Contract",
	wageType: "HOURLY",
	hourlyRateMinor: 5000,
	annualSalaryMinor: null,
	annualHours: null,
	currency: "EUR",
	countryCode: "DE",
	isActive: true,
	notes: null,
};

const inactiveJob: TimerSnapshotJob = {
	...hourlyJob,
	id: "job-2",
	name: "Side gig",
	isActive: false,
};

function signedInSnapshot(
	overrides: Partial<TimerSnapshot> = {}
): TimerSnapshot {
	return {
		signedIn: true,
		jobs: [hourlyJob],
		activeJob: hourlyJob,
		liveSession: null,
		preferences: {
			hourlyWage: "40",
			homeCountryCode: "US",
			comparisonCountryCodes: ["TH"],
		},
		ssrComparisons: [],
		...overrides,
	};
}

describe(resolveSelectedJobId, () => {
	it("prefers the live session job", () => {
		const snapshot = signedInSnapshot({
			liveSession: {
				id: "sess-1",
				jobId: "job-2",
				startedAt: 0,
				wageTypeSnapshot: "HOURLY",
				hourlyRateMinorSnapshot: 1000,
				currencySnapshot: "USD",
				homeCountrySnapshot: "US",
				breaks: [],
			},
			jobs: [hourlyJob, inactiveJob],
			activeJob: hourlyJob,
		});

		expect(resolveSelectedJobId(snapshot)).toBe("job-2");
	});

	it("falls back to the active job when there is no session", () => {
		expect(resolveSelectedJobId(signedInSnapshot())).toBe("job-1");
	});

	it("returns null for manual wage when nothing is active", () => {
		const snapshot = signedInSnapshot({
			jobs: [{ ...hourlyJob, isActive: false }],
			activeJob: null,
		});

		expect(resolveSelectedJobId(snapshot)).toBeNull();
	});
});

describe(deriveTimerSnapshotUi, () => {
	it("uses job currency and locks the country picker when a job is selected", () => {
		const ui = deriveTimerSnapshotUi(signedInSnapshot());

		expect(ui.selectedJob?.name).toBe("Contract");
		expect(ui.usesManualWage).toBe(false);
		expect(ui.hourlyWage).toBe("40");
		expect(ui.earningsCurrency).toBe("EUR");
		expect(ui.countryPickerLocked).toBe(true);
	});

	it("uses session currency when a live session exists", () => {
		const ui = deriveTimerSnapshotUi(
			signedInSnapshot({
				liveSession: {
					id: "sess-1",
					jobId: "job-1",
					startedAt: 0,
					wageTypeSnapshot: "HOURLY",
					hourlyRateMinorSnapshot: 5000,
					currencySnapshot: "GBP",
					homeCountrySnapshot: "GB",
					breaks: [],
				},
			})
		);

		expect(ui.earningsCurrency).toBe("GBP");
		expect(ui.countryPickerLocked).toBe(true);
	});

	it("exposes manual wage defaults for anonymous visitors", () => {
		const ui = deriveTimerSnapshotUi({
			signedIn: false,
			jobs: [],
			activeJob: null,
			liveSession: null,
			preferences: null,
			ssrComparisons: [],
		});

		expect(ui.usesManualWage).toBe(true);
		expect(ui.hourlyWage).toBe("25");
		expect(ui.earningsCurrency).toBe("USD");
		expect(ui.countryPickerLocked).toBe(false);
	});
});
