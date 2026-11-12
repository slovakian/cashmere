/**
 * DEBUG-ONLY observability sink for @tanstack/ai events.
 *
 * Activate by setting AI_DEBUG=1 in the environment.
 * Logs REDACTED structured records — NEVER logs API keys, message content,
 * tool arguments/results, or any other PII.
 *
 * Wire in by calling `attachAiDebugSink()` once at module scope in a server
 * route entry point (e.g. routes/api/ai/chat.ts).
 */

import { aiEventClient } from "@tanstack/ai-event-client";

// ---------------------------------------------------------------------------
// Tracked events — the confirmed-firing set plus speculative tool events
// (try/catch guards against unknown names on older versions)
// ---------------------------------------------------------------------------

const TRACKED = [
	// Text path (always fire)
	"text:request:started",
	"text:request:completed",
	"text:usage",
	"text:iteration:started",
	"text:iteration:completed",
	// Tool path (fire when tools are called)
	"tools:call:completed",
	// Speculative — may not fire on current version, guarded by try/catch
	"tools:call:requested",
	"tools:result:added",
	"tools:approval:requested",
] as const;

// ---------------------------------------------------------------------------
// Safe record — ALLOW-LIST of scalar, non-content fields only
// ---------------------------------------------------------------------------

interface SafeRecord {
	event: string;
	// Identity / routing (safe — never contain message text)
	requestId?: string;
	runId?: string;
	threadId?: string;
	messageId?: string;
	// Model metadata
	model?: string;
	// Tool call metadata (name only, NOT arguments or result)
	toolName?: string;
	toolCallId?: string;
	// Outcome
	finishReason?: string;
	// Token counts
	promptTokens?: number;
	completionTokens?: number;
	totalTokens?: number;
	// Latency
	durationMs?: number;
}

/**
 * Projects a raw event payload to a safe, redacted record.
 * NEVER copies content, arguments, result, messages, delta, or any free-text.
 */
function project(payload: unknown): Omit<SafeRecord, "event"> {
	if (!payload || typeof payload !== "object") {
		return {};
	}

	// SAFETY: Guarded by `typeof payload === "object"` above.
	const p = payload as Record<string, unknown>;

	// Usage may be nested under `usage` or flat on the payload
	// SAFETY: Non-object `usage` is treated as empty; nested fields are scalar-checked below.
	const usage = (
		p.usage != null && typeof p.usage === "object" ? p.usage : {}
	) as Record<string, unknown>;

	return {
		// Identity fields (safe scalars — no message text)
		requestId: typeof p.requestId === "string" ? p.requestId : undefined,
		runId: typeof p.runId === "string" ? p.runId : undefined,
		threadId: typeof p.threadId === "string" ? p.threadId : undefined,
		messageId: typeof p.messageId === "string" ? p.messageId : undefined,
		// Model
		model: typeof p.model === "string" ? p.model : undefined,
		// Tool call — `toolName` is the real field (confirmed empirically);
		// fall back to `name` for future-proofing
		toolName:
			typeof p.toolName === "string"
				? p.toolName
				: typeof p.name === "string"
					? p.name
					: undefined,
		toolCallId: typeof p.toolCallId === "string" ? p.toolCallId : undefined,
		// Outcome
		finishReason:
			typeof p.finishReason === "string" ? p.finishReason : undefined,
		// Token counts (prefer nested usage object, fall back to flat fields)
		promptTokens:
			typeof usage.promptTokens === "number"
				? usage.promptTokens
				: typeof p.promptTokens === "number"
					? p.promptTokens
					: undefined,
		completionTokens:
			typeof usage.completionTokens === "number"
				? usage.completionTokens
				: typeof p.completionTokens === "number"
					? p.completionTokens
					: undefined,
		totalTokens:
			typeof usage.totalTokens === "number"
				? usage.totalTokens
				: typeof p.totalTokens === "number"
					? p.totalTokens
					: undefined,
		// Latency (field is `duration` in the real payloads; expose as durationMs)
		durationMs:
			typeof p.duration === "number"
				? p.duration
				: typeof p.durationMs === "number"
					? p.durationMs
					: undefined,
	};
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

let sinkAttached = false;

/**
 * Attaches the AI debug observability sink.
 *
 * - No-op when `AI_DEBUG` is not `"1"`.
 * - Safe to call multiple times (idempotent after first successful attach).
 * - Returns an unsubscribe function.
 *
 * Gate uses `process.env.AI_DEBUG` directly (not the validated Cloudflare env
 * object, which strips unknown keys) so the flag works reliably in all runtimes.
 */
export function attachAiDebugSink(): () => void {
	// Read directly from process.env — the Cloudflare Workers env object at
	// `@wagesav3/env/server` is typed to the alchemy schema and does NOT expose
	// arbitrary keys like AI_DEBUG, so going through it would always yield
	// undefined.  `process.env` is available in both Node and the Workers
	// runtime (via the Node.js compat layer), and is what the bun/node CLIs set.
	if (typeof process === "undefined" || process.env?.AI_DEBUG !== "1") {
		return () => {};
	}

	// Idempotency guard: don't double-subscribe across hot-reloads
	if (sinkAttached) {
		return () => {};
	}

	sinkAttached = true;

	const cleanups: (() => void)[] = [];

	for (const name of TRACKED) {
		try {
			// `withEventTarget: true` is REQUIRED — it routes events through the
			// internal EventTarget that @tanstack/ai dispatches to unconditionally,
			// bypassing the devtools bus connection requirement.  Without it, the
			// sink would subscribe to a bus that never fires outside a devtools panel.
			// SAFETY: `name` is a member of `TRACKED`, which matches subscribed event names.
			const off = aiEventClient.on(
				name as never,
				(event: { type: string; payload: unknown }) => {
					// The callback arg is `TanStackDevtoolsEvent` = { type, payload, pluginId }
					// NOT the raw payload — extract .payload before projecting.
					const safe: SafeRecord = {
						event: name,
						...project(event.payload),
					};

					// Compact single-line JSON — easy to grep, no multi-line blobs
					console.log("[ai-debug]", JSON.stringify(safe));
				},
				{ withEventTarget: true }
			);

			cleanups.push(off);
		} catch {
			// Event name not supported on this version — skip gracefully
		}
	}

	return () => {
		for (const off of cleanups) {
			off();
		}

		sinkAttached = false;
	};
}
