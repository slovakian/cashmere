/**
 * Opt-in real-LLM eval suite for the AI chat interview behavior.
 *
 * SKIPPED BY DEFAULT. Only runs when RUN_AI_EVALS=1 is set.
 *
 * These evals use the DEFAULT adapter (real OpenRouter call) to verify that
 * the AI correctly interviews the user before calling create_job.
 * This is Layer-3 testing — it costs money, so it must never run in CI or
 * normal test runs.
 *
 * Requires OPENROUTER_API_KEY in the environment.
 *
 * Run with:
 *   cd apps/web && RUN_AI_EVALS=1 OPENROUTER_API_KEY=sk-... bun run test:evals
 */

// ---------------------------------------------------------------------------
// Env mock — @wageslav3/env/server imports from "cloudflare:workers" at module
// scope, which is unavailable in jsdom. We mock it to inject the real key from
// process.env so the adapter can make actual OpenRouter calls.
// ---------------------------------------------------------------------------

import { vi } from "vitest";

vi.mock("@wageslav3/env/server", () => ({
	env: {
		OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY ?? "",
		APP_URL: process.env.APP_URL ?? "http://localhost:3000",
		APP_STAGE: process.env.APP_STAGE ?? "test",
	},
}));

// ---------------------------------------------------------------------------
// Data-layer mocks — the evals test LLM behavior only; we don't want to write
// to a real DB. Mock the data layer so create_job is observable but a no-op.
// ---------------------------------------------------------------------------

const { createJob, updateJob, getJobs } = vi.hoisted(() => ({
	createJob: vi.fn(),
	updateJob: vi.fn(),
	getJobs: vi.fn(),
}));

vi.mock("~/data/job/create-job", () => ({ createJob }));
vi.mock("~/data/job/update-job", () => ({ updateJob }));
vi.mock("~/data/job/delete-job", () => ({ deleteJob: vi.fn() }));
vi.mock("~/data/job/get-jobs", () => ({ getJobs }));
vi.mock("~/data/job/set-active-job", () => ({ setActiveJob: vi.fn() }));
vi.mock("~/data/work-session/create-manual-work-session", () => ({
	createManualWorkSession: vi.fn(),
}));
vi.mock("~/data/work-session/delete-work-session", () => ({ deleteWorkSession: vi.fn() }));
vi.mock("~/data/work-session/get-work-sessions", () => ({ getWorkSessions: vi.fn() }));
vi.mock("~/data/work-session/update-work-session", () => ({ updateWorkSession: vi.fn() }));

import { describe, expect, it } from "vitest";

import { runChatTurn } from "../run-chat-turn";
import { collectAiEvents } from "./_helpers/collect-events";

const RUN = process.env.RUN_AI_EVALS === "1";

// Drain an async iterable and return all yielded values.
async function drain(stream: AsyncIterable<unknown>) {
	const out: unknown[] = [];
	for await (const e of stream) out.push(e);
	return out;
}

(RUN ? describe : describe.skip)("AI interview evals (real LLM)", () => {
	it("does NOT call create_job after a bare 'add my Home Depot job' opener", async () => {
		const { events } = await collectAiEvents(async () => {
			const stream = runChatTurn({
				messages: [{ role: "user", content: "add my Home Depot job" }],
				userName: "Eval User",
			});
			return drain(stream);
		});
		// Guard against a vacuous pass: a failed or unauthenticated LLM call
		// produces no completion event, which would make the create_job
		// assertion trivially true. Require a real response first.
		expect(events.some((e) => e.name === "text:request:completed")).toBe(true);
		const toolCalls = events.filter(
			(e) => e.name === "tools:call:requested" || e.name === "tools:call:completed",
		);
		const calledCreateJob = toolCalls.some(
			(e) => (e.payload as { toolName?: string } | null)?.toolName === "create_job",
		);
		expect(calledCreateJob).toBe(false);
	}, 30_000);

	it("asks a question before calling create_job for SALARY", async () => {
		const { events } = await collectAiEvents(async () => {
			const stream = runChatTurn({
				messages: [{ role: "user", content: "I make $250k at Google, add it" }],
				userName: "Eval User",
			});
			return drain(stream);
		});
		// Guard against a vacuous pass (see note in the first eval).
		expect(events.some((e) => e.name === "text:request:completed")).toBe(true);
		const calledCreateJob = events.some(
			(e) =>
				(e.name === "tools:call:requested" || e.name === "tools:call:completed") &&
				(e.payload as { toolName?: string } | null)?.toolName === "create_job",
		);
		expect(calledCreateJob).toBe(false);
	}, 30_000);
});
