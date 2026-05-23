import type { PreferencesSlice, TimerSliceCreator } from "../types";

/** Kept identical to the legacy timer so existing localStorage carries over. */
export const PREFERENCES_STORAGE_KEY = "wageslav3.timer.preferences";
export const DEFAULT_HOURLY_WAGE = "25";
export const DEFAULT_HOME_COUNTRY = "US";

type StoredPreferences = {
	hourlyWage?: unknown;
	homeCountry?: unknown;
};

function writePreferences(hourlyWage: string, homeCountry: string) {
	if (typeof window === "undefined") return;
	window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({ hourlyWage, homeCountry }));
}

export const createPreferencesSlice: TimerSliceCreator<PreferencesSlice> = (set, get) => ({
	hourlyWage: DEFAULT_HOURLY_WAGE,
	homeCountryCode: DEFAULT_HOME_COUNTRY,
	hasLoadedPreferences: false,

	setHourlyWage: (value) => {
		set({ hourlyWage: value });
		if (get().hasLoadedPreferences) {
			writePreferences(value, get().homeCountryCode);
		}
	},

	setHomeCountryCode: (code) => {
		set({ homeCountryCode: code });
		if (get().hasLoadedPreferences) {
			writePreferences(get().hourlyWage, code);
		}
	},

	loadPreferencesFromStorage: () => {
		if (typeof window === "undefined") {
			set({ hasLoadedPreferences: true });
			return;
		}

		const saved = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
		if (saved) {
			try {
				const prefs = JSON.parse(saved) as StoredPreferences;
				const next: Partial<PreferencesSlice> = {};
				if (typeof prefs.hourlyWage === "string") {
					next.hourlyWage = prefs.hourlyWage;
				}
				if (typeof prefs.homeCountry === "string") {
					next.homeCountryCode = prefs.homeCountry;
				}
				set(next);
			} catch {
				window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
			}
		}

		set({ hasLoadedPreferences: true });
	},
});
