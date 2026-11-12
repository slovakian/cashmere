import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getSession: vi.fn<() => Promise<unknown>>(),
	assertAiUsageAllowed: vi.fn<(userId: string) => Promise<unknown>>(),
	recordAiUsage: vi.fn<(input: unknown) => Promise<void>>(),
}));

vi.mock(import("@wagesav3/auth"), () => ({
	createAuth: () => ({ api: { getSession: mocks.getSession } }),
}));

vi.mock(import("@wagesav3/env/server"), () => ({
	env: { OPENROUTER_API_KEY: "test-key", APP_URL: "https://wagesav3.test" },
}));

vi.mock(import("@tanstack/react-start/server"), () => ({
	getRequestHeaders: () => new Headers(),
}));

vi.mock(import("~/lib/ai/usage/check-usage"), () => ({
	assertAiUsageAllowed: mocks.assertAiUsageAllowed,
}));

vi.mock(import("~/lib/ai/usage/record-usage"), () => ({
	recordAiUsage: mocks.recordAiUsage,
}));

import { Route } from "./transcribe";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const handler = (Route.options as any).server.handlers.POST as (ctx: {
	request: Request;
}) => Promise<Response>;

function audioForm(
	blob = new Blob(["fake-audio-bytes"], { type: "audio/webm" })
) {
	const fd = new FormData();
	fd.append("audio", blob, "recording.webm");

	return fd;
}

// jsdom's Request body doesn't round-trip FormData via request.formData(),
// and a Proxy breaks fetch's private #signal slot. Build a plain object that
// looks enough like a Request for the route handler.
function audioRequest(form: FormData = audioForm()): Request {
	const { signal } = new AbortController();

	const fake = {
		method: "POST",
		url: "https://wagesav3.local/api/ai/transcribe",
		headers: new Headers(),
		signal,
		formData: async () => form,
		clone: () => fake,
	};

	return fake as unknown as Request;
}

const fetchSpy = vi.spyOn(globalThis, "fetch");

const defaultMockResponseInit: ResponseInit = { status: 200 };

function mockOpenRouter(
	body: {
		text?: string;
		usage?: {
			input_tokens: number;
			output_tokens: number;
			total_tokens: number;
		};
		generationId?: string;
	},
	init: ResponseInit = defaultMockResponseInit
) {
	const resolvedInit = init ?? defaultMockResponseInit;
	const headers = new Headers(resolvedInit.headers);

	if (body.generationId) {
		headers.set("x-generation-id", body.generationId);
	}

	fetchSpy.mockResolvedValueOnce(
		new Response(
			JSON.stringify({
				text: body.text ?? "",
				usage: body.usage,
			}),
			{ ...resolvedInit, headers }
		)
	);
}

beforeEach(() => {
	mocks.getSession.mockReset();
	mocks.assertAiUsageAllowed.mockReset();
	mocks.recordAiUsage.mockReset();
	fetchSpy.mockReset();
});

afterEach(() => {
	fetchSpy.mockReset();
});

describe("POST /api/ai/transcribe", () => {
	it("returns 401 without a session", async () => {
		mocks.getSession.mockResolvedValue(null);
		const res = await handler({ request: audioRequest() });
		expect(res.status).toBe(401);
	});

	it("returns 429 when the usage limit is exceeded", async () => {
		mocks.getSession.mockResolvedValue({ user: { id: "u1" } });

		const limitErr = Object.assign(new Error("limit"), {
			code: "AI_USAGE_LIMIT",
			summary: { used: 200_000, limit: 200_000 },
		});

		mocks.assertAiUsageAllowed.mockRejectedValue(limitErr);
		const res = await handler({ request: audioRequest() });
		expect(res.status).toBe(429);
		const body = await res.json();
		expect(body.code).toBe("AI_USAGE_LIMIT");
	});

	it("returns 400 when the audio field is missing", async () => {
		mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
		mocks.assertAiUsageAllowed.mockResolvedValue({ status: "ok" });
		const fd = new FormData();
		fd.append("notaudio", "hello");
		const res = await handler({ request: audioRequest(fd) });
		expect(res.status).toBe(400);
	});

	it("returns 400 when the audio blob is empty", async () => {
		mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
		mocks.assertAiUsageAllowed.mockResolvedValue({ status: "ok" });

		const res = await handler({
			request: audioRequest(audioForm(new Blob([], { type: "audio/webm" }))),
		});

		expect(res.status).toBe(400);
	});

	it("transcribes, records usage, and returns text on success", async () => {
		mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
		mocks.assertAiUsageAllowed.mockResolvedValue({ status: "ok" });
		mockOpenRouter({
			text: "hello world",
			usage: { input_tokens: 50, output_tokens: 5, total_tokens: 55 },
			generationId: "req-1",
		});

		const res = await handler({ request: audioRequest() });
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body).toEqual({ text: "hello world" });
		expect(fetchSpy).toHaveBeenCalledOnce();
		const [url, init] = fetchSpy.mock.calls[0];
		expect(url).toEqual(expect.stringContaining("/audio/transcriptions"));
		const headers = (init?.headers ?? {}) as Record<string, string>;
		expect(headers.authorization).toBe("Bearer test-key");
		const fetchBody = init?.body;
		expect(fetchBody).toBeTypeOf("string");
		const payload = JSON.parse(fetchBody as string);
		expect(payload).toMatchObject({
			model: "qwen/qwen3-asr-flash-2026-02-10",
			input_audio: { format: "webm" },
			language: "en",
		});
		expect(payload.input_audio.data).toBeTypeOf("string");
		expect(mocks.recordAiUsage).toHaveBeenCalledWith({
			userId: "u1",
			requestId: "req-1",
			model: "qwen/qwen3-asr-flash-2026-02-10",
			finishReason: "stop",
			usage: { promptTokens: 50, completionTokens: 5, totalTokens: 55 },
		});
	});

	it("returns 502 when OpenRouter responds with an error", async () => {
		mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
		mocks.assertAiUsageAllowed.mockResolvedValue({ status: "ok" });
		fetchSpy.mockResolvedValueOnce(
			new Response("upstream boom", { status: 500 })
		);
		const res = await handler({ request: audioRequest() });
		expect(res.status).toBe(502);
		expect(mocks.recordAiUsage).not.toHaveBeenCalled();
	});

	it("skips recording usage when totalTokens is zero", async () => {
		mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
		mocks.assertAiUsageAllowed.mockResolvedValue({ status: "ok" });
		mockOpenRouter({
			text: "",
			usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
		});

		const res = await handler({ request: audioRequest() });
		expect(res.status).toBe(200);
		expect(mocks.recordAiUsage).not.toHaveBeenCalled();
	});
});
