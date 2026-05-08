import React, { createContext, useContext } from "react";

import { useShiftTimer } from "../-hooks/use-shift-timer";

type TimerState = ReturnType<typeof useShiftTimer>;

const TimerContext = createContext<TimerState | null>(null);

export function TimerProvider({ children }: { children: React.ReactNode }) {
	const timer = useShiftTimer();
	return <TimerContext.Provider value={timer}>{children}</TimerContext.Provider>;
}

export function useTimer() {
	const ctx = useContext(TimerContext);
	if (!ctx) throw new Error("useTimer must be used within TimerProvider");
	return ctx;
}
