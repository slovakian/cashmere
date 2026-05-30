# AI — OpenRouter via TanStack AI

Server-side OpenRouter integration for the web app. Uses TanStack AI (`chat()`, not Vercel AI SDK) for chat completions, plus a hand-rolled `fetch` to OpenRouter for audio transcription.

## Defaults

| Constant         | Value                                                             |
| ---------------- | ----------------------------------------------------------------- |
| Chat model       | `openai/gpt-4o-mini-2024-07-18` (`OPENROUTER_DEFAULT_MODEL`)      |
| Transcribe model | `qwen/qwen3-asr-flash-2026-02-10` (`OPENROUTER_TRANSCRIBE_MODEL`) |
| Chat adapter     | `createOpenRouterText` via `createOpenRouterAdapter()`            |
| API key          | `env.OPENROUTER_API_KEY` (Cloudflare binding)                     |

## System prompt

Assistant identity and product context live in [`system-prompt.ts`](./system-prompt.ts) (`buildChatSystemPrompt`). The chat route passes this via `systemPrompts` so every model gets the same WageSlav3 grounding (name, developer, product loop) regardless of underlying model personality.

## Chat usage

```ts
import { chat } from "@tanstack/ai";
import { createOpenRouterAdapter } from "~/lib/ai";
import { buildChatSystemPrompt } from "~/lib/ai/system-prompt";

const stream = chat({
	adapter: createOpenRouterAdapter(),
	messages,
	systemPrompts: [buildChatSystemPrompt(userName)],
});
```

## Streaming endpoint

- **POST** `/api/ai/chat` — [`src/routes/api/ai/chat.ts`](../../routes/api/ai/chat.ts)
- Requires an authenticated session (Better Auth cookie)
- Returns SSE via `toServerSentEventsResponse()`

## Transcription endpoint

- **POST** `/api/ai/transcribe` — [`src/routes/api/ai/transcribe.ts`](../../routes/api/ai/transcribe.ts)
- `multipart/form-data` with a single `audio` field (audio blob)
- Returns `{ text: string }` on success
- Constraints: ≤ `TRANSCRIBE_MAX_SECONDS` (60s) of audio, ≤ `TRANSCRIBE_MAX_BYTES` (25 MB), `webm/opus` is the default the client sends
- Audio is forwarded to OpenRouter's dedicated `/audio/transcriptions` STT endpoint. No audio is persisted on our side.
- Token usage is recorded against the same daily budget as chat (see "Pricing model" below).

Client wrapper: `apps/web/src/features/ai/voice/transcribe.ts` (`transcribeAudio(blob, signal)`).

## Client chat

```ts
import { useChat, fetchServerSentEvents } from "@tanstack/ai-react";

useChat({ connection: fetchServerSentEvents("/api/ai/chat") });
```

Place client code under `src/features/ai/`.

## Pricing model

Different models cost very different per-token amounts. To keep the wallet safe across model swaps without forcing a schema migration every time, we use a **weighted token budget**:

- The daily limit (`AI_USAGE_LIMITS.dailyTokenLimit`, currently 35k) is denominated in **weighted tokens**.
- `recordAiUsage` multiplies raw tokens by `weightFor(model)` before incrementing `AiChatUsageDaily.totalTokens`.
- `AiChatUsageEvent` still stores raw tokens (audit trail / accurate analytics).
- Weights live in [`usage/model-pricing.ts`](./usage/model-pricing.ts). Default weight for unknown models is `2.0` (conservative).

Approximate calibration (2026-05):

| Model                             | `$/Mtok` (in / out)  | Weight |
| --------------------------------- | -------------------- | ------ |
| `openai/gpt-4o-mini-2024-07-18`   | ~$0.15 / $0.60       | 1.0    |
| `mistralai/mistral-nemo`          | ~$0.04 / $0.10       | 1.0    |
| `qwen/qwen3-asr-flash-2026-02-10` | ~$0.000035/sec audio | 2.0    |

If you double-check OpenRouter pricing and find a number is wildly off, update the weight. Rule of thumb: `weight ≈ ceil(model_$/Mtok / baseline_$/Mtok)`. Round up when uncertain.

## Swapping models

To change `OPENROUTER_DEFAULT_MODEL` or `OPENROUTER_TRANSCRIBE_MODEL`:

1. Edit [`constants.ts`](./constants.ts).
2. Add the new model's weight to [`usage/model-pricing.ts`](./usage/model-pricing.ts). If you skip this step the model falls back to `DEFAULT_WEIGHT` (2.0) — safe but blunt.
3. Optionally remove old entries you'll never use again.

That's it. No schema change, no migration.

## When to migrate to USD-cents

The weight system is good enough until one of these is true:

- You're running 4+ active models with very different pricing.
- The product wants explicit "$5/day" or "$0.02/request" UX shown to users.
- Weight maintenance becomes a chore.

At that point: switch the daily limit to cents, change weights to `$/Mtok`, add a `costMicrocents` column to `AiChatUsageDaily`.

## Wallet guards (defense in depth)

1. **Per-user daily budget** — `assertAiUsageAllowed` checks weighted tokens before any OpenRouter call.
2. **Recording cap** — client auto-stops at `TRANSCRIBE_MAX_SECONDS` (60s); server rejects payloads above `TRANSCRIBE_MAX_BYTES` (25 MB).
3. **Server-only API key** — `OPENROUTER_API_KEY` is a Cloudflare binding; never reaches the client.
4. **Session-gated routes** — both `/api/ai/chat` and `/api/ai/transcribe` require a Better Auth session.

## Docs

- [TanStack AI OpenRouter adapter](https://tanstack.com/ai/latest/docs/adapters/openrouter.md)
- Env var: `OPENROUTER_API_KEY` (local: `apps/web/.env`, prod: GitHub secret + Alchemy binding)

## Rules

1. **Never expose the API key to the client.** All OpenRouter calls run server-side.
2. **Use `createOpenRouterAdapter()`** for chat — do not instantiate adapters inline in routes.
3. **Protect AI routes** with session checks; OpenRouter calls cost money.
4. **Record usage** for every successful OpenRouter call via `recordAiUsage` so the weighted budget stays accurate.
5. **Update [`model-pricing.ts`](./usage/model-pricing.ts)** whenever you add or change a model.
