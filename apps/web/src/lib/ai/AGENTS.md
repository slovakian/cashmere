# AI — OpenRouter via TanStack AI

Server-side OpenRouter integration for the web app. Uses TanStack AI (`chat()`, not Vercel AI SDK).

## Defaults

| Constant | Value                                                  |
| -------- | ------------------------------------------------------ |
| Model    | `openrouter/owl-alpha` (`OPENROUTER_DEFAULT_MODEL`)    |
| Adapter  | `createOpenRouterText` via `createOpenRouterAdapter()` |
| API key  | `env.OPENROUTER_API_KEY` (Cloudflare binding)          |

## Usage

```ts
import { chat } from "@tanstack/ai";
import { createOpenRouterAdapter } from "~/lib/ai";

const stream = chat({
	adapter: createOpenRouterAdapter(),
	messages,
});
```

## Streaming endpoint

- **POST** `/api/ai/chat` — [`src/routes/api/ai/chat.ts`](../../routes/api/ai/chat.ts)
- Requires an authenticated session (Better Auth cookie)
- Returns SSE via `toServerSentEventsResponse()`

## Client (future)

When adding UI, use `@tanstack/ai-react`:

```ts
import { useChat, fetchServerSentEvents } from "@tanstack/ai-react";

useChat({ connection: fetchServerSentEvents("/api/ai/chat") });
```

Place client code under `src/features/ai/`.

## Docs

- [TanStack AI OpenRouter adapter](https://tanstack.com/ai/latest/docs/adapters/openrouter.md)
- Env var: `OPENROUTER_API_KEY` (local: `apps/web/.env`, prod: GitHub secret + Alchemy binding)

## Rules

1. **Never expose the API key to the client.** All `chat()` calls run server-side.
2. **Use `createOpenRouterAdapter()`** — do not instantiate adapters inline in routes.
3. **Protect AI routes** with session checks; OpenRouter calls cost money.
