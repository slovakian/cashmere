import { createContext, useContext, useEffect, useState } from "react";
import { useStore } from "zustand";

import { createTimerStore } from "./store/create-timer-store";
import type { TimerStoreApi } from "./store/create-timer-store";
import type {
	TimerInitState,
	TimerPersistence,
	TimerStore,
} from "./store/types";

const TimerStoreContext = createContext<TimerStoreApi | null>(null);

export interface TimerStoreProviderProps {
	initialState?: TimerInitState;
	persistence: TimerPersistence;
	onStoreReady?: (store: TimerStoreApi) => void;
	children: React.ReactNode;
}

export function TimerStoreProvider({
	initialState,
	persistence,
	onStoreReady,
	children,
}: TimerStoreProviderProps) {
	// Factory in useState → store is created once per provider instance, never
	// a module singleton (no SSR cross-request leakage).
	// oxlint-disable-next-line react/hook-use-state -- Zustand store is intentionally never replaced
	const [store] = useState(() =>
		createTimerStore({ initialState, persistence })
	);

	useEffect(() => {
		onStoreReady?.(store);
	}, [onStoreReady, store]);

	// Keep jobs in sync when the route loader refreshes (e.g. after creating a job).
	useEffect(() => {
		if (!initialState?.signedIn) {
			return;
		}

		const { jobs, liveSession, activeJob } = initialState;
		const current = store.getState().selectedJobId;

		let selectedJobId = liveSession?.jobId ?? current;

		if (selectedJobId && !jobs.some((job) => job.id === selectedJobId)) {
			selectedJobId = activeJob?.id ?? null;
		}

		if (liveSession == null && selectedJobId === null && activeJob) {
			selectedJobId = activeJob.id;
		}

		store.getState().syncJobsFromSnapshot(jobs, selectedJobId);
	}, [initialState, store]);

	// Signed-in users with a saved row get their preferences seeded server-side
	// (in createTimerStore), so the table renders during SSR. Everyone else —
	// anonymous visitors, or signed-in users with no row yet — rehydrates from
	// localStorage after mount, keeping the server and first client render in
	// sync (defaults). For signed-in users this path also migrates any legacy
	// localStorage prefs into the DB.
	useEffect(() => {
		if (initialState?.preferences) {
			return;
		}

		store.getState().loadPreferencesFromStorage();
	}, [initialState?.preferences, store]);

	return (
		<TimerStoreContext.Provider value={store}>
			{children}
		</TimerStoreContext.Provider>
	);
}

export function useTimerStore<T>(selector: (state: TimerStore) => T): T {
	const store = useContext(TimerStoreContext);

	if (!store) {
		throw new Error("useTimerStore must be used within a TimerStoreProvider");
	}

	return useStore(store, selector);
}

export function useTimerStoreApi(): TimerStoreApi {
	const store = useContext(TimerStoreContext);

	if (!store) {
		throw new Error(
			"useTimerStoreApi must be used within a TimerStoreProvider"
		);
	}

	return store;
}
