import { toServerSentEventsResponse } from "@tanstack/ai";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createAuth } from "@wagesav3/auth";
import { runChatTurn } from "~/features/ai/chat";
import { attachAiDebugSink } from "~/lib/ai";
import {
	AiUsageLimitError,
	assertAiUsageAllowed,
	createAiUsageMiddleware,
} from "~/lib/ai/usage";

// Attach the AI debug observability sink once at module scope.
// No-op unless AI_DEBUG=1 is set in the environment.
attachAiDebugSink();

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
				} catch (error) {
					if (error instanceof AiUsageLimitError) {
						return Response.json(
							{
								code: "AI_USAGE_LIMIT",
								message: error.message,
								summary: error.summary,
							},
							{ status: 429 }
						);
					}

					throw error;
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
