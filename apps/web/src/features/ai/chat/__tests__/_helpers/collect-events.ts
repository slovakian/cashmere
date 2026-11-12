/**
 * Test helper: subscribe to `aiEventClient` for the duration of a single
 * `runChatTurn` (or any async call) and collect all events that fire, in order.
 *
 * ## How it works
 *
 * `@tanstack/devtools-event-client`'s `EventClient` has two emission paths:
 *
 *   1. The devtools bus (`__TANSTACK_EVENT_TARGET__` / `window`) — requires a
 *      connected devtools panel; never active in a Node / jsdom test environment.
 *   2. An **internal** `EventTarget` that is created on demand when you call
 *      `.on(name, cb, { withEventTarget: true })`. The `emit()` method dispatches
 *      to this target synchronously, unconditionally, regardless of bus state.
 *
 * Passing `{ withEventTarget: true }` is therefore the correct way to receive
 * events in a server-side / JSDOM test environment.  Without it, `seen` stays
 * empty even if `@tanstack/ai` emits events correctly (empirically confirmed).
 *
 * ## Callback shape
 *
 * `.on()` delivers `TanStackDevtoolsEvent<TEvent, TPayload>`:
 *   `{ type: "tanstack-ai-devtools:<eventSuffix>", payload: <TPayload>, pluginId: string }`
 *
 * `CollectedEvent.name` is the short suffix (e.g. `"text:request:started"`),
 * not the fully-qualified `type`.
 *
 * ## Empirically confirmed fired events (2026-05-30, @tanstack/ai-event-client@0.3.6)
 *
 * Text path (in order):
 *   text:request:started → text:message:created (user) → text:message:user
 *   → text:iteration:started → text:message:created (assistant)
 *   → text:chunk:content → text:chunk:done → text:usage
 *   → text:iteration:completed → text:request:completed
 *
 * Tool-call path additionally fires (between text:chunk:done and text:usage on
 * the first iteration):
 *   text:chunk:tool-call (×2: START + ARGS), text:chunk:tool-result,
 *   text:message:created (assistant tool-calls), tools:call:completed,
 *   text:message:created (tool result)
 *
 * Tool name for Task 8 assertions: `payload.toolName` on `tools:call:completed`.
 */

import type { AIDevtoolsEventMap } from "@tanstack/ai-event-client";
import { aiEventClient } from "@tanstack/ai-event-client";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface CollectedEvent {
	/** Short event suffix, e.g. `"text:request:started"`. */
	name: string;
	/** Full typed payload as emitted by @tanstack/ai. */
	payload: unknown;
}

// ---------------------------------------------------------------------------
// Tracked event names — the full set that @tanstack/ai emits during chat()
// ---------------------------------------------------------------------------

/**
 * Event names to subscribe to. These are the names confirmed to fire during
 * a `chat()` call driven by the scripted adapter.  Additional names from
 * `AIDevtoolsEventMap` are listed in comments for completeness but are NOT
 * emitted by the text/tool paths.
 */
const TRACKED_EVENTS = [
	// Text path (always fire)
	"text:request:started",
	"text:request:completed",
	"text:message:created",
	"text:message:user",
	"text:chunk:content",
	"text:chunk:done",
	"text:usage",
	"text:iteration:started",
	"text:iteration:completed",
	// Tool path (fire when tools are called)
	"text:chunk:tool-call",
	"text:chunk:tool-result",
	"tools:call:completed",
	"tools:call:updated",
	"tools:result:added",
	"tools:approval:requested",
	"tools:input:available",
	// Error path
	"text:chunk:error",
] as const satisfies readonly (keyof AIDevtoolsEventMap)[];

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Subscribes to all tracked AI events, calls `run()`, then unsubscribes
 * (even on error).  Returns the call result alongside every event that fired
 * during `run()`, in fire order.
 *
 * @example
 * ```ts
 * const { result, events } = await collectAiEvents(async () => {
 *   const stream = runChatTurn({ adapter, messages, userName: 'Test', tools: [] });
 *   const chunks: unknown[] = [];
 *   for await (const chunk of stream) chunks.push(chunk);
 *   return chunks;
 * });
 *
 * expect(events.map(e => e.name)).toContain('text:request:started');
 * const toolDone = events.find(e => e.name === 'tools:call:completed');
 * expect((toolDone?.payload as { toolName: string }).toolName).toBe('create_job');
 * ```
 */
export async function collectAiEvents<T>(
	run: () => Promise<T>
): Promise<{ result: T; events: CollectedEvent[] }> {
	const events: CollectedEvent[] = [];
	const cleanups: (() => void)[] = [];

	for (const name of TRACKED_EVENTS) {
		try {
			// `withEventTarget: true` is REQUIRED — it creates the internal
			// EventTarget that `emit()` dispatches to unconditionally, bypassing
			// the devtools bus connection requirement.
			const off = aiEventClient.on(
				name,
				(event: { type: string; payload: unknown }) => {
					events.push({ name, payload: event.payload });
				},
				{ withEventTarget: true }
			);

			cleanups.push(off);
		} catch {
			// Event name not supported on this version — skip gracefully.
		}
	}

	try {
		const result = await run();

		return { result, events };
	} finally {
		for (const off of cleanups) {
			off();
		}
	}
}
