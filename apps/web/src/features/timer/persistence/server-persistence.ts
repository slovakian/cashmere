import { endWorkSessionBreak } from "~/data/work-session-break/end-work-session-break";
import { startWorkSessionBreak } from "~/data/work-session-break/start-work-session-break";
import { createWorkSession } from "~/data/work-session/create-work-session";
import { endWorkSession } from "~/data/work-session/end-work-session";

import type { TimerPersistence } from "../store/types";

/**
 * Backs the timer store with D1 via the data-layer server functions.
 * Bound to a specific active Job id (the wage snapshot is computed server-side
 * from that Job — see `data/work-session/create-work-session.ts`).
 */
export function createServerPersistence(jobId: string): TimerPersistence {
	return {
		createSession: async () => {
			const session = await createWorkSession({ data: { jobId } });
			return {
				id: session.id,
				startedAt: session.startedAt,
				wage: {
					wageType: session.wageTypeSnapshot,
					hourlyRateMinor: session.hourlyRateMinorSnapshot,
					currency: session.currencySnapshot,
				},
			};
		},
		endSession: async (sessionId) => {
			await endWorkSession({ data: { workSessionId: sessionId } });
		},
		startBreak: async (sessionId) => {
			const created = await startWorkSessionBreak({
				data: { workSessionId: sessionId },
			});
			return { id: created.id, startedAt: created.startedAt };
		},
		endBreak: async (breakId) => {
			await endWorkSessionBreak({ data: { breakId } });
		},
	};
}
