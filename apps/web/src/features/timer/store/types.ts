import type { StateCreator } from "zustand";

import type {
	TimerSnapshot,
	TimerSnapshotJob,
} from "~/data/timer/get-timer-snapshot";

export type WageType = "HOURLY" | "SALARY";

/** Wage frozen onto a session at start. Minor units, never re-read live. */
export interface WageSnapshot {
	wageType: WageType;
	hourlyRateMinor: number;
	currency: string;
}

export interface TimerSession {
	/** DB id when persisted, otherwise a local sentinel. */
	id: string;
	persisted: boolean;
	startedAt: number;
	endedAt: number | null;
	wage: WageSnapshot;
}

export interface TimerBreak {
	id: string;
	persisted: boolean;
	startedAt: number;
	endedAt: number | null;
}

/**
 * Async persistence boundary. The server-fn adapter implements it for
 * signed-in users with an active Job; `noopPersistence` for everyone else.
 */
export interface TimerPersistence {
	createSession: () => Promise<{
		id: string;
		startedAt: number;
		wage: WageSnapshot;
	} | null>;
	endSession: (sessionId: string) => Promise<void>;
	startBreak: (
		sessionId: string
	) => Promise<{ id: string; startedAt: number } | null>;
	endBreak: (breakId: string) => Promise<void>;
	/**
	 * Persist preferences (home country, comparison countries, manual wage).
	 * Present only for signed-in users (server adapter); when absent, the
	 * preferences slice falls back to localStorage. Its presence is the signal
	 * that writes should go to the server rather than the browser.
	 */
	savePreferences?: (prefs: {
		hourlyWage: string;
		homeCountryCode: string;
		comparisonCountryCodes: string[];
	}) => Promise<void>;
}

export interface PreferencesSlice {
	hourlyWage: string;
	homeCountryCode: string;
	comparisonCountryCodes: string[];
	hasLoadedPreferences: boolean;
	setHourlyWage: (value: string) => void;
	setHomeCountryCode: (code: string) => void;
	addComparisonCountry: (code: string) => void;
	removeComparisonCountry: (code: string) => void;
	loadPreferencesFromStorage: () => void;
}

export interface JobSlice {
	jobs: TimerSnapshotJob[];
	selectedJobId: string | null;
	setSelectedJobId: (jobId: string | null) => void;
	syncJobsFromSnapshot: (
		jobs: TimerSnapshotJob[],
		selectedJobId: string | null
	) => void;
}

export interface SessionSlice {
	session: TimerSession | null;
	startSession: () => Promise<void>;
	endSession: () => Promise<void>;
	resetSession: () => Promise<void>;
}

export interface BreaksSlice {
	breaks: TimerBreak[];
	startBreak: () => Promise<void>;
	endBreak: () => Promise<void>;
}

export interface ClockSlice {
	now: number;
	tick: () => void;
}

export type TimerStore = PreferencesSlice &
	JobSlice &
	SessionSlice &
	BreaksSlice &
	ClockSlice;

export type TimerSliceCreator<T> = StateCreator<TimerStore, [], [], T>;

export type TimerInitState = TimerSnapshot | null;
