import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createAuth } from "@wageslav3/auth";
import type { AiUsageSummary } from "@wageslav3/schemas";
import { OPENROUTER_TRANSCRIBE_MODEL, TRANSCRIBE_MAX_BYTES } from "~/lib/ai/constants";
import { transcribeWithOpenRouter } from "~/lib/ai/transcribe";
import { assertAiUsageAllowed } from "~/lib/ai/usage/check-usage";
import { recordAiUsage } from "~/lib/ai/usage/record-usage";

type AiUsageLimitError = Error & { code: "AI_USAGE_LIMIT"; summary: AiUsageSummary };

function isAiUsageLimitError(err: unknown): err is AiUsageLimitError {
	return (
		err instanceof Error &&
		(err as AiUsageLimitError).code === "AI_USAGE_LIMIT" &&
		typeof (err as AiUsageLimitError).summary === "object"
	);
}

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
				} catch (err) {
					if (isAiUsageLimitError(err)) {
						return Response.json(
							{ code: "AI_USAGE_LIMIT", message: err.message, summary: err.summary },
							{ status: 429 },
						);
					}
					throw err;
				}

				let form: FormData;
				try {
					form = await request.formData();
				} catch {
					return Response.json({ message: "Expected multipart/form-data." }, { status: 400 });
				}
				const audio = form.get("audio");
				if (!(audio instanceof Blob)) {
					return Response.json({ message: "Missing audio field." }, { status: 400 });
				}
				if (audio.size === 0) {
					return Response.json({ message: "Empty audio." }, { status: 400 });
				}
				if (audio.size > TRANSCRIBE_MAX_BYTES) {
					return Response.json(
						{ message: `Audio exceeds ${TRANSCRIBE_MAX_BYTES} bytes.` },
						{ status: 413 },
					);
				}

				let result;
				try {
					result = await transcribeWithOpenRouter(audio, {
						model: OPENROUTER_TRANSCRIBE_MODEL,
						signal: request.signal,
					});
				} catch (err) {
					console.error("[transcribe] OpenRouter error", err);
					return Response.json({ message: "Transcription failed." }, { status: 502 });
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
					} catch (err) {
						console.error("[transcribe] failed to record usage", err);
					}
				}

				return Response.json({ text: result.text });
			},
		},
	},
});
