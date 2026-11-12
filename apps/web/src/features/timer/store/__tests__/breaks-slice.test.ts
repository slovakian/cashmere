import { describe, expect, it, vi } from "vitest";

import { createTimerStore } from "../create-timer-store";
import type { TimerPersistence } from "../types";
import { mockPersistence } from "./test-utils";

const persistedSession = {
	id: "srv-1",
	startedAt: Date.now(),
	wage: {
		wageType: "HOURLY" as const,
		hourlyRateMinor: 2500,
		currency: "USD",
	},
};

describe("breaks slice", () => {
	it("does not start a break without a live session", async () => {
		const store = createTimerStore({ persistence: mockPersistence() });

		await store.getState().startBreak();

		expect(store.getState().breaks).toEqual([]);
	});

	it("keeps at most one open break", async () => {
		const store = createTimerStore({ persistence: mockPersistence() });

		await store.getState().startSession();
		await store.getState().startBreak();
		await store.getState().startBreak();

		const open = store.getState().breaks.filter((b) => b.endedAt === null);
		expect(store.getState().breaks).toHaveLength(1);
		expect(open).toHaveLength(1);
	});

	it("closes the open break on endBreak", async () => {
		const store = createTimerStore({ persistence: mockPersistence() });

		await store.getState().startSession();
		await store.getState().startBreak();
		await store.getState().endBreak();

		expect(store.getState().breaks).toHaveLength(1);
		expect(store.getState().breaks[0]?.endedAt).not.toBeNull();
	});

	it("persists break start/end and reconciles the server id", async () => {
		const persistence = mockPersistence({
			createSession: vi.fn<TimerPersistence["createSession"]>(
				async () => persistedSession
			),
			startBreak: vi.fn<TimerPersistence["startBreak"]>(async () => ({
				id: "break-1",
				startedAt: 1234,
			})),
		});

		const store = createTimerStore({ persistence });

		await store.getState().startSession();
		await store.getState().startBreak();

		expect(persistence.startBreak).toHaveBeenCalledWith("srv-1");
		const created = store.getState().breaks[0];
		expect(created?.id).toBe("break-1");
		expect(created?.persisted).toBe(true);

		await store.getState().endBreak();
		expect(persistence.endBreak).toHaveBeenCalledWith("break-1");
	});

	it("does not call persistence for an in-memory session", async () => {
		const persistence = mockPersistence();
		const store = createTimerStore({ persistence });

		await store.getState().startSession();
		await store.getState().startBreak();

		expect(persistence.startBreak).not.toHaveBeenCalled();
		expect(store.getState().breaks[0]?.persisted).toBe(false);
	});
});
