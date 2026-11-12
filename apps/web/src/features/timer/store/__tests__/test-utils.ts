import { vi } from "vitest";

import type { TimerPersistence } from "../types";

/** Fresh spy-backed persistence per test (no global store ⇒ no zustand mock). */
export function mockPersistence(
	overrides: Partial<TimerPersistence> = {}
): TimerPersistence {
	return {
		createSession: vi.fn<TimerPersistence["createSession"]>(async () => null),
		endSession: vi.fn<TimerPersistence["endSession"]>(async () => {}),
		startBreak: vi.fn<TimerPersistence["startBreak"]>(async () => null),
		endBreak: vi.fn<TimerPersistence["endBreak"]>(async () => {}),
		...overrides,
	};
}
