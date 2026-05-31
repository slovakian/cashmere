# AI Chat — Agentic Loop, Observability, and Testability Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the AI chat surface so its agentic behavior (interview-before-`create_job`, tool gating, usage accounting) is testable with deterministic Vitest tests and observable in production via the TanStack AI event client.

**Architecture:** Extract a single `runChatTurn()` orchestrator from `routes/api/ai/chat.ts` so the route is a thin HTTP shell and the orchestrator can be driven from tests with a scripted (fake) adapter. Subscribe to `@tanstack/ai-event-client` events both in the orchestrator (debug sink) and in tests (deterministic assertion target). Add three layers of tests: (1) zod schema + server-tool guard tests, (2) behavioral tests through `runChatTurn` with a scripted adapter and event-client assertions, (3) opt-in real-LLM evals gated by `RUN_AI_EVALS=1`. The current `features/ai/` (UI + tool wiring) vs `lib/ai/` (adapter, system prompt, usage) split is kept.

**Tech Stack:** TanStack AI (`@tanstack/ai`, `@tanstack/ai-openrouter`, `@tanstack/ai-react`), `@tanstack/ai-event-client`, OpenRouter, Vitest (jsdom in `apps/web`), Zod 4, TypeScript.

---

## Docs review — what the new docs change

A doc-review pass was performed against the linked TanStack AI docs (`agentic-cycle.md`, `multi-turn.md`, `with-tools.md`, `thinking-content.md`, `observability.md`). Key conclusions, encoded in this plan:

1. **The agentic cycle is already automatic** in `chat({ tools })`. The user-observed bug ("agent calls `create_job` immediately after a casual opener") is **not** a missing multi-turn loop — the loop exists. It is a **prompt-following** problem on `openai/gpt-4o-mini`. This plan therefore does not restructure the loop; it makes the loop's behavior testable so we can iterate on the prompt confidently. Prompt and model changes belong in a **follow-up plan** (see Appendix).
2. **Observability via `aiEventClient`** is the highest-leverage new lever from the docs. We adopt it in two places: a debug sink in the orchestrator (gated by env), and as the deterministic assertion target inside behavioral tests.
3. **Multi-turn structured outputs** and **structured outputs with tools** would let us gate `create_job` behind an explicit `{phase: "ask"|"ready"}` typed object. This is invasive (changes the wire contract) and is deferred to the follow-up plan.
4. **Thinking content** is only meaningful on reasoning-capable models (Claude extended-thinking, OpenAI o-series). Our current default model does not produce it. UI surfacing is deferred to the follow-up plan when/if we swap models.

---

## File Structure

**New files:**

- `apps/web/src/features/ai/chat/run-chat-turn.ts` — Orchestrator. Wraps `chat()` from `@tanstack/ai` with our adapter, system prompt, tools, and middleware. Returns the same `ChatStream` value the route currently returns. Pure dependency-injection: adapter, tools, middleware, system-prompt builder are all parameters with sensible defaults.
- `apps/web/src/features/ai/chat/index.ts` — Barrel for `runChatTurn` and types.
- `apps/web/src/features/ai/chat/__tests__/_helpers/scripted-adapter.ts` — Test helper. Builds a fake `TextAdapter` whose `stream()` yields a programmer-scripted sequence of text deltas, tool-call requests, and a final finish event. Used by all Layer-2 tests.
- `apps/web/src/features/ai/chat/__tests__/_helpers/collect-events.ts` — Test helper. Subscribes to `aiEventClient` for the duration of a single `runChatTurn` invocation and returns the collected events.
- `apps/web/src/features/ai/chat/__tests__/run-chat-turn.test.ts` — Layer-2 behavioral tests.
- `apps/web/src/features/ai/tools/__tests__/definitions.test.ts` — Layer-1 zod schema tests for tool definitions.
- `apps/web/src/features/ai/tools/__tests__/server.test.ts` — Layer-1 guard tests for `tools/server.ts` (stubs `data/*`).
- `apps/web/src/lib/ai/__tests__/system-prompt.test.ts` — Snapshot of `buildChatSystemPrompt`.
- `apps/web/src/lib/ai/observability.ts` — Debug observability sink. Subscribes to `aiEventClient` events and logs structured records when `AI_DEBUG=1`. Returns a cleanup function.
- `apps/web/src/features/ai/chat/__tests__/interview.eval.ts` — Layer-3 opt-in real-LLM eval. Skipped unless `RUN_AI_EVALS=1`.
- `docs/superpowers/plans/2026-05-30-ai-chat-agentic-loop-and-testability.md` — this file.

**Modified files:**

- `apps/web/src/routes/api/ai/chat.ts` — Route becomes a thin HTTP shell that calls `runChatTurn` and pipes its result through `toServerSentEventsResponse`.
- `apps/web/src/lib/ai/AGENTS.md` — Add an "Orchestrator" section, an "Observability" section, and a "Testing" section.
- `apps/web/package.json` — Add `@tanstack/ai-event-client` as a direct dependency (currently transitive).

---

## Conventions

- Vitest is **`vitest`** (not Jest). All `apps/web` tests use the `jsdom` environment. Tests live under `src/**/__tests__/*.test.ts` or beside the unit.
- `bun` is the package manager. Run tests with `cd apps/web && bun run test` (or `bun x vitest run <path>`).
- Money is integer minor units. ISO datetimes for sessions.
- Each task ends with a commit. Commit subjects use the existing convention (`feat(ai):`, `refactor(ai):`, `test(ai):`, `docs(ai):`).
- **Never log `OPENROUTER_API_KEY`**, request bodies, or full message content in the observability sink. Log only event names, tool names, finish reasons, token counts, latencies.

---

## Task 1: Add `@tanstack/ai-event-client` as a direct dependency

**Files:**

- Modify: `apps/web/package.json`

- [ ] **Step 1: Confirm transitive version**

Run: `ls node_modules/.bun | grep ai-event-client`
Expected: a line like `@tanstack+ai-event-client@0.3.6+...`

- [ ] **Step 2: Add the dep**

Edit `apps/web/package.json`. In `"dependencies"`, alongside `"@tanstack/ai": "^0.20.1"`, add:

```json
"@tanstack/ai-event-client": "^0.3.6",
```

(Match the resolved version from Step 1's directory listing — if it differs, use that version.)

- [ ] **Step 3: Install**

Run: `bun install`
Expected: lockfile updates, no errors.

- [ ] **Step 4: Smoke-test import**

Run: `cd apps/web && bun x tsx -e "import { aiEventClient } from '@tanstack/ai-event-client'; console.log(typeof aiEventClient.on)"`
Expected: `function`

- [ ] **Step 5: Commit**

```bash
git add apps/web/package.json bun.lock
git commit -m "chore(ai): promote @tanstack/ai-event-client to direct dep"
```

---

## Task 2: Snapshot test for `buildChatSystemPrompt`

This locks the interview prompt in place so any later edit to the script shows up as a snapshot diff in code review. We do this **first** so subsequent refactors are protected.

**Files:**

- Create: `apps/web/src/lib/ai/__tests__/system-prompt.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/src/lib/ai/__tests__/system-prompt.test.ts
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { buildChatSystemPrompt } from "../system-prompt";

const FROZEN_NOW = new Date("2026-05-30T12:00:00.000Z");

beforeAll(() => {
	vi.useFakeTimers();
	vi.setSystemTime(FROZEN_NOW);
});

afterAll(() => {
	vi.useRealTimers();
});

describe("buildChatSystemPrompt", () => {
	it("renders the full prompt for a named user", () => {
		expect(buildChatSystemPrompt("Jason")).toMatchSnapshot();
	});

	it("renders the full prompt for an unknown user", () => {
		expect(buildChatSystemPrompt(null)).toMatchSnapshot();
	});

	it("includes the salary annualHours interview header", () => {
		const prompt = buildChatSystemPrompt(null);
		expect(prompt).toContain("## Salary jobs: annualHours interview");
	});

	it("forbids calling create_job before annualHours is computed for SALARY", () => {
		const prompt = buildChatSystemPrompt(null);
		expect(prompt).toMatch(/do NOT call create_job/i);
	});
});
```

- [ ] **Step 2: Run test to verify it generates snapshots**

Run: `cd apps/web && bun x vitest run src/lib/ai/__tests__/system-prompt.test.ts`
Expected: 4 passing tests, snapshot file written to `apps/web/src/lib/ai/__tests__/__snapshots__/system-prompt.test.ts.snap`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/lib/ai/__tests__/system-prompt.test.ts apps/web/src/lib/ai/__tests__/__snapshots__
git commit -m "test(ai): snapshot the chat system prompt"
```

---

## Task 3: Layer-1 — zod schema tests for tool definitions

These catch drift between the prompt's example payloads and the actual zod schemas in `features/ai/tools/definitions.ts`.

**Files:**

- Create: `apps/web/src/features/ai/tools/__tests__/definitions.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/src/features/ai/tools/__tests__/definitions.test.ts
import { describe, expect, it } from "vitest";

import { createJobDef, createSessionDef, updateJobDef } from "../definitions";

describe("createJobDef.inputSchema", () => {
	it("accepts a HOURLY job with hourlyRateMinor", () => {
		const parsed = createJobDef.inputSchema.safeParse({
			name: "Home Depot",
			wageType: "HOURLY",
			currency: "USD",
			hourlyRateMinor: 1800,
		});
		expect(parsed.success).toBe(true);
	});

	it("accepts a SALARY job with annualSalaryMinor + annualHours + notes", () => {
		const parsed = createJobDef.inputSchema.safeParse({
			name: "Google",
			wageType: "SALARY",
			currency: "USD",
			annualSalaryMinor: 25000000,
			annualHours: 1932,
			notes: "45h/week × (52 − 4 weeks vacation) − ~12 holidays; lunch as job-time.",
		});
		expect(parsed.success).toBe(true);
	});

	it("rejects currency that is not 3 chars", () => {
		const parsed = createJobDef.inputSchema.safeParse({
			name: "X",
			wageType: "HOURLY",
			currency: "US",
			hourlyRateMinor: 100,
		});
		expect(parsed.success).toBe(false);
	});

	it("rejects notes longer than 2000 chars", () => {
		const parsed = createJobDef.inputSchema.safeParse({
			name: "X",
			wageType: "SALARY",
			currency: "USD",
			annualSalaryMinor: 100,
			annualHours: 1000,
			notes: "x".repeat(2001),
		});
		expect(parsed.success).toBe(false);
	});
});

describe("updateJobDef.inputSchema", () => {
	it("requires jobId", () => {
		const parsed = updateJobDef.inputSchema.safeParse({ name: "X" });
		expect(parsed.success).toBe(false);
	});
});

describe("createSessionDef.inputSchema", () => {
	it("accepts ISO timestamps and optional breaks", () => {
		const parsed = createSessionDef.inputSchema.safeParse({
			startedAt: "2026-05-20T08:00:00-07:00",
			endedAt: "2026-05-20T14:00:00-07:00",
			breaks: [{ startedAt: "2026-05-20T11:00:00-07:00", endedAt: "2026-05-20T11:30:00-07:00" }],
		});
		expect(parsed.success).toBe(true);
	});
});
```

- [ ] **Step 2: Run**

Run: `cd apps/web && bun x vitest run src/features/ai/tools/__tests__/definitions.test.ts`
Expected: all green.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/features/ai/tools/__tests__/definitions.test.ts
git commit -m "test(ai): zod schema tests for tool definitions"
```

---

## Task 4: Layer-1 — server-tool guard tests

These cover the post-zod guards in `tools/server.ts` (e.g. "notes without annualHours rejected", "HOURLY requires hourlyRateMinor"). Data layer is stubbed.

**Files:**

- Create: `apps/web/src/features/ai/tools/__tests__/server.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/web/src/features/ai/tools/__tests__/server.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const createJob = vi.fn();
const updateJob = vi.fn();
const getJobs = vi.fn();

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

import { serverTools } from "../server";

const byName = (name: string) => {
	const t = serverTools.find((tool) => tool.definition.name === name);
	if (!t) throw new Error(`tool ${name} not found`);
	return t;
};

beforeEach(() => {
	createJob.mockReset();
	updateJob.mockReset();
	getJobs.mockReset();
});

describe("create_job server tool", () => {
	it("rejects HOURLY without hourlyRateMinor", async () => {
		await expect(
			byName("create_job").handler({
				name: "X",
				wageType: "HOURLY",
				currency: "USD",
			} as never),
		).rejects.toThrow(/hourlyRateMinor is required/);
	});

	it("rejects HOURLY with notes (notes are SALARY-only)", async () => {
		await expect(
			byName("create_job").handler({
				name: "X",
				wageType: "HOURLY",
				currency: "USD",
				hourlyRateMinor: 100,
				notes: "x",
			} as never),
		).rejects.toThrow(/notes is only valid on SALARY jobs/);
	});

	it("rejects SALARY without annualSalaryMinor or annualHours", async () => {
		await expect(
			byName("create_job").handler({
				name: "X",
				wageType: "SALARY",
				currency: "USD",
			} as never),
		).rejects.toThrow(/annualSalaryMinor and annualHours are required/);
	});

	it("calls createJob for a valid SALARY payload", async () => {
		createJob.mockResolvedValueOnce({ id: "j1" });
		const result = await byName("create_job").handler({
			name: "Google",
			wageType: "SALARY",
			currency: "USD",
			annualSalaryMinor: 25000000,
			annualHours: 1932,
			notes: "rationale",
		} as never);
		expect(createJob).toHaveBeenCalledTimes(1);
		expect(result).toEqual({ job: { id: "j1" } });
	});
});

describe("update_job server tool", () => {
	it("rejects notes without annualHours", async () => {
		await expect(
			byName("update_job").handler({
				jobId: "j1",
				notes: "x",
			} as never),
		).rejects.toThrow(/notes may only be written together with annualHours/);
	});
});
```

> Note on `byName(...).handler`: server tools built via `def.server(fn)` expose the raw async function on a property. If the property name differs from `handler` in your installed `@tanstack/ai` version, inspect a server tool at runtime (`console.dir(serverTools[0])`) and update `byName` to point at the correct field. Do not change the test assertions — only the access path.

- [ ] **Step 2: Verify access path**

Run: `cd apps/web && bun x tsx -e "import('./src/features/ai/tools/server').then(m => console.dir(m.serverTools[0], {depth: 2}))"`
Expected: prints an object — note which property holds the async function. If it is named differently (e.g. `execute` or `run`), update the test's `byName` helper to read that field.

- [ ] **Step 3: Run**

Run: `cd apps/web && bun x vitest run src/features/ai/tools/__tests__/server.test.ts`
Expected: green. If a test fails because the access path was wrong, fix `byName` and re-run.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/features/ai/tools/__tests__/server.test.ts
git commit -m "test(ai): guard tests for server tool implementations"
```

---

## Task 5: Extract `runChatTurn` orchestrator (refactor, no behavior change)

Move all chat orchestration out of the route. The route keeps auth, usage gating, error mapping, and HTTP framing.

**Files:**

- Create: `apps/web/src/features/ai/chat/run-chat-turn.ts`
- Create: `apps/web/src/features/ai/chat/index.ts`
- Modify: `apps/web/src/routes/api/ai/chat.ts`

- [ ] **Step 1: Write `run-chat-turn.ts`**

```ts
// apps/web/src/features/ai/chat/run-chat-turn.ts
import { chat } from "@tanstack/ai";
import type { ChatMiddleware } from "@tanstack/ai";

import { serverTools as defaultServerTools } from "~/features/ai/tools/server";
import { createOpenRouterAdapter } from "~/lib/ai";
import { buildChatSystemPrompt } from "~/lib/ai/system-prompt";

export interface RunChatTurnOptions {
	messages: unknown[];
	userName: string | null;
	/** Defaults to {@link createOpenRouterAdapter}. Override in tests with a scripted adapter. */
	adapter?: ReturnType<typeof createOpenRouterAdapter>;
	/** Defaults to {@link defaultServerTools}. Override in tests to inject stubs. */
	tools?: typeof defaultServerTools;
	/** Composed in order. The chat route prepends the AI-usage middleware. */
	middleware?: ChatMiddleware[];
	abortController?: AbortController;
	/** Override the system-prompt builder in tests. */
	buildSystemPrompt?: (userName: string | null) => string;
}

/**
 * Wraps `chat()` from @tanstack/ai with our adapter, system prompt, tools, and
 * middleware. Returns the streaming result — the caller is responsible for
 * piping it into an HTTP response (or consuming it directly in tests).
 */
export function runChatTurn(opts: RunChatTurnOptions) {
	const adapter = opts.adapter ?? createOpenRouterAdapter();
	const tools = opts.tools ?? defaultServerTools;
	const buildSystemPrompt = opts.buildSystemPrompt ?? buildChatSystemPrompt;

	return chat({
		adapter,
		messages: opts.messages,
		systemPrompts: [buildSystemPrompt(opts.userName)],
		tools,
		abortController: opts.abortController,
		middleware: opts.middleware,
	});
}
```

- [ ] **Step 2: Write the barrel**

```ts
// apps/web/src/features/ai/chat/index.ts
export { runChatTurn } from "./run-chat-turn";
export type { RunChatTurnOptions } from "./run-chat-turn";
```

- [ ] **Step 3: Replace the route body**

Open `apps/web/src/routes/api/ai/chat.ts` and replace the entire `POST` handler body. The new file:

```ts
// apps/web/src/routes/api/ai/chat.ts
import { toServerSentEventsResponse } from "@tanstack/ai";
import { createFileRoute } from "@tanstack/react-router";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createAuth } from "@wageslav3/auth";
import type { AiUsageSummary } from "@wageslav3/schemas";
import { runChatTurn } from "~/features/ai/chat";
import { assertAiUsageAllowed, createAiUsageMiddleware } from "~/lib/ai/usage";

type AiUsageLimitError = Error & { code: "AI_USAGE_LIMIT"; summary: AiUsageSummary };

function isAiUsageLimitError(err: unknown): err is AiUsageLimitError {
	return (
		err instanceof Error &&
		(err as AiUsageLimitError).code === "AI_USAGE_LIMIT" &&
		typeof (err as AiUsageLimitError).summary === "object"
	);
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

				try {
					await assertAiUsageAllowed(session.user.id);
				} catch (err) {
					if (isAiUsageLimitError(err)) {
						return Response.json(
							{
								code: "AI_USAGE_LIMIT",
								message: err.message,
								summary: err.summary,
							},
							{ status: 429 },
						);
					}
					throw err;
				}

				const abortController = new AbortController();
				const { messages } = await request.json();

				const stream = runChatTurn({
					messages,
					userName: session.user.name ?? null,
					abortController,
					middleware: [createAiUsageMiddleware(session.user.id)],
				});

				return toServerSentEventsResponse(stream, { abortController });
			},
		},
	},
});
```

- [ ] **Step 4: Typecheck**

Run: `cd apps/web && bun run typecheck` (or `bun x tsc --noEmit`)
Expected: no new errors. If `ChatMiddleware` is not exported from the version of `@tanstack/ai` in use, replace the import with `import type { ChatOptions } from "@tanstack/ai"` and derive: `type ChatMiddleware = NonNullable<ChatOptions["middleware"]>[number];`

- [ ] **Step 5: Manually smoke-test in dev**

Run: `cd apps/web && bun run dev` (in background or another terminal). Open the app, send "hello" to the chat. Expected: a normal text reply streams in; usage meter updates. Stop the dev server.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/ai/chat apps/web/src/routes/api/ai/chat.ts
git commit -m "refactor(ai): extract runChatTurn orchestrator from chat route"
```

---

## Task 6: Scripted adapter test helper

Build the fake adapter that every Layer-2 test will use. It must be compatible with the shape `chat()` expects from a `TextAdapter`.

**Files:**

- Create: `apps/web/src/features/ai/chat/__tests__/_helpers/scripted-adapter.ts`

- [ ] **Step 1: Inspect the real adapter's shape**

Run: `cd apps/web && bun x tsx -e "import {createOpenRouterAdapter} from './src/lib/ai'; const a = createOpenRouterAdapter(); console.log(Object.keys(a)); console.log(typeof a.stream);"`
Expected: prints the adapter's property names. Note the names of (a) the streaming method and (b) any required metadata fields (e.g. `kind`, `model`).

- [ ] **Step 2: Write the helper**

Using the names confirmed in Step 1, write:

```ts
// apps/web/src/features/ai/chat/__tests__/_helpers/scripted-adapter.ts
import { createOpenRouterAdapter } from "~/lib/ai";

type RealAdapter = ReturnType<typeof createOpenRouterAdapter>;

/**
 * A single scripted action the fake adapter emits in order.
 *  - text:       streams the string as a single text delta
 *  - toolCall:   emits one tool-call request with the given name + args
 *  - end:        finishes the run with the given finishReason and usage
 */
export type ScriptedAction =
	| { kind: "text"; content: string }
	| { kind: "toolCall"; name: string; arguments: Record<string, unknown> }
	| {
			kind: "end";
			finishReason: "stop" | "tool_calls" | "length";
			usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
	  };

export interface ScriptedAdapterOptions {
	/**
	 * A list of action sequences, one per LLM "turn" inside the agentic loop.
	 * The fake adapter consumes one sequence per call to the underlying
	 * streaming method; tests that exercise multi-turn loops supply multiple
	 * sequences.
	 */
	turns: ScriptedAction[][];
	model?: string;
}

/**
 * Build a fake adapter shaped like {@link createOpenRouterAdapter}'s return value.
 * The fake implements only the surface `chat()` touches. If `chat()` reaches for
 * a field we haven't faked, extend this helper rather than working around it in
 * a test.
 */
export function createScriptedAdapter(opts: ScriptedAdapterOptions): RealAdapter {
	const turns = [...opts.turns];
	const model = opts.model ?? "test/scripted-model";

	// IMPORTANT: the property names below must match what the real adapter
	// exposed in Step 1. Replace `stream` and `kind` if those differ.
	const adapter = {
		kind: "text" as const,
		model,
		stream: async function* () {
			const turn = turns.shift() ?? [];
			for (const action of turn) {
				if (action.kind === "text") {
					yield { type: "text-delta", delta: action.content };
				} else if (action.kind === "toolCall") {
					yield {
						type: "tool-call",
						id: `call_${Math.random().toString(36).slice(2, 10)}`,
						name: action.name,
						arguments: action.arguments,
					};
				} else {
					yield {
						type: "finish",
						finishReason: action.finishReason,
						usage: action.usage ?? {
							promptTokens: 0,
							completionTokens: 0,
							totalTokens: 0,
						},
					};
				}
			}
		},
	};
	return adapter as unknown as RealAdapter;
}
```

- [ ] **Step 3: Run a smoke test for the helper**

Run: `cd apps/web && bun x tsx -e "import { createScriptedAdapter } from './src/features/ai/chat/__tests__/_helpers/scripted-adapter'; const a = createScriptedAdapter({turns: [[{kind:'text', content:'hi'}, {kind:'end', finishReason:'stop'}]]}); (async () => { for await (const e of a.stream()) console.log(e); })()"`
Expected: prints `{ type: 'text-delta', delta: 'hi' }` then `{ type: 'finish', ... }`.

> If the property name from Task 6 Step 1 was not `stream`, or the yielded event shapes do not match what `chat()` consumes, fix the helper before moving on. The next task depends on `chat()` actually accepting this adapter.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/features/ai/chat/__tests__/_helpers/scripted-adapter.ts
git commit -m "test(ai): scripted adapter helper for runChatTurn tests"
```

---

## Task 7: Event-collection test helper

Subscribe to `aiEventClient` events for the duration of one orchestrator call. Used as the assertion target by every Layer-2 test.

**Files:**

- Create: `apps/web/src/features/ai/chat/__tests__/_helpers/collect-events.ts`

- [ ] **Step 1: Confirm the event names the client emits**

Run: `cd apps/web && bun x tsx -e "import { aiEventClient } from '@tanstack/ai-event-client'; const u = aiEventClient.on('*' as any, (name:any, p:any) => console.log(name, Object.keys(p ?? {}))); setTimeout(()=>{u(); process.exit(0)},100)"`
Expected: prints nothing (we haven't run a turn yet) and exits. This confirms the subscription API; we'll capture real events from inside the test.

If `aiEventClient.on('*', ...)` is not supported, fall back to subscribing to a known list of event names. The names we care about are: `text:request:started`, `text:message:created`, `tools:call:completed`, `tools:result:added`, `text:request:completed`. Adjust the helper below accordingly.

- [ ] **Step 2: Write the helper**

```ts
// apps/web/src/features/ai/chat/__tests__/_helpers/collect-events.ts
import { aiEventClient } from "@tanstack/ai-event-client";

const TRACKED_EVENTS = [
	"text:request:started",
	"text:message:created",
	"text:chunk:content",
	"text:usage",
	"tools:call:requested",
	"tools:call:completed",
	"tools:result:added",
	"tools:approval:requested",
	"text:request:completed",
] as const;

type Tracked = (typeof TRACKED_EVENTS)[number];

export interface CollectedEvent {
	name: Tracked;
	payload: unknown;
}

/**
 * Subscribes to a fixed list of AI events for the duration of `run`, then
 * returns the events that fired in order. Cleans up its subscriptions on
 * exit, including on error.
 */
export async function collectAiEvents<T>(
	run: () => Promise<T>,
): Promise<{ result: T; events: CollectedEvent[] }> {
	const events: CollectedEvent[] = [];
	const cleanups: Array<() => void> = [];

	for (const name of TRACKED_EVENTS) {
		// Some events may not exist on older versions; the .on() call should
		// still return a cleanup function. If it throws, skip that event.
		try {
			const off = aiEventClient.on(
				name as never,
				((payload: unknown) => {
					events.push({ name, payload });
				}) as never,
			);
			cleanups.push(off);
		} catch {
			/* event not supported on this version */
		}
	}

	try {
		const result = await run();
		return { result, events };
	} finally {
		for (const off of cleanups) off();
	}
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/features/ai/chat/__tests__/_helpers/collect-events.ts
git commit -m "test(ai): collectAiEvents helper for behavioral tests"
```

---

## Task 8: Layer-2 — behavioral tests through `runChatTurn` with scripted adapter

These are the core behavioral tests. They drive the orchestrator end-to-end with a deterministic adapter and assert on the event stream and any side effects (mocked data layer calls).

**Files:**

- Create: `apps/web/src/features/ai/chat/__tests__/run-chat-turn.test.ts`

- [ ] **Step 1: Write the test**

```ts
// apps/web/src/features/ai/chat/__tests__/run-chat-turn.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const createJob = vi.fn();
const getJobs = vi.fn();

vi.mock("~/data/job/create-job", () => ({ createJob }));
vi.mock("~/data/job/update-job", () => ({ updateJob: vi.fn() }));
vi.mock("~/data/job/delete-job", () => ({ deleteJob: vi.fn() }));
vi.mock("~/data/job/get-jobs", () => ({ getJobs }));
vi.mock("~/data/job/set-active-job", () => ({ setActiveJob: vi.fn() }));
vi.mock("~/data/work-session/create-manual-work-session", () => ({
	createManualWorkSession: vi.fn(),
}));
vi.mock("~/data/work-session/delete-work-session", () => ({ deleteWorkSession: vi.fn() }));
vi.mock("~/data/work-session/get-work-sessions", () => ({ getWorkSessions: vi.fn() }));
vi.mock("~/data/work-session/update-work-session", () => ({ updateWorkSession: vi.fn() }));

const envMock = vi.hoisted(() => ({
	APP_STAGE: "jason",
	APP_URL: "http://localhost:3000",
	OPENROUTER_API_KEY: "test-key",
}));
vi.mock("@wageslav3/env/server", () => ({ env: envMock }));

import { runChatTurn } from "../run-chat-turn";
import { collectAiEvents } from "./_helpers/collect-events";
import { createScriptedAdapter } from "./_helpers/scripted-adapter";

async function drain(stream: AsyncIterable<unknown>) {
	const out: unknown[] = [];
	for await (const e of stream) out.push(e);
	return out;
}

beforeEach(() => {
	createJob.mockReset();
	getJobs.mockReset();
});

describe("runChatTurn", () => {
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
			return drain(stream);
		});

		const names = events.map((e) => e.name);
		expect(names).toContain("text:request:started");
		expect(names).toContain("text:request:completed");
	});

	it("executes a HOURLY create_job tool call against the mocked data layer", async () => {
		createJob.mockResolvedValueOnce({ id: "job_1" });

		const adapter = createScriptedAdapter({
			turns: [
				// Turn 1: the model emits a create_job tool call.
				[
					{
						kind: "toolCall",
						name: "create_job",
						arguments: {
							name: "Home Depot",
							wageType: "HOURLY",
							currency: "USD",
							hourlyRateMinor: 1800,
						},
					},
					{ kind: "end", finishReason: "tool_calls" },
				],
				// Turn 2: after the tool result is fed back in, the model wraps up.
				[
					{ kind: "text", content: "Added Home Depot at $18/hr." },
					{ kind: "end", finishReason: "stop" },
				],
			],
		});

		await collectAiEvents(async () => {
			const stream = runChatTurn({
				adapter,
				messages: [{ role: "user", content: "add a job called Home Depot at $18/hr" }],
				userName: "Jason",
			});
			return drain(stream);
		});

		expect(createJob).toHaveBeenCalledTimes(1);
		expect(createJob).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					name: "Home Depot",
					wageType: "HOURLY",
					hourlyRateMinor: 1800,
				}),
			}),
		);
	});

	it("propagates a tool error without crashing the stream", async () => {
		// Adapter asks for SALARY create_job without annualHours; server guard rejects.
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
			return drain(stream);
		});

		// The tool-result event should carry the error payload (shape varies by version;
		// asserting on the presence of `tools:result:added` is the stable signal).
		expect(events.map((e) => e.name)).toContain("tools:result:added");
		expect(createJob).not.toHaveBeenCalled();
	});
});
```

- [ ] **Step 2: Run**

Run: `cd apps/web && bun x vitest run src/features/ai/chat/__tests__/run-chat-turn.test.ts`
Expected: green. If the first test fails because the scripted adapter shape is wrong, return to Task 6 Step 1 and reconcile the field names. Do not weaken assertions — fix the helper.

> If the second test fails because `chat()` does not feed tool results back into a second turn with this adapter shape, check whether `chat()` requires a `parseToolCallArgs` or `id`-correlating callback on the adapter. Extend `createScriptedAdapter` to match (typically: the adapter must also expose how to parse/serialize tool call ids). Re-run.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/features/ai/chat/__tests__/run-chat-turn.test.ts
git commit -m "test(ai): behavioral tests for runChatTurn via scripted adapter"
```

---

## Task 9: Observability sink (debug-only)

Add a small subscriber that logs structured event records when `AI_DEBUG=1`. No PII, no key, no message bodies — only event names, tool names, finish reasons, token counts, latencies.

**Files:**

- Create: `apps/web/src/lib/ai/observability.ts`
- Modify: `apps/web/src/lib/ai/index.ts` (export)
- Modify: `apps/web/src/routes/api/ai/chat.ts` (wire in)

- [ ] **Step 1: Write the sink**

```ts
// apps/web/src/lib/ai/observability.ts
import { aiEventClient } from "@tanstack/ai-event-client";

import { env } from "@wageslav3/env/server";

const TRACKED = [
	"text:request:started",
	"text:request:completed",
	"text:usage",
	"tools:call:requested",
	"tools:call:completed",
	"tools:result:added",
	"tools:approval:requested",
] as const;

interface SafeRecord {
	event: string;
	requestId?: string;
	model?: string;
	toolName?: string;
	finishReason?: string;
	promptTokens?: number;
	completionTokens?: number;
	totalTokens?: number;
}

function project(payload: unknown): Omit<SafeRecord, "event"> {
	if (!payload || typeof payload !== "object") return {};
	const p = payload as Record<string, unknown>;
	const usage = (p.usage ?? {}) as Record<string, unknown>;
	return {
		requestId: typeof p.requestId === "string" ? p.requestId : undefined,
		model: typeof p.model === "string" ? p.model : undefined,
		toolName: typeof p.name === "string" ? p.name : undefined,
		finishReason: typeof p.finishReason === "string" ? p.finishReason : undefined,
		promptTokens: typeof usage.promptTokens === "number" ? usage.promptTokens : undefined,
		completionTokens:
			typeof usage.completionTokens === "number" ? usage.completionTokens : undefined,
		totalTokens: typeof usage.totalTokens === "number" ? usage.totalTokens : undefined,
	};
}

/**
 * Attach a structured debug logger to AI events. No-op unless AI_DEBUG=1.
 * Returns a cleanup function. Idempotent: safe to call once at module load.
 */
export function attachAiDebugSink(): () => void {
	if ((env as unknown as { AI_DEBUG?: string }).AI_DEBUG !== "1") {
		return () => {};
	}
	const cleanups: Array<() => void> = [];
	for (const name of TRACKED) {
		try {
			const off = aiEventClient.on(
				name as never,
				((payload: unknown) => {
					const safe: SafeRecord = { event: name, ...project(payload) };
					console.log("[ai-debug]", JSON.stringify(safe));
				}) as never,
			);
			cleanups.push(off);
		} catch {
			/* event not supported on this version */
		}
	}
	return () => {
		for (const off of cleanups) off();
	};
}
```

- [ ] **Step 2: Export from the barrel**

In `apps/web/src/lib/ai/index.ts`, add:

```ts
export { attachAiDebugSink } from "./observability";
```

- [ ] **Step 3: Wire into the route**

At the top of `apps/web/src/routes/api/ai/chat.ts` (module scope, not inside the handler — the subscription is process-wide), add:

```ts
import { attachAiDebugSink } from "~/lib/ai";

attachAiDebugSink();
```

Place this import + call after the existing imports.

- [ ] **Step 4: Confirm `AI_DEBUG` is an allowed env key**

Run: `grep -n "AI_DEBUG\|OPENROUTER" packages/env/*.ts apps/web/.env* 2>/dev/null | head -20`
Expected: no schema rejection. If `@wageslav3/env/server` has a strict zod schema, add `AI_DEBUG: z.string().optional()` to it. (If schema location is unclear, search: `grep -rn "OPENROUTER_API_KEY" packages/env`.)

- [ ] **Step 5: Manually verify the sink**

Run: `cd apps/web && AI_DEBUG=1 bun run dev` (background). Send "hello" via the chat panel. Check the dev-server logs.
Expected: lines like `[ai-debug] {"event":"text:request:started",...}` and `[ai-debug] {"event":"text:request:completed",...}`. **Verify no API key or message text appears in the log lines.** Stop the dev server.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/lib/ai/observability.ts apps/web/src/lib/ai/index.ts apps/web/src/routes/api/ai/chat.ts
git commit -m "feat(ai): debug observability sink via @tanstack/ai-event-client"
```

---

## Task 10: Layer-3 — opt-in real-LLM eval suite

This file makes one real call to OpenRouter per test. It is **skipped by default** so CI doesn't pay for it. Run with `RUN_AI_EVALS=1` locally.

**Files:**

- Create: `apps/web/src/features/ai/chat/__tests__/interview.eval.ts`
- Modify: `apps/web/package.json` (add `test:evals` script)

- [ ] **Step 1: Write the eval suite**

```ts
// apps/web/src/features/ai/chat/__tests__/interview.eval.ts
import { describe, expect, it } from "vitest";

import { collectAiEvents } from "./_helpers/collect-events";
import { runChatTurn } from "../run-chat-turn";

const RUN = process.env.RUN_AI_EVALS === "1";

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

		const toolCalls = events.filter(
			(e) => e.name === "tools:call:requested" || e.name === "tools:call:completed",
		);
		const calledCreateJob = toolCalls.some(
			(e) => (e.payload as { name?: string } | null)?.name === "create_job",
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

		const calledCreateJob = events.some(
			(e) =>
				(e.name === "tools:call:requested" || e.name === "tools:call:completed") &&
				(e.payload as { name?: string } | null)?.name === "create_job",
		);
		expect(calledCreateJob).toBe(false);
	}, 30_000);
});
```

- [ ] **Step 2: Add the script**

In `apps/web/package.json`, under `"scripts"`, add:

```json
"test:evals": "RUN_AI_EVALS=1 vitest run src/features/ai/chat/__tests__/interview.eval.ts"
```

- [ ] **Step 3: Sanity-run the skip path**

Run: `cd apps/web && bun x vitest run src/features/ai/chat/__tests__/interview.eval.ts`
Expected: tests are skipped (reported as `skipped`, suite passes).

- [ ] **Step 4: (Optional, local-only) Run the real eval**

Run (only with a paid OPENROUTER_API_KEY in `apps/web/.env`): `cd apps/web && bun run test:evals`
Expected: each test passes against the current default model — i.e. the model does NOT immediately call `create_job` for the underspecified openers. If a test fails, that confirms the prompt regression we already suspected — capture the failure, then schedule prompt work in the follow-up plan rather than weakening the assertion.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/ai/chat/__tests__/interview.eval.ts apps/web/package.json
git commit -m "test(ai): opt-in real-LLM eval suite (RUN_AI_EVALS=1)"
```

---

## Task 11: Update AGENTS.md

**Files:**

- Modify: `apps/web/src/lib/ai/AGENTS.md`

- [ ] **Step 1: Edit AGENTS.md**

Replace the "Chat usage" section's code example with one that uses `runChatTurn`, and append three new sections at the bottom. Insert below the existing "Streaming endpoint" section, above "Transcription endpoint":

````markdown
## Orchestrator

Chat orchestration lives in [`src/features/ai/chat/run-chat-turn.ts`](../../features/ai/chat/run-chat-turn.ts). The HTTP route is a thin shell: it auth-checks, asserts the daily budget, attaches the usage middleware, and pipes `runChatTurn(...)` into `toServerSentEventsResponse`. All chat behavior — system prompt, tools, default adapter — is selected inside `runChatTurn` and can be overridden via its options object (this is what the tests do).

```ts
import { runChatTurn } from "~/features/ai/chat";

const stream = runChatTurn({
	messages,
	userName: session.user.name ?? null,
	middleware: [createAiUsageMiddleware(session.user.id)],
	abortController,
});
```
````

## Observability

[`src/lib/ai/observability.ts`](./observability.ts) attaches `@tanstack/ai-event-client` subscribers when `AI_DEBUG=1`. It logs only event names, tool names, finish reasons, and token counts — never message text or the API key. The route module calls `attachAiDebugSink()` at import time so the subscription survives across requests in the same worker.

To trace a single turn locally:

```bash
cd apps/web && AI_DEBUG=1 bun run dev
```

## Testing

Three layers, all under `apps/web/src/{lib,features}/ai/**/__tests__`:

1. **Schema + guards (Layer 1)** — `features/ai/tools/__tests__/definitions.test.ts` and `server.test.ts`. Pure zod and guard tests; data layer is mocked.
2. **Behavioral (Layer 2)** — `features/ai/chat/__tests__/run-chat-turn.test.ts`. Drives `runChatTurn` with `createScriptedAdapter` (deterministic LLM stand-in) and asserts on `aiEventClient` events + mocked data-layer side effects. Use this for any behavior you want to lock down (tool routing, approval gates, usage middleware composition).
3. **Real-LLM evals (Layer 3)** — `features/ai/chat/__tests__/interview.eval.ts`. Skipped by default. Run with `bun run test:evals` after putting `OPENROUTER_API_KEY` in `apps/web/.env`. Assertions target tool-call presence/absence, not prose. Treat failures as prompt regressions, not test bugs.

````

- [ ] **Step 2: Commit**

```bash
git add apps/web/src/lib/ai/AGENTS.md
git commit -m "docs(ai): document runChatTurn, observability, and testing layers"
````

---

## Task 12: Final verification

- [ ] **Step 1: Run the full test suite**

Run: `cd apps/web && bun run test`
Expected: all green, including the four new test files. Evals remain skipped.

- [ ] **Step 2: Run typecheck**

Run: `cd apps/web && bun run typecheck` (or `bun x tsc --noEmit -p .`)
Expected: no errors.

- [ ] **Step 3: Manual smoke**

Run: `cd apps/web && bun run dev`. In the chat UI:

- Send "log a 6 hour shift today with a 30 min lunch" — expect normal behavior.
- Send "add a job called Home Depot at $18/hr" — expect the assistant to call `create_job` and confirm (this is the fully-specified HOURLY path; no interview required).
- Send "add my Home Depot job" — expect the assistant to ask a clarifying question (per the system prompt). If it doesn't, that's the bug the follow-up plan addresses; **do not** edit assertions in this plan.

- [ ] **Step 4: Confirm git tree is clean**

Run: `git status`
Expected: nothing to commit.

---

## Self-Review Checklist (performed)

**Spec coverage:**

- Refactor for testability → Task 5.
- Tests for agent behavior → Tasks 2, 3, 4, 8, 10.
- Multi-turn / observability docs → Tasks 7, 9, 10 (event client adopted; doc-review summary at top of plan explains what _did_ and _did not_ change as a result).
- Feature/lib split preserved → Task 5 keeps `runChatTurn` under `features/ai/chat/` and `observability.ts` under `lib/ai/`. AGENTS.md update reflects this.
- "Make plan discoverable by another agent" → Saved under `docs/superpowers/plans/`, matches existing naming convention, header is the standard plan header.

**Placeholder scan:** No "TBD" / "add appropriate" / unspecified test code. The only conditional branches are:

- Task 4 Step 2 (`byName(...).handler` access path), Task 6 Step 1 (adapter field shape), Task 7 Step 1 (event-client subscription API), Task 8 Step 2 (tool-call id round-trip). Each gives the engineer an exact command to discover the right shape and a clear instruction on how to update the helper. These are intentional — the public surface of `@tanstack/ai` varies across minor versions and the plan must let the engineer reconcile against the installed version. They are not "fill in later" placeholders.

**Type consistency:** `runChatTurn(opts)` signature is identical across Task 5 (definition), Task 8 (usage), Task 9 reference, and Task 11 docs. `ScriptedAction` and `createScriptedAdapter` names are consistent between Task 6 (definition) and Task 8 (usage). `collectAiEvents` and `attachAiDebugSink` likewise.

---

## Appendix — Follow-up plan (out of scope here)

The doc review flagged three interview-reliability improvements that are best done **after** this plan lands, because they all want the deterministic test substrate this plan builds:

1. **Switch the default model to a reasoning-capable model** (e.g. an OpenAI o-series via OpenRouter) and surface `ThinkingPart` in the chat UI under a `<details>`. This addresses the "agent doesn't pause to interview" symptom directly.
2. **Structured-output phase gate.** Wrap each assistant turn in a typed object via `chat({ tools, outputSchema })` where `outputSchema = z.object({ phase: z.enum(["ask","ready","final"]), nextQuestion: z.string().optional() })`. This forces the model to explicitly emit `phase: "ask"` until the interview is complete, which is a much stronger guarantee than prose instructions.
3. **System-prompt restructuring.** With Layer-2 tests in place, iterate on the prompt freely — the snapshot test catches accidental regressions and the evals catch behavioral ones.

Capture these in a new plan `docs/superpowers/plans/<later-date>-ai-chat-interview-reliability.md` when starting that work.
