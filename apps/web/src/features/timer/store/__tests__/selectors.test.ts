import { describe, expect, it } from "vitest";

import { createTimerStore } from "../create-timer-store";
import {
	selectBillableMs,
	selectCountryPickerLocked,
	selectEarnings,
	selectEarningsCurrency,
	selectIsOnBreak,
	selectIsRunning,
	selectTotalBreakMs,
} from "../selectors";
import { mockPersistence } from "./test-utils";

const HOUR = 3_600_000;

function storeWith() {
	return createTimerStore({ persistence: mockPersistence() });
}

const wage = {
	wageType: "HOURLY" as const,
	hourlyRateMinor: 2500, // $25.00/hr
	currency: "USD",
};

describe("derived selectors", () => {
	it("billable = session elapsed when there are no breaks", () => {
		const store = storeWith();
		store.setState({
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: null,
				wage,
			},
			now: HOUR,
		});

		expect(selectIsRunning(store.getState())).toBe(true);
		expect(selectBillableMs(store.getState())).toBe(HOUR);
		expect(selectEarnings(store.getState())).toBeCloseTo(25, 5);
	});

	it("subtracts closed and open break time from billable", () => {
		const store = storeWith();
		store.setState({
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: null,
				wage,
			},
			breaks: [
				{ id: "b1", persisted: false, startedAt: 0, endedAt: 600_000 },
				{ id: "b2", persisted: false, startedAt: 3_000_000, endedAt: null },
			],
			now: HOUR,
		});

		// 10 min closed + 10 min still-open = 20 min of breaks.
		expect(selectTotalBreakMs(store.getState())).toBe(1_200_000);
		expect(selectIsOnBreak(store.getState())).toBe(true);
		expect(selectBillableMs(store.getState())).toBe(HOUR - 1_200_000);
		expect(selectEarnings(store.getState())).toBeCloseTo(25 * (40 / 60), 5);
	});

	it("a finished session freezes at endedAt and ignores the clock", () => {
		const store = storeWith();
		store.setState({
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: 1_800_000, // 30 min
				wage,
			},
			now: HOUR, // clock moved past the end — must be ignored
		});

		expect(selectIsRunning(store.getState())).toBe(false);
		expect(selectBillableMs(store.getState())).toBe(1_800_000);
		expect(selectEarnings(store.getState())).toBeCloseTo(12.5, 5);
	});

	it("reports zero with no session", () => {
		const store = storeWith();
		expect(selectBillableMs(store.getState())).toBe(0);
		expect(selectEarnings(store.getState())).toBe(0);
		expect(selectIsRunning(store.getState())).toBe(false);
	});
});

const euroJob = {
	id: "job-eur",
	name: "EU client",
	wageType: "HOURLY" as const,
	hourlyRateMinor: 5000,
	annualSalaryMinor: null,
	annualHours: null,
	currency: "EUR",
	countryCode: null,
	isActive: true,
	notes: null,
};

describe("selectEarningsCurrency", () => {
	it("prefers the frozen session wage over job and home country", () => {
		const store = storeWith();
		store.setState({
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: null,
				wage: { wageType: "HOURLY", hourlyRateMinor: 100, currency: "JPY" },
			},
			selectedJobId: euroJob.id,
			jobs: [euroJob],
			homeCountryCode: "US",
		});
		expect(selectEarningsCurrency(store.getState())).toBe("JPY");
	});

	it("uses the selected job when there is no session", () => {
		const store = storeWith();
		store.setState({
			selectedJobId: euroJob.id,
			jobs: [euroJob],
			homeCountryCode: "US",
		});
		expect(selectEarningsCurrency(store.getState())).toBe("EUR");
	});

	it("uses home country currency for manual wage", () => {
		const store = storeWith();
		store.setState({
			selectedJobId: null,
			jobs: [euroJob],
			homeCountryCode: "TH",
		});
		expect(selectEarningsCurrency(store.getState())).toBe("THB");
	});
});

describe("selectCountryPickerLocked", () => {
	it("locks when a session exists", () => {
		const store = storeWith();
		store.setState({
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: null,
				wage,
			},
			selectedJobId: null,
		});
		expect(selectCountryPickerLocked(store.getState())).toBe(true);
	});

	it("locks when a job is selected", () => {
		const store = storeWith();
		store.setState({
			selectedJobId: euroJob.id,
			jobs: [euroJob],
		});
		expect(selectCountryPickerLocked(store.getState())).toBe(true);
	});

	it("unlocks for manual wage with no session", () => {
		const store = storeWith();
		store.setState({
			selectedJobId: null,
			jobs: [euroJob],
		});
		expect(selectCountryPickerLocked(store.getState())).toBe(false);
	});
});
