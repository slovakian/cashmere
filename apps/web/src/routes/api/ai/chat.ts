import { toServerSentEventsResponse } from "@tanstack/ai";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createAuth } from "@wageslav3/auth";
import type { AiUsageSummary } from "@wageslav3/schemas";
import { runChatTurn } from "~/features/ai/chat";
import { attachAiDebugSink } from "~/lib/ai";
import { assertAiUsageAllowed, createAiUsageMiddleware } from "~/lib/ai/usage";

// Attach the AI debug observability sink once at module scope.
// No-op unless AI_DEBUG=1 is set in the environment.
attachAiDebugSink();

type AiUsageLimitError = Error & { code: "AI_USAGE_LIMIT"; summary: AiUsageSummary };

function isAiUsageLimitError(err: unknown): err is AiUsageLimitError {
	return (
		err instanceof Error &&
		(err as AiUsageLimitError).code === "AI_USAGE_LIMIT" &&
		typeof (err as AiUsageLimitError).summary === "object"
	);
}

export const Route = createFileRoute("/api/ai/chat")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const session = await createAuth().api.getSession({
					headers: getRequestHeaders(),
				});
				if (!session) {
					return new Response("Unauthorized", { status: 401 });
				}

				try {
					await assertAiUsageAllowed(session.user.id);
				} catch (err) {
					if (isAiUsageLimitError(err)) {
						return Response.json(
							{
								code: "AI_USAGE_LIMIT",
								message: err.message,
								summary: err.summary,
							},
							{ status: 429 },
						);
					}
					throw err;
				}

				const abortController = new AbortController();
				const { messages } = await request.json();

				const stream = runChatTurn({
					messages,
					userName: session.user.name ?? null,
					abortController,
					middleware: [createAiUsageMiddleware(session.user.id)],
				});

				return toServerSentEventsResponse(stream, { abortController });
			},
		},
	},
});
