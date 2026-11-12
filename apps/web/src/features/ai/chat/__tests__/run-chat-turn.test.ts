import { beforeEach, describe, expect, it, vi } from "vitest";

// Data-layer mocks

const { createJob, updateJob, getJobs } = vi.hoisted(() => ({
	createJob: vi.fn<() => Promise<unknown>>(),
	updateJob: vi.fn<() => Promise<unknown>>(),
	getJobs: vi.fn<() => Promise<unknown>>(),
}));

vi.mock(import("~/data/job/create-job"), () => ({ createJob }));

vi.mock(import("~/data/job/update-job"), () => ({ updateJob }));

vi.mock(import("~/data/job/delete-job"), () => ({
	deleteJob: vi.fn<() => Promise<unknown>>(),
}));

vi.mock(import("~/data/job/get-jobs"), () => ({ getJobs }));

vi.mock(import("~/data/job/set-active-job"), () => ({
	setActiveJob: vi.fn<() => Promise<unknown>>(),
}));

vi.mock(import("~/data/work-session/create-manual-work-session"), () => ({
	createManualWorkSession: vi.fn<() => Promise<unknown>>(),
}));

vi.mock(import("~/data/work-session/delete-work-session"), () => ({
	deleteWorkSession: vi.fn<() => Promise<unknown>>(),
}));

vi.mock(import("~/data/work-session/get-work-sessions"), () => ({
	getWorkSessions: vi.fn<() => Promise<unknown>>(),
}));

vi.mock(import("~/data/work-session/update-work-session"), () => ({
	updateWorkSession: vi.fn<() => Promise<unknown>>(),
}));

// ---------------------------------------------------------------------------
// Env mock — adapter.ts does `import { env } from "@wagesav3/env/server"` at
// module scope, so we must mock the module before any import resolves it.
// The scripted adapter is injected, so OPENROUTER_API_KEY is never actually
// used to make a network call — but the import must succeed.
// ---------------------------------------------------------------------------

vi.mock(import("@wagesav3/env/server"), () => ({
	env: {
		OPENROUTER_API_KEY: "test-key",
		APP_URL: "http://localhost:3000",
		APP_STAGE: "test",
	},
}));

// ---------------------------------------------------------------------------
// Subject + helpers
// ---------------------------------------------------------------------------

import { runChatTurn } from "../run-chat-turn";
import { collectAiEvents } from "./_helpers/collect-events";
import { createScriptedAdapter } from "./_helpers/scripted-adapter";

// Drain an async iterable and return all yielded values.
async function drain(stream: AsyncIterable<unknown>) {
	const out: unknown[] = [];

	for await (const e of stream) {
		out.push(e);
	}

	return out;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
	createJob.mockReset();
	updateJob.mockReset();
	getJobs.mockReset();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe(runChatTurn, () => {
	it("streams a plain text reply when the adapter emits text + finish", async () => {
		const adapter = createScriptedAdapter({
			turns: [
				[
					{ kind: "text", content: "hello there" },
					{ kind: "end", finishReason: "stop" },
				],
			],
		});

		const { events } = await collectAiEvents(async () => {
			const stream = runChatTurn({
				adapter,
				messages: [{ role: "user", content: "hi" }],
				userName: "Jason",
			});

			return await drain(stream);
		});

		const names = events.map((e) => e.name);
		// Lifecycle bookends always fire on the text path.
		expect(names).toContain("text:request:started");
		expect(names).toContain("text:request:completed");
		// Content chunk must appear.
		expect(names).toContain("text:chunk:content");
		// No tool calls should have fired.
		expect(names).not.toContain("tools:call:completed");
	});

	it("executes a HOURLY create_job tool call against the mocked data layer", async () => {
		createJob.mockResolvedValueOnce({ id: "job_1" });

		const adapter = createScriptedAdapter({
			turns: [
				// Turn 1: the LLM emits a tool call.
				[
					{
						kind: "toolCall",
						name: "create_job",
						arguments: {
							name: "Home Depot",
							wageType: "HOURLY",
							currency: "USD",
							countryCode: "US",
							hourlyRateMinor: 1800,
						},
					},
					{ kind: "end", finishReason: "tool_calls" },
				],
				// Turn 2: the LLM emits a text reply after the tool result is appended.
				[
					{ kind: "text", content: "Added Home Depot at $18/hr." },
					{ kind: "end", finishReason: "stop" },
				],
			],
		});

		const { events } = await collectAiEvents(async () => {
			const stream = runChatTurn({
				adapter,
				messages: [
					{ role: "user", content: "add a job called Home Depot at $18/hr" },
				],
				userName: "Jason",
			});

			return await drain(stream);
		});

		// The tool must have been executed exactly once.
		expect(createJob).toHaveBeenCalledOnce();
		// Real call shape from server.ts: createJob({ data: { name, wageType, currency, countryCode, hourlyRateMinor, setActive } })
		expect(createJob).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					name: "Home Depot",
					wageType: "HOURLY",
					countryCode: "US",
					hourlyRateMinor: 1800,
				}),
			})
		);

		// tools:call:completed fires after a tool call is dispatched and resolved.
		const names = events.map((e) => e.name);
		expect(names).toContain("tools:call:completed");

		// Verify toolName on the completed event.
		const toolDone = events.find((e) => e.name === "tools:call:completed");
		expect(toolDone).toBeDefined();
		expect((toolDone!.payload as { toolName: string }).toolName).toBe(
			"create_job"
		);
	});

	it("propagates a tool error without crashing the stream, and does NOT call createJob", async () => {
		// SALARY payload missing annualSalaryMinor + annualHours — the guard in
		// server.ts throws synchronously before createJob is ever called.
		const adapter = createScriptedAdapter({
			turns: [
				[
					{
						kind: "toolCall",
						name: "create_job",
						arguments: { name: "X", wageType: "SALARY", currency: "USD" },
					},
					{ kind: "end", finishReason: "tool_calls" },
				],
				[
					{ kind: "text", content: "I hit an error." },
					{ kind: "end", finishReason: "stop" },
				],
			],
		});

		const { events } = await collectAiEvents(async () => {
			const stream = runChatTurn({
				adapter,
				messages: [{ role: "user", content: "make me a salary job" }],
				userName: null,
			});

			return await drain(stream);
		});

		// The tool guard threw, but the agentic loop surfaces it as a tool result
		// rather than crashing the stream.  tools:call:completed fires for both
		// success AND error outcomes (confirmed empirically — tools:result:added
		// was NOT observed to fire).
		expect(events.map((e) => e.name)).toContain("tools:call:completed");

		// The data layer must never have been reached.
		expect(createJob).not.toHaveBeenCalled();
	});
});
