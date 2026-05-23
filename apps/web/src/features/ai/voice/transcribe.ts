import type { AiUsageSummary } from "@wageslav3/schemas";

type LimitErrorBody = { code: "AI_USAGE_LIMIT"; message: string; summary: AiUsageSummary };

export class TranscribeLimitError extends Error {
	readonly code = "AI_USAGE_LIMIT" as const;
	readonly summary: AiUsageSummary;
	constructor(body: LimitErrorBody) {
		super(body.message);
		this.name = "TranscribeLimitError";
		this.summary = body.summary;
	}
}

export async function transcribeAudio(blob: Blob, signal: AbortSignal): Promise<string> {
	const form = new FormData();
	form.append("audio", blob, "recording.webm");
	const res = await fetch("/api/ai/transcribe", {
		method: "POST",
		body: form,
		signal,
		credentials: "same-origin",
	});
	if (res.status === 429) {
		const body = (await res.json().catch(() => null)) as LimitErrorBody | null;
		if (body && body.code === "AI_USAGE_LIMIT") throw new TranscribeLimitError(body);
		throw new Error("Daily AI usage limit reached.");
	}
	if (!res.ok) {
		const body = await res.text().catch(() => "");
		throw new Error(body || `Transcription failed (${res.status}).`);
	}
	const data = (await res.json()) as { text?: string };
	return (data.text ?? "").trim();
}
