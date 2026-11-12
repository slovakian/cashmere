import { useMemo } from "react";

import { deriveTimerSnapshotUi } from "~/data/timer/derive-timer-snapshot-ui";
import type { TimerSnapshotUi } from "~/data/timer/derive-timer-snapshot-ui";
import type { TimerSnapshot } from "~/data/timer/get-timer-snapshot";
import { useHydrated } from "~/hooks/use-hydrated";
import type { CurrencyCountry } from "~/lib/currency-meta";
import {
	countryForCurrency,
	getHomeCountry,
	HOME_COUNTRIES,
} from "~/lib/currency-meta";

import {
	useCountryPickerLocked,
	useEarningsCurrency,
	useHomeCountry,
	useSelectedJob,
	useTimerField,
	useUsesManualWage,
} from "./store/selectors";
import { DEFAULT_HOME_COUNTRY } from "./store/slices/preferences-slice";

export type TimerHeaderUi = TimerSnapshotUi & {
	homeCountry: CurrencyCountry;
	lockedCurrencyCountry: CurrencyCountry;
};

function snapshotHeaderUi(snapshot: TimerSnapshot): TimerHeaderUi {
	const ui = deriveTimerSnapshotUi(snapshot);

	const homeCountry =
		getHomeCountry(ui.homeCountryCode) ?? HOME_COUNTRIES[DEFAULT_HOME_COUNTRY];

	const lockedCurrencyCountry =
		countryForCurrency(ui.earningsCurrency) ??
		HOME_COUNTRIES[DEFAULT_HOME_COUNTRY];

	return {
		...ui,
		homeCountry,
		lockedCurrencyCountry,
	};
}

/**
 * Homepage header fields: loader snapshot for signed-in users until hydration,
 * then the live Zustand store.
 */
export function useTimerHeaderUi(snapshot: TimerSnapshot): TimerHeaderUi {
	const hydrated = useHydrated();
	const useLoaderSnapshot = snapshot.signedIn && !hydrated;

	const snapshotUi = useMemo(() => snapshotHeaderUi(snapshot), [snapshot]);

	const jobs = useTimerField.jobs();
	const selectedJobId = useTimerField.selectedJobId();
	const selectedJob = useSelectedJob();
	const usesManualWage = useUsesManualWage();
	const hourlyWage = useTimerField.hourlyWage();
	const homeCountryCode = useTimerField.homeCountryCode();
	const homeCountry = useHomeCountry();
	const earningsCurrency = useEarningsCurrency();
	const countryPickerLocked = useCountryPickerLocked();

	const lockedCurrencyCountry =
		countryForCurrency(earningsCurrency) ??
		HOME_COUNTRIES[DEFAULT_HOME_COUNTRY];

	const storeUi = useMemo(
		(): TimerHeaderUi => ({
			jobs,
			selectedJobId,
			selectedJob,
			usesManualWage,
			hourlyWage,
			homeCountryCode,
			earningsCurrency,
			countryPickerLocked,
			homeCountry,
			lockedCurrencyCountry,
		}),
		[
			jobs,
			selectedJobId,
			selectedJob,
			usesManualWage,
			hourlyWage,
			homeCountryCode,
			earningsCurrency,
			countryPickerLocked,
			homeCountry,
			lockedCurrencyCountry,
		]
	);

	return useLoaderSnapshot ? snapshotUi : storeUi;
}
