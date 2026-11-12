import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTimerStore } from "../create-timer-store";
import { PREFERENCES_STORAGE_KEY } from "../slices/preferences-slice";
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

describe("setHomeCountryCode", () => {
	it("updates home country and persists it", () => {
		const store = loadedStore();
		store.getState().setHomeCountryCode("TH");
		expect(store.getState().homeCountryCode).toBe("TH");

		const saved = JSON.parse(storage.getItem(PREFERENCES_STORAGE_KEY)!);
		expect(saved.homeCountry).toBe("TH");
	});
});

describe("loadPreferencesFromStorage", () => {
	it("round-trips wage and home country through localStorage", () => {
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
	});

	it("is backward-compatible with blobs lacking optional keys", () => {
		storage.setItem(
			PREFERENCES_STORAGE_KEY,
			JSON.stringify({ hourlyWage: "30", homeCountry: "GB" })
		);
		const store = loadedStore();
		expect(store.getState().hourlyWage).toBe("30");
		expect(store.getState().homeCountryCode).toBe("GB");
	});
});

describe("server-backed preferences (signed-in)", () => {
	it("routes writes to savePreferences instead of localStorage", () => {
		const savePreferences = vi.fn<SavePreferences>(async () => {});

		const store = createTimerStore({
			persistence: mockPersistence({ savePreferences }),
		});

		store.setState({ hasLoadedPreferences: true });
		store.getState().setHomeCountryCode("DE");

		expect(savePreferences).toHaveBeenCalledWith({
			hourlyWage: "25",
			homeCountryCode: "DE",
		});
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

		expect(store.getState().homeCountryCode).toBe("GB");
		expect(savePreferences).toHaveBeenCalledWith({
			hourlyWage: "40",
			homeCountryCode: "GB",
		});
	});
});
