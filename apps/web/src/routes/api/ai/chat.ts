import { chat, toServerSentEventsResponse } from "@tanstack/ai";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createAuth } from "@wageslav3/auth";
import { serverTools } from "~/features/ai/tools/server";
import { createOpenRouterAdapter } from "~/lib/ai";

function buildSystemPrompt(userName: string | null) {
	const now = new Date().toISOString();
	return [
		`You are the WageSlav3 assistant. The user is ${userName ?? "signed in"}.`,
		`Current server time: ${now}. The user's local timezone offset comes from their messages — assume their times are local unless told otherwise.`,
		`You help users manage their jobs and work sessions. Use the available tools.`,
		`Rules:`,
		`- When the user doesn't specify which job a session is for, default to their active job (omit jobId on create_session).`,
		`- All money fields are integers in the minor unit (cents). 1 dollar = 100.`,
		`- Always confirm what you did in a short, friendly sentence after a tool succeeds.`,
		`- For "I worked X hours" with no times, assume the shift ended now and started X hours ago.`,
		`- Never invent IDs — call list_jobs / list_sessions to look them up.`,
		`- Be concise. Skip preamble like "Sure, I'll..." — just act.`,
	].join("\n");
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

				const abortController = new AbortController();
				const { messages } = await request.json();

				const stream = chat({
					adapter: createOpenRouterAdapter(),
					messages,
					systemPrompts: [buildSystemPrompt(session.user.name ?? null)],
					tools: serverTools,
					abortController,
				});

				return toServerSentEventsResponse(stream, { abortController });
			},
		},
	},
});
