import type { TimerPersistence } from "../store/types";

/**
 * Anonymous users / signed-in users with no active Job: in-memory only.
 * Kept in its own module (no server-fn imports) so client/test code can use
 * it without dragging the data layer into the bundle.
 */
export const noopPersistence: TimerPersistence = {
	createSession: async () => null,
	endSession: async () => {},
	startBreak: async () => null,
	endBreak: async () => {},
};
