# AI — OpenRouter via TanStack AI

Server-side OpenRouter integration for the web app. Uses TanStack AI (`chat()`, not Vercel AI SDK) for chat completions.

## Defaults

| Constant     | Value                                                     |
| ------------ | --------------------------------------------------------- |
| Chat model   | `deepseek/deepseek-v4-flash` (`OPENROUTER_DEFAULT_MODEL`) |
| Chat adapter | `createOpenRouterText` via `createOpenRouterAdapter()`    |
| API key      | `env.OPENROUTER_API_KEY` (Cloudflare binding)             |

## System prompt

Assistant identity and product context live in [`system-prompt.ts`](./system-prompt.ts) (`buildChatSystemPrompt`). The chat route passes this via `systemPrompts` so every model gets the same Seneca grounding (name, developer, product loop) regardless of underlying model personality.

When asking multiple-choice style interview questions, the model should call `suggest_choices` so the UI can render muted choice cards in the thread (users can still type freely).

## Chat usage

```ts
import { runChatTurn } from "~/features/ai/chat";

const stream = runChatTurn({
	messages,
	userName: session.user.name ?? null,
	middleware: [createAiUsageMiddleware(session.user.id)],
	abortController,
});
```

## Streaming endpoint

- **POST** `/api/ai/chat` — [`src/routes/api/ai/chat.ts`](../../routes/api/ai/chat.ts)
- Requires an authenticated session (Better Auth cookie)
- Returns SSE via `toServerSentEventsResponse()`

## Orchestrator

Chat orchestration lives in [`src/features/ai/chat/run-chat-turn.ts`](../../features/ai/chat/run-chat-turn.ts). The HTTP route is a thin shell: it auth-checks, asserts the daily budget, attaches the usage middleware, and pipes `runChatTurn(...)` into `toServerSentEventsResponse`. All chat behavior — system prompt, tools, default adapter — is selected inside `runChatTurn` and can be overridden via its options object (this is what the tests do).

## Observability

[`src/lib/ai/observability.ts`](./observability.ts) attaches `@tanstack/ai-event-client` subscribers when `AI_DEBUG=1` (read from `process.env`). It logs only event names, tool names, finish reasons, token counts, and latencies — never message text or the API key. The chat route calls `attachAiDebugSink()` at import time so the subscription survives across requests in the same worker.

To trace a single turn locally:

```bash
cd apps/web && AI_DEBUG=1 bun run dev
```

## Testing

Three layers, all under `apps/web/src/{lib,features}/ai/**/__tests__`:

1. **Schema + guards (Layer 1)** — `features/ai/tools/__tests__/definitions.test.ts` and `server.test.ts`.
2. **Behavioral (Layer 2)** — `features/ai/chat/__tests__/run-chat-turn.test.ts`.
3. **Real-LLM evals (Layer 3)** — `features/ai/chat/__tests__/interview.eval.ts`. Skipped by default. Run with `bun run test:evals` after putting `OPENROUTER_API_KEY` in the environment.

## Client chat

```ts
import { useChat, fetchServerSentEvents } from "@tanstack/ai-react";

useChat({ connection: fetchServerSentEvents("/api/ai/chat") });
```

Place client code under `src/features/ai/`. Voice / live-transcribe input was removed (WAG-17).

## Pricing model

Different models cost very different per-token amounts. To keep the wallet safe across model swaps without forcing a schema migration every time, we use a **weighted token budget**:

- The daily limit (`AI_USAGE_LIMITS.dailyTokenLimit`, currently 100k) is denominated in **weighted tokens**.
- `recordAiUsage` multiplies raw tokens by `weightFor(model)` before incrementing `AiChatUsageDaily.totalTokens`.
- `AiChatUsageEvent` still stores raw tokens (audit trail / accurate analytics).
- Weights live in [`usage/model-pricing.ts`](./usage/model-pricing.ts). Default weight for unknown models is `2.0` (conservative).

Approximate calibration (OpenRouter list, 2026-11):

| Model                        | `$/Mtok` (in / out) | Weight |
| ---------------------------- | ------------------- | ------ |
| `deepseek/deepseek-v4-flash` | ~$0.09 / $0.18      | 1.0    |
| `mistralai/mistral-nemo`     | ~$0.023 / $0.047    | 1.0    |

## Swapping models

To change `OPENROUTER_DEFAULT_MODEL`:

1. Edit [`constants.ts`](./constants.ts).
2. Add the new model's weight to [`usage/model-pricing.ts`](./usage/model-pricing.ts). If you skip this step the model falls back to `DEFAULT_WEIGHT` (2.0) — safe but blunt.
3. Optionally remove old entries you'll never use again.

## Wallet guards (defense in depth)

1. **Per-user daily budget** — `assertAiUsageAllowed` checks weighted tokens before any OpenRouter call. Limits are **not enforced** in local Alchemy dev stages (`APP_STAGE` is not `prod` or `pr-*`); usage is still tracked and the UI meter still reflects exceeded/warn states.
2. **Server-only API key** — `OPENROUTER_API_KEY` is a Cloudflare binding; never reaches the client.
3. **Session-gated routes** — `/api/ai/chat` requires a Better Auth session.

## Docs

- [TanStack AI OpenRouter adapter](https://tanstack.com/ai/latest/docs/adapters/openrouter.md)
- Env var: `OPENROUTER_API_KEY` (local: `apps/web/.env`, prod: GitHub secret + Alchemy binding)

## Rules

1. **Never expose the API key to the client.** All OpenRouter calls run server-side.
2. **Use `createOpenRouterAdapter()`** for chat — do not instantiate adapters inline in routes.
3. **Protect AI routes** with session checks; OpenRouter calls cost money.
4. **Record usage** for every successful OpenRouter call via `recordAiUsage` so the weighted budget stays accurate.
5. **Update [`model-pricing.ts`](./usage/model-pricing.ts)** whenever you add or change a model.
