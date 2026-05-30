import { chat } from "@tanstack/ai";
import type { ChatMiddleware } from "@tanstack/ai";

import { serverTools as defaultServerTools } from "~/features/ai/tools/server";
import { createOpenRouterAdapter } from "~/lib/ai";
import { buildChatSystemPrompt } from "~/lib/ai/system-prompt";

type ChatMessages = NonNullable<Parameters<typeof chat>[0]["messages"]>;

export interface RunChatTurnOptions {
	messages: ChatMessages;
	userName: string | null;
	/** Defaults to {@link createOpenRouterAdapter}. Override in tests with a scripted adapter. */
	adapter?: ReturnType<typeof createOpenRouterAdapter>;
	/** Defaults to {@link defaultServerTools}. Override in tests to inject stubs. */
	tools?: typeof defaultServerTools;
	/** Composed in order. The chat route prepends the AI-usage middleware. */
	middleware?: ChatMiddleware[];
	abortController?: AbortController;
	/** Override the system-prompt builder in tests. */
	buildSystemPrompt?: (userName: string | null) => string;
}

/**
 * Wraps `chat()` with project defaults (adapter, tools, system prompt) while
 * exposing all seams as overridable options for testing. The caller is
 * responsible for piping the returned async iterable into an HTTP response
 * (via `toServerSentEventsResponse`) or consuming it directly in tests.
 */
export function runChatTurn(opts: RunChatTurnOptions) {
	const adapter = opts.adapter ?? createOpenRouterAdapter();
	const tools = opts.tools ?? defaultServerTools;
	const buildSystemPrompt = opts.buildSystemPrompt ?? buildChatSystemPrompt;

	return chat({
		adapter,
		messages: opts.messages,
		systemPrompts: [buildSystemPrompt(opts.userName)],
		tools,
		abortController: opts.abortController,
		middleware: opts.middleware,
	});
}
