import { createContext, useContext, useEffect, useState } from "react";
import { useStore } from "zustand";

import { createTimerStore, type TimerStoreApi } from "./store/create-timer-store";
import type { TimerInitState, TimerPersistence, TimerStore } from "./store/types";

const TimerStoreContext = createContext<TimerStoreApi | null>(null);

export type TimerStoreProviderProps = {
	initialState?: TimerInitState;
	persistence: TimerPersistence;
	children: React.ReactNode;
};

export function TimerStoreProvider({
	initialState,
	persistence,
	children,
}: TimerStoreProviderProps) {
	// Factory in useState → store is created once per provider instance, never
	// a module singleton (no SSR cross-request leakage).
	const [store] = useState(() => createTimerStore({ initialState, persistence }));

	// Anonymous preferences live in localStorage. Rehydrate after mount only,
	// so the server render and first client render match (defaults).
	useEffect(() => {
		store.getState().loadPreferencesFromStorage();
	}, [store]);

	return <TimerStoreContext.Provider value={store}>{children}</TimerStoreContext.Provider>;
}

export function useTimerStore<T>(selector: (state: TimerStore) => T): T {
	const store = useContext(TimerStoreContext);
	if (!store) {
		throw new Error("useTimerStore must be used within a TimerStoreProvider");
	}
	return useStore(store, selector);
}
