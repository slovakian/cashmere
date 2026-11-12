import { env } from "@wagesav3/env/server";

import {
	OPENROUTER_APP_TITLE,
	OPENROUTER_BASE_URL,
	OPENROUTER_TRANSCRIBE_MODEL,
} from "./constants";

export interface TranscribeUsage {
	promptTokens: number;
	completionTokens: number;
	totalTokens: number;
}

export interface TranscribeResult {
	text: string;
	usage: TranscribeUsage;
	requestId: string;
}

interface OpenRouterSttResponse {
	text?: string;
	usage?: {
		input_tokens?: number;
		output_tokens?: number;
		total_tokens?: number;
	};
}

function audioFormatFromMime(mime: string): string {
	// OpenRouter audio formats: "wav", "mp3", "webm", "ogg", "m4a", "flac".
	const m = mime.toLowerCase();

	if (m.includes("webm")) {
		return "webm";
	}

	if (m.includes("ogg")) {
		return "ogg";
	}

	if (m.includes("wav")) {
		return "wav";
	}

	if (m.includes("mpeg") || m.includes("mp3")) {
		return "mp3";
	}

	if (m.includes("mp4") || m.includes("m4a")) {
		return "m4a";
	}

	if (m.includes("flac")) {
		return "flac";
	}

	return "webm";
}

async function blobToBase64(blob: Blob): Promise<string> {
	const buf = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	const chunk = 0x80_00;

	for (let i = 0; i < buf.length; i += chunk) {
		binary += String.fromCharCode(...buf.subarray(i, i + chunk));
	}

	return btoa(binary);
}

/**
 * Sends an audio blob to OpenRouter for transcription using the configured ASR model.
 * Uses the dedicated STT endpoint (not chat completions). The OPENROUTER_API_KEY never
 * leaves the Worker — callers receive only text + usage.
 */
export async function transcribeWithOpenRouter(
	blob: Blob,
	options: { model?: string; signal?: AbortSignal; httpReferer?: string } = {}
): Promise<TranscribeResult> {
	const model = options.model ?? OPENROUTER_TRANSCRIBE_MODEL;
	const format = audioFormatFromMime(blob.type);
	const data = await blobToBase64(blob);

	const res = await fetch(`${OPENROUTER_BASE_URL}/audio/transcriptions`, {
		method: "POST",
		signal: options.signal,
		headers: {
			"content-type": "application/json",
			authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
			"http-referer": options.httpReferer ?? env.APP_URL,
			"x-title": OPENROUTER_APP_TITLE,
		},
		body: JSON.stringify({
			model,
			input_audio: { data, format },
			language: "en",
		}),
	});

	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		throw new Error(
			`OpenRouter transcribe failed (${res.status}): ${detail.slice(0, 200)}`
		);
	}

	// SAFETY: OpenRouter STT responses match `OpenRouterSttResponse` on HTTP 200.
	const json = (await res.json()) as OpenRouterSttResponse;

	const usage: TranscribeUsage = {
		promptTokens: json.usage?.input_tokens ?? 0,
		completionTokens: json.usage?.output_tokens ?? 0,
		totalTokens: json.usage?.total_tokens ?? 0,
	};

	return {
		text: (json.text ?? "").trim(),
		usage,
		requestId: res.headers.get("x-generation-id") ?? crypto.randomUUID(),
	};
}
