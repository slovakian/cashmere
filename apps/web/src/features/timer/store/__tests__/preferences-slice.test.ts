import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTimerStore } from "../create-timer-store";
import { selectComparisons } from "../selectors";
import {
	MAX_COMPARISON_COUNTRIES,
	PREFERENCES_STORAGE_KEY,
} from "../slices/preferences-slice";
import type { TimerPersistence } from "../types";
import { mockPersistence } from "./test-utils";

type SavePreferences = NonNullable<TimerPersistence["savePreferences"]>;

function fakeLocalStorage() {
	const map = new Map<string, string>();

	return {
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v),
		removeItem: (k: string) => void map.delete(k),
		clear: () => {
			map.clear();
		},
	};
}

let storage: ReturnType<typeof fakeLocalStorage>;

beforeEach(() => {
	storage = fakeLocalStorage();
	vi.stubGlobal("window", { localStorage: storage });
});

afterEach(() => {
	vi.unstubAllGlobals();
});

function loadedStore() {
	const store = createTimerStore({ persistence: mockPersistence() });
	store.getState().loadPreferencesFromStorage();

	return store;
}

describe("addComparisonCountry", () => {
	it("appends a comparison country and persists it", () => {
		const store = loadedStore();
		store.getState().addComparisonCountry("TH");
		expect(store.getState().comparisonCountryCodes).toEqual(["TH"]);

		const saved = JSON.parse(storage.getItem(PREFERENCES_STORAGE_KEY)!);
		expect(saved.comparisonCountryCodes).toEqual(["TH"]);
	});

	it("dedupes an already-pinned country", () => {
		const store = loadedStore();
		store.getState().addComparisonCountry("TH");
		store.getState().addComparisonCountry("TH");
		expect(store.getState().comparisonCountryCodes).toEqual(["TH"]);
	});

	it("refuses to add the home country", () => {
		const store = loadedStore();
		store.setState({ homeCountryCode: "US" });
		store.getState().addComparisonCountry("US");
		expect(store.getState().comparisonCountryCodes).toEqual([]);
	});

	it("respects the cap", () => {
		const store = loadedStore();

		for (const code of ["TH", "JP", "DE", "IN"]) {
			store.getState().addComparisonCountry(code);
		}

		expect(store.getState().comparisonCountryCodes).toHaveLength(
			MAX_COMPARISON_COUNTRIES
		);
		expect(store.getState().comparisonCountryCodes).toEqual(["TH", "JP", "DE"]);
	});
});

describe("removeComparisonCountry", () => {
	it("removes and persists", () => {
		const store = loadedStore();
		store.getState().addComparisonCountry("TH");
		store.getState().addComparisonCountry("JP");
		store.getState().removeComparisonCountry("TH");
		expect(store.getState().comparisonCountryCodes).toEqual(["JP"]);

		const saved = JSON.parse(storage.getItem(PREFERENCES_STORAGE_KEY)!);
		expect(saved.comparisonCountryCodes).toEqual(["JP"]);
	});
});

describe("setHomeCountryCode", () => {
	it("evicts a comparison that matches the new home country", () => {
		const store = loadedStore();
		store.getState().addComparisonCountry("TH");
		store.getState().addComparisonCountry("JP");
		store.getState().setHomeCountryCode("TH");
		expect(store.getState().homeCountryCode).toBe("TH");
		expect(store.getState().comparisonCountryCodes).toEqual(["JP"]);
	});
});

describe("loadPreferencesFromStorage", () => {
	it("round-trips comparison codes through localStorage", () => {
		storage.setItem(
			PREFERENCES_STORAGE_KEY,
			JSON.stringify({
				hourlyWage: "30",
				homeCountry: "GB",
				comparisonCountryCodes: ["TH", "JP"],
			})
		);
		const store = loadedStore();
		expect(store.getState().hourlyWage).toBe("30");
		expect(store.getState().homeCountryCode).toBe("GB");
		expect(store.getState().comparisonCountryCodes).toEqual(["TH", "JP"]);
	});

	it("is backward-compatible with blobs lacking the key", () => {
		storage.setItem(
			PREFERENCES_STORAGE_KEY,
			JSON.stringify({ hourlyWage: "30", homeCountry: "GB" })
		);
		const store = loadedStore();
		expect(store.getState().comparisonCountryCodes).toEqual([]);
	});

	it("ignores a non-array comparison value", () => {
		storage.setItem(
			PREFERENCES_STORAGE_KEY,
			JSON.stringify({ comparisonCountryCodes: "TH" })
		);
		const store = loadedStore();
		expect(store.getState().comparisonCountryCodes).toEqual([]);
	});
});

describe("server-backed preferences (signed-in)", () => {
	it("routes writes to savePreferences instead of localStorage", () => {
		const savePreferences = vi.fn<SavePreferences>(async () => {});

		const store = createTimerStore({
			persistence: mockPersistence({ savePreferences }),
		});

		// Seed as a signed-in user would (createTimerStore does this from the snapshot).
		store.setState({ hasLoadedPreferences: true });

		store.getState().addComparisonCountry("TH");

		expect(savePreferences).toHaveBeenCalledWith({
			hourlyWage: "25",
			homeCountryCode: "US",
			comparisonCountryCodes: ["TH"],
		});
		// Nothing leaked to localStorage on the server-backed path.
		expect(storage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull();
	});

	it("migrates legacy localStorage prefs to the server on load", () => {
		const savePreferences = vi.fn<SavePreferences>(async () => {});
		storage.setItem(
			PREFERENCES_STORAGE_KEY,
			JSON.stringify({
				hourlyWage: "40",
				homeCountry: "GB",
				comparisonCountryCodes: ["JP"],
			})
		);

		const store = createTimerStore({
			persistence: mockPersistence({ savePreferences }),
		});

		store.getState().loadPreferencesFromStorage();

		expect(store.getState().comparisonCountryCodes).toEqual(["JP"]);
		expect(savePreferences).toHaveBeenCalledWith({
			hourlyWage: "40",
			homeCountryCode: "GB",
			comparisonCountryCodes: ["JP"],
		});
	});
});

describe(selectComparisons, () => {
	it("filters out codes with no PPP/FX data", () => {
		const store = loadedStore();
		store.setState({
			homeCountryCode: "US",
			comparisonCountryCodes: ["TH", "ZZ"],
		});
		const comparisons = selectComparisons(store.getState());
		expect(comparisons.map((c) => c.code)).toEqual(["TH"]);
		expect(comparisons[0].flag).toBe("🇹🇭");
	});

	it("recomputes feels-like with current earnings", () => {
		const store = loadedStore();
		store.setState({
			homeCountryCode: "US",
			comparisonCountryCodes: ["TH"],
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: 3_600_000,
				wage: { wageType: "HOURLY", hourlyRateMinor: 4000, currency: "USD" },
			},
			now: 3_600_000,
		});
		const [th] = selectComparisons(store.getState());
		// $40 earned, US → TH multiplier ≈ 2.67 → ≈ $107
		expect(th.result.fromAmount).toBeCloseTo(40, 5);
		expect(th.result.equivalentInHomeCurrency).toBeGreaterThan(100);
	});

	it("keeps growing as the clock advances (no freeze on a live session)", () => {
		const store = loadedStore();
		store.setState({
			homeCountryCode: "US",
			comparisonCountryCodes: ["TH"],
			session: {
				id: "s",
				persisted: false,
				startedAt: 0,
				endedAt: null, // live session — earnings track `now`
				wage: { wageType: "HOURLY", hourlyRateMinor: 2500, currency: "USD" },
			},
			now: 1_000_000,
		});

		const first = selectComparisons(store.getState())[0].result
			.equivalentInHomeCurrency;

		store.setState({ now: 2_000_000 });

		const second = selectComparisons(store.getState())[0].result
			.equivalentInHomeCurrency;

		expect(first).toBeGreaterThan(0);
		expect(second).toBeGreaterThan(first);
	});
});
