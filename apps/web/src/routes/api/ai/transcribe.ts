import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createAuth } from "@wagesav3/auth";
import {
	OPENROUTER_TRANSCRIBE_MODEL,
	TRANSCRIBE_MAX_BYTES,
} from "~/lib/ai/constants";
import { transcribeWithOpenRouter } from "~/lib/ai/transcribe";
import {
	AiUsageLimitError,
	assertAiUsageAllowed,
} from "~/lib/ai/usage/check-usage";
import { recordAiUsage } from "~/lib/ai/usage/record-usage";

export const Route = createFileRoute("/api/ai/transcribe")({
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

				let form: FormData;

				try {
					form = await request.formData();
				} catch {
					return Response.json(
						{ message: "Expected multipart/form-data." },
						{ status: 400 }
					);
				}

				const audio = form.get("audio");

				if (!(audio instanceof Blob)) {
					return Response.json(
						{ message: "Missing audio field." },
						{ status: 400 }
					);
				}

				if (audio.size === 0) {
					return Response.json({ message: "Empty audio." }, { status: 400 });
				}

				if (audio.size > TRANSCRIBE_MAX_BYTES) {
					return Response.json(
						{ message: `Audio exceeds ${TRANSCRIBE_MAX_BYTES} bytes.` },
						{ status: 413 }
					);
				}

				let result;

				try {
					result = await transcribeWithOpenRouter(audio, {
						model: OPENROUTER_TRANSCRIBE_MODEL,
						signal: request.signal,
					});
				} catch (error) {
					console.error("[transcribe] OpenRouter error", error);

					return Response.json(
						{ message: "Transcription failed." },
						{ status: 502 }
					);
				}

				if (result.usage.totalTokens > 0) {
					try {
						await recordAiUsage({
							userId: session.user.id,
							requestId: result.requestId,
							model: OPENROUTER_TRANSCRIBE_MODEL,
							finishReason: "stop",
							usage: result.usage,
						});
					} catch (error) {
						console.error("[transcribe] failed to record usage", error);
					}
				}

				return Response.json({ text: result.text });
			},
		},
	},
});
