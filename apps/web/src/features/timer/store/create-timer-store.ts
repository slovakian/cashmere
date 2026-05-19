import { createStore } from "zustand/vanilla";

import { createBreaksSlice } from "./slices/breaks-slice";
import { createClockSlice } from "./slices/clock-slice";
import { createJobSlice } from "./slices/job-slice";
import { createPreferencesSlice } from "./slices/preferences-slice";
import { createSessionSlice } from "./slices/session-slice";
import type { TimerInitState, TimerPersistence, TimerStore } from "./types";

export type TimerStoreApi = ReturnType<typeof createTimerStore>;

export type CreateTimerStoreOptions = {
	initialState?: TimerInitState;
	persistence: TimerPersistence;
};

export function createTimerStore({ initialState, persistence }: CreateTimerStoreOptions) {
	const store = createStore<TimerStore>()((...a) => ({
		...createPreferencesSlice(...a),
		...createJobSlice(...a),
		...createSessionSlice(persistence)(...a),
		...createBreaksSlice(persistence)(...a),
		...createClockSlice(...a),
	}));

	// Seed from the route loader (signed-in users). Identical on server and
	// client, so SSR hydration stays deterministic.
	if (initialState) {
		const { jobs, activeJob, liveSession } = initialState;
		const selectedJobId = liveSession?.jobId ?? activeJob?.id ?? null;
		store.setState({
			jobs,
			selectedJobId,
			session: liveSession
				? {
						id: liveSession.id,
						persisted: true,
						startedAt: liveSession.startedAt,
						endedAt: null,
						wage: {
							wageType: liveSession.wageTypeSnapshot,
							hourlyRateMinor: liveSession.hourlyRateMinorSnapshot,
							currency: liveSession.currencySnapshot,
						},
					}
				: null,
			breaks: liveSession
				? liveSession.breaks.map((b) => ({
						id: b.id,
						persisted: true,
						startedAt: b.startedAt,
						endedAt: b.endedAt,
					}))
				: [],
		});
	}

	return store;
}
