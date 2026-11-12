import type {
	PreferencesSlice,
	TimerPersistence,
	TimerSliceCreator,
} from "../types";

/** Kept identical to the legacy timer so existing localStorage carries over. */
export const PREFERENCES_STORAGE_KEY = "wagesav3.timer.preferences";
export const DEFAULT_HOURLY_WAGE = "25";
export const DEFAULT_HOME_COUNTRY = "US";
export const MAX_COMPARISON_COUNTRIES = 3;

interface StoredPreferences {
	hourlyWage?: unknown;
	homeCountry?: unknown;
	comparisonCountryCodes?: unknown;
}

/** Persist the whole preferences blob so callers can't forget a field. */
function writePreferences(prefs: {
	hourlyWage: string;
	homeCountry: string;
	comparisonCountryCodes: string[];
}) {
	if (typeof window === "undefined") {
		return;
	}

	window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
}

export function createPreferencesSlice(
	persistence: TimerPersistence
): TimerSliceCreator<PreferencesSlice> {
	return (set, get) => {
		// Signed-in users persist server-side (the adapter exposes `savePreferences`);
		// everyone else falls back to localStorage. Server writes are fire-and-forget:
		// the optimistic store update already reflects the change locally.
		const persist = () => {
			if (!get().hasLoadedPreferences) {
				return;
			}

			if (persistence.savePreferences) {
				void persistence
					.savePreferences({
						hourlyWage: get().hourlyWage,
						homeCountryCode: get().homeCountryCode,
						comparisonCountryCodes: get().comparisonCountryCodes,
					})
					.catch(() => {
						// Network failure — local state stays correct; a later change retries.
					});

				return;
			}

			writePreferences({
				hourlyWage: get().hourlyWage,
				homeCountry: get().homeCountryCode,
				comparisonCountryCodes: get().comparisonCountryCodes,
			});
		};

		return {
			hourlyWage: DEFAULT_HOURLY_WAGE,
			homeCountryCode: DEFAULT_HOME_COUNTRY,
			comparisonCountryCodes: [],
			hasLoadedPreferences: false,

			setHourlyWage: (value) => {
				set({ hourlyWage: value });
				persist();
			},

			setHomeCountryCode: (code) => {
				// Home-country invariant: a country can't be both home and a comparison.
				set({
					homeCountryCode: code,
					comparisonCountryCodes: get().comparisonCountryCodes.filter(
						(c) => c !== code
					),
				});
				persist();
			},

			addComparisonCountry: (code) => {
				const current = get().comparisonCountryCodes;

				if (
					current.includes(code) ||
					code === get().homeCountryCode ||
					current.length >= MAX_COMPARISON_COUNTRIES
				) {
					return;
				}

				set({ comparisonCountryCodes: [...current, code] });
				persist();
			},

			removeComparisonCountry: (code) => {
				set({
					comparisonCountryCodes: get().comparisonCountryCodes.filter(
						(c) => c !== code
					),
				});
				persist();
			},

			loadPreferencesFromStorage: () => {
				if (typeof window === "undefined") {
					set({ hasLoadedPreferences: true });

					return;
				}

				const saved = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);

				if (saved) {
					try {
						// SAFETY: Untrusted localStorage JSON; each field is narrowed before use below.
						const prefs = JSON.parse(saved) as StoredPreferences;
						const next: Partial<PreferencesSlice> = {};

						if (typeof prefs.hourlyWage === "string") {
							next.hourlyWage = prefs.hourlyWage;
						}

						if (typeof prefs.homeCountry === "string") {
							next.homeCountryCode = prefs.homeCountry;
						}

						if (
							Array.isArray(prefs.comparisonCountryCodes) &&
							prefs.comparisonCountryCodes.every((c) => typeof c === "string")
						) {
							next.comparisonCountryCodes = prefs.comparisonCountryCodes;
						}

						set(next);
					} catch {
						window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
					}
				}

				set({ hasLoadedPreferences: true });

				// Signed-in users with no server row yet (preferences arrived `null` in
				// the snapshot): migrate any legacy localStorage prefs and establish a
				// row so subsequent loads render server-side with no layout shift.
				if (persistence.savePreferences) {
					persist();
				}
			},
		};
	};
}
