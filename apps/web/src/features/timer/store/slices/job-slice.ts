import type { JobSlice, TimerSliceCreator } from "../types";

/**
 * The user's active Job, supplied by the route loader. `null` for anonymous
 * users (or signed-in users with no active Job) — in that case the session's
 * wage is snapshotted from preferences instead.
 */
export const createJobSlice: TimerSliceCreator<JobSlice> = () => ({
	activeJob: null,
});
