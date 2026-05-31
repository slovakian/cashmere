import { useMemo } from "react";

import {
	convertFeelsLike,
	COUNTRIES,
	type Country,
	countryForCurrency,
	createMoneyFormatter,
	type FeelsLikeResult,
	flagEmoji,
	getCountry,
} from "@wageslav3/ppp";

import { noopPersistence } from "../persistence/noop-persistence";
import { useTimerStore } from "../timer-provider";
import { createTimerStore } from "./create-timer-store";
import { findSelectedJob } from "./slices/job-slice";
import { DEFAULT_HOME_COUNTRY } from "./slices/preferences-slice";
import type { TimerStore } from "./types";

const MS_PER_HOUR = 3_600_000;
const MINOR_PER_MAJOR = 100;

// --- Pure selectors (no React; unit-testable against store.getState()) ------

export function selectIsRunning(s: TimerStore): boolean {
	return s.session !== null && s.session.endedAt === null;
}

export function selectIsOnBreak(s: TimerStore): boolean {
	return s.breaks.some((b) => b.endedAt === null);
}

export function selectHasSession(s: TimerStore): boolean {
	return s.session !== null;
}

export function selectSelectedJob(s: TimerStore) {
	return findSelectedJob(s.jobs, s.selectedJobId);
}

export function selectUsesManualWage(s: TimerStore): boolean {
	return s.selectedJobId === null;
}

/**
 * ISO 4217 code used for formatting live earnings and the timer header currency label.
 * Priority: frozen session wage → selected job → preferences home country.
 */
export function selectEarningsCurrency(s: TimerStore): string {
	if (s.session) {
		return s.session.wage.currency;
	}
	const job = selectSelectedJob(s);
	if (job) {
		return job.currency;
	}
	const country = getCountry(s.homeCountryCode) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!;
	return country.currency;
}

/** When true, home country must not be edited — earnings currency is locked to job or session. */
export function selectCountryPickerLocked(s: TimerStore): boolean {
	return s.session !== null || !selectUsesManualWage(s);
}

export function selectTotalBreakMs(s: TimerStore): number {
	return s.breaks.reduce((total, b) => total + Math.max(0, (b.endedAt ?? s.now) - b.startedAt), 0);
}

export function selectBillableMs(s: TimerStore): number {
	if (!s.session) return 0;
	const elapsed = (s.session.endedAt ?? s.now) - s.session.startedAt;
	return Math.max(0, elapsed - selectTotalBreakMs(s));
}

/** Earnings in major units, using the frozen session wage snapshot. */
export function selectEarnings(s: TimerStore): number {
	const rateMinor = s.session?.wage.hourlyRateMinor ?? 0;
	return (rateMinor / MINOR_PER_MAJOR) * (selectBillableMs(s) / MS_PER_HOUR);
}

export interface Comparison {
	code: string;
	country: Country;
	flag: string;
	result: FeelsLikeResult;
}

function computeComparisons(
	homeCountryCode: string,
	comparisonCountryCodes: string[],
	earnings: number,
): Comparison[] {
	const home = getCountry(homeCountryCode) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!;
	return comparisonCountryCodes
		.map((code) => {
			const country = getCountry(code);
			if (!country) return null; // valid ISO code we simply have no PPP/FX data for
			return {
				code,
				country,
				flag: flagEmoji(code),
				result: convertFeelsLike(earnings, home, country),
			};
		})
		.filter((c): c is Comparison => c !== null);
}

/**
 * Live "feels-like" conversions for each pinned comparison country, derived from
 * current earnings. Recomputes per clock tick because it depends on
 * `selectEarnings` (which depends on `now`). Never stored.
 *
 * Allocates a fresh array per call, so don't pass it straight to `useTimerStore`
 * (the changing snapshot would loop `useSyncExternalStore`). `useComparisons`
 * memoizes over the stable primitive inputs instead.
 */
export function selectComparisons(s: TimerStore): Comparison[] {
	return computeComparisons(s.homeCountryCode, s.comparisonCountryCodes, selectEarnings(s));
}

// --- Auto-generated raw-state selectors ------------------------------------

/**
 * Zustand "auto-generating selectors" pattern, adapted for the context-bound
 * `useTimerStore`. One hook per top-level store key — e.g.
 * `useTimerField.hourlyWage()`, `useTimerField.startSession()`.
 */
function createSelectors() {
	const keys = Object.keys(
		createTimerStore({ persistence: noopPersistence }).getState(),
	) as (keyof TimerStore)[];

	const use: Record<string, () => unknown> = {};
	for (const key of keys) {
		use[key] = () => useTimerStore((s) => s[key]);
	}
	return use as { [K in keyof TimerStore]: () => TimerStore[K] };
}

export const useTimerField = createSelectors();

// --- Derived hooks ---------------------------------------------------------

export function useIsRunning(): boolean {
	return useTimerStore(selectIsRunning);
}

export function useIsOnBreak(): boolean {
	return useTimerStore(selectIsOnBreak);
}

export function useHasSession(): boolean {
	return useTimerStore(selectHasSession);
}

export function useTotalBreakMs(): number {
	return useTimerStore(selectTotalBreakMs);
}

export function useBillableMs(): number {
	return useTimerStore(selectBillableMs);
}

export function useEarnings(): number {
	return useTimerStore(selectEarnings);
}

export function useComparisons(): Comparison[] {
	// Select stable inputs (earnings is a primitive; comparisonCountryCodes keeps
	// its reference until add/remove) and derive the array with useMemo. Returning
	// the freshly-allocated array directly from useTimerStore would change the
	// snapshot every render and trip "Maximum update depth exceeded".
	const earnings = useTimerStore(selectEarnings);
	const homeCountryCode = useTimerStore((s) => s.homeCountryCode);
	const comparisonCountryCodes = useTimerStore((s) => s.comparisonCountryCodes);
	return useMemo(
		() => computeComparisons(homeCountryCode, comparisonCountryCodes, earnings),
		[homeCountryCode, comparisonCountryCodes, earnings],
	);
}

export function useHomeCountry() {
	const code = useTimerStore((s) => s.homeCountryCode);
	return useMemo(() => getCountry(code) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!, [code]);
}

export function useMoneyFormatter() {
	const currency = useTimerStore(selectEarningsCurrency);
	return useMemo(() => {
		const country = countryForCurrency(currency) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!;
		return createMoneyFormatter(country);
	}, [currency]);
}

export function useEarningsCurrency(): string {
	return useTimerStore(selectEarningsCurrency);
}

export function useCountryPickerLocked(): boolean {
	return useTimerStore(selectCountryPickerLocked);
}

export function useSelectedJob() {
	return useTimerStore(selectSelectedJob);
}

export function useUsesManualWage() {
	return useTimerStore(selectUsesManualWage);
}
