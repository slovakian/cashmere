import { useEffect, useState } from "react";

import { DEMO_SCENARIOS } from "./scenarios";
import type { DemoEvent, DemoMessage, DemoScenario } from "./types";

/** Pause on the final frame before the next scripted scenario. */
export const HOLD_BETWEEN_SCENARIOS_MS = 3200;

let idCounter = 0;

function nextId(prefix: string) {
	idCounter += 1;

	return `demo-${prefix}-${idCounter}`;
}

function prefersReducedMotion(): boolean {
	if (typeof window === "undefined") {
		return false;
	}

	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Fisher–Yates shuffle — each scenario plays once per onboarding visit. */
export function shuffleDemoScenarios(
	scenarios: readonly DemoScenario[] = DEMO_SCENARIOS
): DemoScenario[] {
	const copy = [...scenarios];

	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}

	return copy;
}

export function scenarioPlaybackDurationMs(
	events: readonly DemoEvent[]
): number {
	let t = 0;

	for (const event of events) {
		switch (event.type) {
			case "wait": {
				t += event.ms;
				break;
			}

			case "thinking": {
				t += event.ms;
				break;
			}

			case "tool": {
				t += event.activeMs;
				break;
			}

			case "user":
			case "assistant": {
				break;
			}

			default: {
				const _exhaustive: never = event;
				void _exhaustive;
				break;
			}
		}
	}

	return t;
}

interface UseDemoPlaybackArgs {
	enabled: boolean;
}

export function useDemoPlayback({ enabled }: UseDemoPlaybackArgs) {
	const [messages, setMessages] = useState<DemoMessage[]>([]);
	const [thinking, setThinking] = useState(false);

	useEffect(() => {
		if (!enabled) {
			setMessages([]);
			setThinking(false);

			return;
		}

		const reduced = prefersReducedMotion();
		const order = shuffleDemoScenarios();
		const timeouts: ReturnType<typeof setTimeout>[] = [];
		let cancelled = false;

		const schedule = (fn: () => void, ms: number) => {
			const timeoutId = setTimeout(() => {
				if (!cancelled) {
					fn();
				}
			}, ms);

			timeouts.push(timeoutId);
		};

		const msgs: DemoMessage[] = [];

		const sync = () => {
			setMessages([...msgs]);
		};

		const clearTranscript = () => {
			msgs.length = 0;
			sync();
			setThinking(false);
		};

		const addUser = (text: string) => {
			msgs.push({
				id: nextId("user"),
				role: "user",
				parts: [{ type: "text", content: text, encrypt: !reduced }],
			});
			sync();
		};

		const addAssistantText = (text: string, encrypt?: boolean) => {
			const useEncrypt = !reduced && (encrypt ?? true);
			msgs.push({
				id: nextId("asst"),
				role: "assistant",
				parts: [{ type: "text", content: text, encrypt: useEncrypt }],
			});
			sync();
		};

		const addTool = (name: string, activeMs: number) => {
			const toolId = nextId("tool");
			const msgId = nextId("asst");
			msgs.push({
				id: msgId,
				role: "assistant",
				parts: [
					{ type: "tool-call", id: toolId, name, done: false, inFlight: true },
				],
			});
			sync();
			schedule(() => {
				const msg = msgs.find((m) => m.id === msgId);
				const part = msg?.parts[0];

				if (part?.type === "tool-call") {
					part.done = true;
					part.inFlight = false;
				}

				sync();
			}, activeMs);
		};

		const scheduleScenario = (
			scenario: DemoScenario,
			startAt: number
		): number => {
			let t = startAt;

			for (const event of scenario.events) {
				switch (event.type) {
					case "wait": {
						t += event.ms;
						break;
					}

					case "user": {
						schedule(() => {
							addUser(event.text);
						}, t);
						break;
					}

					case "thinking": {
						const start = t;
						schedule(() => {
							setThinking(true);
						}, start);
						t += event.ms;
						schedule(() => {
							setThinking(false);
						}, t);
						break;
					}

					case "assistant": {
						schedule(() => {
							addAssistantText(event.text, event.encrypt);
						}, t);
						break;
					}

					case "tool": {
						schedule(() => {
							addTool(event.name, event.activeMs);
						}, t);
						t += event.activeMs;
						break;
					}

					default: {
						const _exhaustive: never = event;
						void _exhaustive;
						break;
					}
				}
			}

			return t;
		};

		let timeline = 0;

		for (let i = 0; i < order.length; i++) {
			const scenario = order[i];
			timeline = scheduleScenario(scenario, timeline);
			const hasNext = i < order.length - 1;

			if (hasNext) {
				schedule(clearTranscript, timeline);
				timeline += HOLD_BETWEEN_SCENARIOS_MS;
			}
		}

		return () => {
			cancelled = true;

			for (const timeoutId of timeouts) {
				clearTimeout(timeoutId);
			}

			setMessages([]);
			setThinking(false);
		};
	}, [enabled]);

	return { messages, thinking };
}
