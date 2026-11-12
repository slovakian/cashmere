import type { AiUsageSummary } from "@wagesav3/schemas";

interface LimitErrorBody {
	code: "AI_USAGE_LIMIT";
	message: string;
	summary: AiUsageSummary;
}

export class TranscribeLimitError extends Error {
	readonly code = "AI_USAGE_LIMIT" as const;
	readonly summary: AiUsageSummary;
	constructor(body: LimitErrorBody) {
		super(body.message);
		this.name = "TranscribeLimitError";
		this.summary = body.summary;
	}
}

export async function transcribeAudio(
	blob: Blob,
	signal: AbortSignal
): Promise<string> {
	const form = new FormData();
	form.append("audio", blob, "recording.webm");

	const res = await fetch("/api/ai/transcribe", {
		method: "POST",
		body: form,
		signal,
		credentials: "same-origin",
	});

	if (res.status === 429) {
		// SAFETY: Server returns JSON `{ code, summary }` for usage-limit responses.
		const body = (await res.json().catch(() => null)) as LimitErrorBody | null;

		if (body && body.code === "AI_USAGE_LIMIT") {
			throw new TranscribeLimitError(body);
		}

		throw new Error("Daily AI usage limit reached.");
	}

	if (!res.ok) {
		const body = await res.text().catch(() => "");
		throw new Error(body || `Transcription failed (${res.status}).`);
	}

	// SAFETY: Successful transcribe route always returns JSON `{ text: string }`.
	const data = (await res.json()) as { text?: string };

	return (data.text ?? "").trim();
}
