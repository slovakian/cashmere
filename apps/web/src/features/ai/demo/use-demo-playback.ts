import { useEffect, useRef, useState } from "react";

import { DEMO_SCENARIOS } from "./scenarios";
import type { DemoMessage } from "./types";

let idCounter = 0;
function nextId(prefix: string) {
	idCounter += 1;
	return `demo-${prefix}-${idCounter}`;
}

function prefersReducedMotion(): boolean {
	if (typeof window === "undefined") return false;
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type UseDemoPlaybackArgs = {
	enabled: boolean;
	onFinished: () => void;
};

export function useDemoPlayback({ enabled, onFinished }: UseDemoPlaybackArgs) {
	const [messages, setMessages] = useState<DemoMessage[]>([]);
	const [thinking, setThinking] = useState(false);
	const onFinishedRef = useRef(onFinished);
	onFinishedRef.current = onFinished;

	useEffect(() => {
		if (!enabled) {
			setMessages([]);
			setThinking(false);
			return;
		}

		const reduced = prefersReducedMotion();
		const scenario = DEMO_SCENARIOS[Math.floor(Math.random() * DEMO_SCENARIOS.length)]!;
		const timeouts: ReturnType<typeof setTimeout>[] = [];
		let cancelled = false;

		const schedule = (fn: () => void, ms: number) => {
			const t = setTimeout(() => {
				if (!cancelled) fn();
			}, ms);
			timeouts.push(t);
		};

		const msgs: DemoMessage[] = [];
		const sync = () => setMessages([...msgs]);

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
				parts: [{ type: "tool-call", id: toolId, name, done: false, inFlight: true }],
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

		let t = 0;
		for (const event of scenario.events) {
			switch (event.type) {
				case "wait":
					t += event.ms;
					break;
				case "user":
					schedule(() => addUser(event.text), t);
					break;
				case "thinking": {
					const start = t;
					schedule(() => setThinking(true), start);
					t += event.ms;
					schedule(() => setThinking(false), t);
					break;
				}
				case "assistant":
					schedule(() => addAssistantText(event.text, event.encrypt), t);
					break;
				case "tool":
					schedule(() => addTool(event.name, event.activeMs), t);
					t += event.activeMs;
					break;
			}
		}

		schedule(() => onFinishedRef.current(), t);

		return () => {
			cancelled = true;
			for (const timeoutId of timeouts) clearTimeout(timeoutId);
			setMessages([]);
			setThinking(false);
		};
	}, [enabled]);

	return { messages, thinking };
}
