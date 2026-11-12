import type { ClockSlice, TimerSliceCreator } from "../types";

/**
 * `now` is bumped on an interval (see `use-timer-clock.ts`) only while a
 * session is running, so live elapsed/earnings re-render without each
 * component owning its own timer.
 */
export const createClockSlice: TimerSliceCreator<ClockSlice> = (set) => ({
	now: Date.now(),
	tick: () => {
		set({ now: Date.now() });
	},
});
