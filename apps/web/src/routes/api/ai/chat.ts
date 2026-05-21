import { chat, toServerSentEventsResponse } from "@tanstack/ai";
import { createFileRoute } from "@tanstack/react-router";

import { createAuth } from "@wageslav3/auth";
import { createOpenRouterAdapter } from "~/lib/ai";

export const Route = createFileRoute("/api/ai/chat")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const session = await createAuth().api.getSession({
					headers: request.headers,
				});
				if (!session) {
					return new Response("Unauthorized", { status: 401 });
				}

				const abortController = new AbortController();
				const { messages } = await request.json();

				const stream = chat({
					adapter: createOpenRouterAdapter(),
					messages,
					abortController,
				});

				return toServerSentEventsResponse(stream, { abortController });
			},
		},
	},
});
