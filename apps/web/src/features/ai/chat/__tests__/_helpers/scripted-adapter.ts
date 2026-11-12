/**
 * Scripted (fake) adapter for `runChatTurn` behavioral tests.
 *
 * `createScriptedAdapter` builds a fake that satisfies the `TextAdapter`
 * contract (`chatStream` yields AG-UI protocol `StreamChunk` events) without
 * touching a real LLM.  Every `ScriptedAction[]` in `turns` is consumed as the
 * script for one underlying `chatStream` call; multi-turn tool loops must
 * supply multiple sequences.
 *
 * Real contract (verified against @tanstack/ai@0.20.1 + @tanstack/ai-openrouter@0.9.5):
 *   - Adapter shape: `{ kind: "text", name: string, model: string, chatStream, structuredOutput }`
 *   - `chatStream` returns `AsyncIterable<StreamChunk>` where `StreamChunk = AGUIEvent`
 *   - AG-UI event types: "RUN_STARTED", "TEXT_MESSAGE_START", "TEXT_MESSAGE_CONTENT",
 *     "TEXT_MESSAGE_END", "TOOL_CALL_START", "TOOL_CALL_ARGS", "TOOL_CALL_END",
 *     "RUN_FINISHED"
 *   - Usage fields on RUN_FINISHED: `promptTokens`, `completionTokens`, `totalTokens`
 *   - Tool-call arguments in TOOL_CALL_ARGS: a JSON **string** in `delta` (not an object)
 *   - Tool-call input in TOOL_CALL_END: the parsed object in `input` (optional shortcut)
 */

import { EventType } from "@tanstack/ai";

import type { createOpenRouterAdapter } from "~/lib/ai";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/** A single scripted action that the fake LLM emits during one turn. */
export type ScriptedAction =
	| { kind: "text"; content: string }
	| {
			kind: "toolCall";
			name: string;
			/** Arguments as a plain object — will be JSON-serialised into TOOL_CALL_ARGS. */
			arguments: Record<string, unknown>;
	  }
	| {
			kind: "end";
			finishReason: "stop" | "tool_calls" | "length";
			usage?: {
				promptTokens: number;
				completionTokens: number;
				totalTokens: number;
			};
	  };

/** Options for `createScriptedAdapter`. */
export interface ScriptedAdapterOptions {
	/**
	 * One entry per underlying `chatStream` call.
	 * A simple one-shot response needs a single `ScriptedAction[]`.
	 * A tool-loop that triggers N re-entries needs N arrays.
	 */
	turns: ScriptedAction[][];
	model?: string;
}

// ---------------------------------------------------------------------------
// Type alias — what runChatTurn expects as `adapter`
// ---------------------------------------------------------------------------

type RealAdapter = ReturnType<typeof createOpenRouterAdapter>;

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Creates a scripted (fake) adapter compatible with `runChatTurn`'s `adapter`
 * option.  Drives `chat()` via the real AG-UI event protocol without calling
 * OpenRouter.
 */
export function createScriptedAdapter(
	opts: ScriptedAdapterOptions
): RealAdapter {
	const turns = [...opts.turns];
	const model = opts.model ?? "test/scripted-model";

	const adapter = {
		kind: "text" as const,
		name: "scripted" as const,
		model,

		// Required by TextAdapter but never called in the test path (no
		// outputSchema).  A minimal throw-stub keeps TypeScript happy.
		structuredOutput: async () => {
			throw new Error("ScriptedAdapter: structuredOutput not supported");
		},

		async *chatStream() {
			const script = turns.shift() ?? [];

			// Generate stable IDs for this invocation.
			const runId = `scripted-run-${Math.random().toString(36).slice(2, 10)}`;
			const threadId = `scripted-thread-${Math.random().toString(36).slice(2, 10)}`;
			const messageId = `scripted-msg-${Math.random().toString(36).slice(2, 10)}`;

			// Emit RUN_STARTED — required by the agent-loop orchestrator.
			yield {
				type: EventType.RUN_STARTED,
				runId,
				threadId,
			} as const;

			let hasTextContent = false;
			let finishAction: Extract<ScriptedAction, { kind: "end" }> | undefined;

			for (const action of script) {
				if (action.kind === "text") {
					if (!hasTextContent) {
						// Open the assistant text message before the first delta.
						yield {
							type: EventType.TEXT_MESSAGE_START,
							messageId,
							role: "assistant",
						} as const;
						hasTextContent = true;
					}

					yield {
						type: EventType.TEXT_MESSAGE_CONTENT,
						messageId,
						delta: action.content,
					} as const;
				} else if (action.kind === "toolCall") {
					const toolCallId = `call_${Math.random().toString(36).slice(2, 10)}`;
					const argsJson = JSON.stringify(action.arguments);

					yield {
						type: EventType.TOOL_CALL_START,
						toolCallId,
						toolCallName: action.name,
						// toolName is the deprecated alias kept for backward compat
						toolName: action.name,
					} as const;

					yield {
						type: EventType.TOOL_CALL_ARGS,
						toolCallId,
						delta: argsJson,
					} as const;

					yield {
						type: EventType.TOOL_CALL_END,
						toolCallId,
						toolCallName: action.name,
						toolName: action.name,
						// input is the shortcut so the ToolCallManager can use the
						// parsed object directly instead of re-parsing delta.
						input: action.arguments,
					} as const;
				} else {
					// kind === "end" — defer until after the loop so we can close
					// any open text message first.
					finishAction = action;
				}
			}

			// Close the text message if we opened one.
			if (hasTextContent) {
				yield {
					type: EventType.TEXT_MESSAGE_END,
					messageId,
				} as const;
			}

			// Emit RUN_FINISHED.
			const fr = finishAction?.finishReason ?? "stop";

			const usage = finishAction?.usage ?? {
				promptTokens: 0,
				completionTokens: 0,
				totalTokens: 0,
			};

			yield {
				type: EventType.RUN_FINISHED,
				runId,
				threadId,
				finishReason: fr,
				usage,
			} as const;
		},
	};

	// The fake only implements the surface chat() touches.  The `as unknown as
	// RealAdapter` cast is intentional — full structural compatibility with the
	// deeply-generic OpenRouterTextAdapter is not needed or achievable here.
	return adapter as unknown as RealAdapter;
}
