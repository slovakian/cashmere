import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEMO_SCENARIOS } from "../scenarios";
import type { DemoEvent } from "../types";
import {
	HOLD_BETWEEN_SCENARIOS_MS,
	scenarioPlaybackDurationMs,
	shuffleDemoScenarios,
	useDemoPlayback,
} from "../use-demo-playback";

function stubMatchMedia(matches = false) {
	Object.defineProperty(window, "matchMedia", {
		writable: true,
		value: vi
			.fn<(query: string) => MediaQueryList>()
			.mockImplementation((query: string) => ({
				matches,
				media: query,
				onchange: null,
				addListener: vi.fn<() => void>(),
				removeListener: vi.fn<() => void>(),
				addEventListener: vi.fn<() => void>(),
				removeEventListener: vi.fn<() => void>(),
				dispatchEvent: vi.fn<() => boolean>(),
			})),
	});
}

describe(shuffleDemoScenarios, () => {
	it("returns every scenario exactly once", () => {
		const order = shuffleDemoScenarios([
			{ id: "a", events: [] },
			{ id: "b", events: [] },
			{ id: "c", events: [] },
		]);

		expect(order.map((s) => s.id).sort()).toEqual(["a", "b", "c"]);
	});
});

describe(scenarioPlaybackDurationMs, () => {
	it("sums waits, thinking, and tool durations", () => {
		const events: DemoEvent[] = [
			{ type: "wait", ms: 100 },
			{ type: "thinking", ms: 200 },
			{ type: "tool", name: "create_job", activeMs: 300 },
		];

		expect(scenarioPlaybackDurationMs(events)).toBe(600);
	});
});

describe(useDemoPlayback, () => {
	beforeEach(() => {
		stubMatchMedia(false);
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("plays every scenario once and keeps the final transcript without finishing onboarding", () => {
		const { result, unmount } = renderHook(() =>
			useDemoPlayback({ enabled: true })
		);

		const totalMs =
			DEMO_SCENARIOS.reduce(
				(sum, s) => sum + scenarioPlaybackDurationMs(s.events),
				0
			) +
			HOLD_BETWEEN_SCENARIOS_MS * (DEMO_SCENARIOS.length - 1);

		act(() => {
			vi.advanceTimersByTime(totalMs + 5000);
		});

		expect(result.current.messages.length).toBeGreaterThan(0);

		act(() => {
			vi.advanceTimersByTime(60_000);
		});
		expect(result.current.messages.length).toBeGreaterThan(0);

		unmount();
	});
});
