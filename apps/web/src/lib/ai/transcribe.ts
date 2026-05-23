import { env } from "@wageslav3/env/server";

import {
	OPENROUTER_APP_TITLE,
	OPENROUTER_BASE_URL,
	OPENROUTER_TRANSCRIBE_MODEL,
} from "./constants";

export type TranscribeUsage = {
	promptTokens: number;
	completionTokens: number;
	totalTokens: number;
};

export type TranscribeResult = {
	text: string;
	usage: TranscribeUsage;
	requestId: string;
};

type OpenRouterChatResponse = {
	id?: string;
	choices?: Array<{
		message?: { content?: string | Array<{ type?: string; text?: string }> };
	}>;
	usage?: {
		prompt_tokens?: number;
		completion_tokens?: number;
		total_tokens?: number;
	};
};

function audioFormatFromMime(mime: string): string {
	// OpenRouter audio formats: "wav", "mp3", "webm", "ogg", "m4a", "flac".
	const m = mime.toLowerCase();
	if (m.includes("webm")) return "webm";
	if (m.includes("ogg")) return "ogg";
	if (m.includes("wav")) return "wav";
	if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
	if (m.includes("mp4") || m.includes("m4a")) return "m4a";
	if (m.includes("flac")) return "flac";
	return "webm";
}

async function blobToBase64(blob: Blob): Promise<string> {
	const buf = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	const chunk = 0x8000;
	for (let i = 0; i < buf.length; i += chunk) {
		binary += String.fromCharCode(...buf.subarray(i, i + chunk));
	}
	return btoa(binary);
}

function extractText(
	content: OpenRouterChatResponse["choices"][number]["message"]["content"],
): string {
	if (typeof content === "string") return content.trim();
	if (Array.isArray(content)) {
		return content
			.map((p) => (p.type === "text" && typeof p.text === "string" ? p.text : ""))
			.join("")
			.trim();
	}
	return "";
}

/**
 * Sends an audio blob to OpenRouter for transcription using the configured ASR model.
 * The OPENROUTER_API_KEY never leaves the Worker — callers receive only text + usage.
 */
export async function transcribeWithOpenRouter(
	blob: Blob,
	options: { model?: string; signal?: AbortSignal; httpReferer?: string } = {},
): Promise<TranscribeResult> {
	const model = options.model ?? OPENROUTER_TRANSCRIBE_MODEL;
	const format = audioFormatFromMime(blob.type);
	const data = await blobToBase64(blob);

	const res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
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
			messages: [
				{
					role: "user",
					content: [
						{ type: "input_audio", input_audio: { data, format } },
						{
							type: "text",
							text: "Transcribe this audio verbatim. Output only the spoken text, with no extra commentary.",
						},
					],
				},
			],
		}),
	});

	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		throw new Error(`OpenRouter transcribe failed (${res.status}): ${detail.slice(0, 200)}`);
	}

	const json = (await res.json()) as OpenRouterChatResponse;
	const text = extractText(json.choices?.[0]?.message?.content);
	const usage: TranscribeUsage = {
		promptTokens: json.usage?.prompt_tokens ?? 0,
		completionTokens: json.usage?.completion_tokens ?? 0,
		totalTokens: json.usage?.total_tokens ?? 0,
	};
	return { text, usage, requestId: json.id ?? crypto.randomUUID() };
}
