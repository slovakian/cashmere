import { describe, expect, it, vi } from "vitest";

import { createTimerStore } from "../create-timer-store";
import type { TimerPersistence } from "../types";
import { mockPersistence } from "./test-utils";

describe("session slice", () => {
	it("snapshots wage from preferences when there is no active job", async () => {
		const store = createTimerStore({ persistence: mockPersistence() });

		await store.getState().startSession();

		const { session } = store.getState();
		expect(session).not.toBeNull();
		expect(session?.endedAt).toBeNull();
		expect(session?.persisted).toBe(false);
		// Default preference is "25" → 2500 minor units, USD (US default).
		expect(session?.wage).toEqual({
			wageType: "HOURLY",
			hourlyRateMinor: 2500,
			currency: "USD",
		});
	});

	it("freezes the wage — later preference edits do not change the snapshot", async () => {
		const store = createTimerStore({ persistence: mockPersistence() });

		await store.getState().startSession();
		store.getState().setHourlyWage("999");

		expect(store.getState().session?.wage.hourlyRateMinor).toBe(2500);
	});

	it("ignores a second start while a session is already running", async () => {
		const store = createTimerStore({ persistence: mockPersistence() });

		await store.getState().startSession();
		const firstId = store.getState().session?.id;
		await store.getState().startSession();

		expect(store.getState().session?.id).toBe(firstId);
	});

	it("reconciles to the persisted session returned by the server", async () => {
		const persistence = mockPersistence({
			createSession: vi.fn<TimerPersistence["createSession"]>(async () => ({
				id: "srv-1",
				startedAt: 1000,
				wage: {
					wageType: "HOURLY" as const,
					hourlyRateMinor: 5000,
					currency: "EUR",
				},
			})),
		});

		const store = createTimerStore({ persistence });

		await store.getState().startSession();

		const { session } = store.getState();
		expect(persistence.createSession).toHaveBeenCalledOnce();
		expect(session?.id).toBe("srv-1");
		expect(session?.persisted).toBe(true);
		expect(session?.wage.hourlyRateMinor).toBe(5000);
		expect(session?.wage.currency).toBe("EUR");
	});

	it("ends the session and closes any open break", async () => {
		const persistence = mockPersistence();
		const store = createTimerStore({ persistence });

		await store.getState().startSession();
		await store.getState().startBreak();
		await store.getState().endSession();

		const { session, breaks } = store.getState();
		expect(session?.endedAt).not.toBeNull();
		expect(breaks.every((b) => b.endedAt !== null)).toBe(true);
	});

	it("persists end only for persisted sessions", async () => {
		const persistence = mockPersistence({
			createSession: vi.fn<TimerPersistence["createSession"]>(async () => ({
				id: "srv-2",
				startedAt: Date.now(),
				wage: {
					wageType: "HOURLY" as const,
					hourlyRateMinor: 2500,
					currency: "USD",
				},
			})),
		});

		const store = createTimerStore({ persistence });

		await store.getState().startSession();
		await store.getState().endSession();

		expect(persistence.endSession).toHaveBeenCalledWith("srv-2");
	});

	it("reset ends a live session and clears local state", async () => {
		const persistence = mockPersistence({
			createSession: vi.fn<TimerPersistence["createSession"]>(async () => ({
				id: "srv-3",
				startedAt: Date.now(),
				wage: {
					wageType: "HOURLY" as const,
					hourlyRateMinor: 2500,
					currency: "USD",
				},
			})),
		});

		const store = createTimerStore({ persistence });

		await store.getState().startSession();
		await store.getState().resetSession();

		expect(persistence.endSession).toHaveBeenCalledWith("srv-3");
		expect(store.getState().session).toBeNull();
		expect(store.getState().breaks).toEqual([]);
	});
});
