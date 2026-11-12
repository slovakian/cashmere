import { computeComparisons } from "~/features/timer/lib/compute-comparisons";
import type { Comparison } from "~/features/timer/lib/compute-comparisons";

import type { TimerSnapshotPreferences } from "./get-timer-snapshot";

/**
 * Comparison rows for the homepage SSR pass. Uses earnings=0 so the server HTML
 * does not depend on client clock/session timing (multipliers still render).
 */
export function buildSsrComparisons(
	preferences: TimerSnapshotPreferences | null
): Comparison[] {
	if (!preferences || preferences.comparisonCountryCodes.length === 0) {
		return [];
	}

	return computeComparisons(
		preferences.homeCountryCode,
		preferences.comparisonCountryCodes,
		0
	);
}
