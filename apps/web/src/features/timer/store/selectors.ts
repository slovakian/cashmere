import { useMemo } from "react";

import { COUNTRIES, createMoneyFormatter, getCountry } from "@wageslav3/ppp";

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

export function useHomeCountry() {
	const code = useTimerStore((s) => s.homeCountryCode);
	return useMemo(() => getCountry(code) ?? COUNTRIES[DEFAULT_HOME_COUNTRY]!, [code]);
}

export function useMoneyFormatter() {
	const country = useHomeCountry();
	return useMemo(() => createMoneyFormatter(country), [country]);
}

export function useSelectedJob() {
	return useTimerStore(selectSelectedJob);
}

export function useUsesManualWage() {
	return useTimerStore(selectUsesManualWage);
}
