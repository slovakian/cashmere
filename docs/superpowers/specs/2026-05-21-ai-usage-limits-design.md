# AI Chat Token Usage & Daily Limits

**Status:** approved
**Date:** 2026-05-21
**Owner:** jason

## Problem

Signed-in users can chat with the WageSlav3 assistant via OpenRouter. There is no tracking of token consumption and no enforcement of usage caps, which creates unbounded API cost risk.

## Goals

1. Persist per-user token usage in D1 (Prisma) with model metadata for observability.
2. Enforce a configurable **daily** token budget (100,000 tokens for launch).
3. Expose a lightweight usage summary API for the UI.
4. Show usage subtly in the chat sidebar (not distracting).
5. Design limits so additional windows (e.g. per auth session) can be added without schema churn.

## Non-goals (v1)

- Per-model limits or cost-in-dollars accounting.
- Admin dashboards or user-editable quotas.
- Cloudflare RateLimit / KV counters (D1 is source of truth).
- Hard reservation of estimated tokens before a request (optimistic pre-check only).

## Decisions

| Question                | Decision                                                                |
| ----------------------- | ----------------------------------------------------------------------- |
| Storage                 | D1 via Prisma                                                           |
| Limit window            | UTC calendar day (`YYYY-MM-DD` period key)                              |
| Daily cap               | 100,000 total tokens                                                    |
| Enforcement             | Pre-check aggregate before `chat()`; record after stream via middleware |
| Multi-iteration (tools) | Sum all `onUsage` callbacks per request; one DB write on finish/abort   |
| Overshoot               | Last request before cap may exceed slightly; acceptable                 |
| UI placement            | Footer of right Insights column, mono 10px, no modal                    |

## Data model

### `AiChatUsageDaily` (`ai_chat_usage_daily`)

Running totals for fast limit checks.

- `userId` + `periodDate` (UTC `YYYY-MM-DD`) — `@@unique`
- `promptTokens`, `completionTokens`, `totalTokens` (Int, default 0)
- `updatedAt`

### `AiChatUsageEvent` (`ai_chat_usage_event`)

Append-only audit row per chat run.

- `userId`, `requestId` (from middleware ctx)
- `model` (nullable string)
- token ints, `finishReason` (nullable)
- `createdAt`

Both cascade-delete with `User`.

## Enforcement flow

```
POST /api/ai/chat
  → session required
  → read AiChatUsageDaily for today
  → if totalTokens >= 100_000 → 429 JSON
  → chat({ middleware: [usageMiddleware(userId)] })
  → SSE stream
```

Middleware (`createAiUsageMiddleware`):

- `onUsage`: accumulate prompt/completion/total per iteration
- `onFinish` / `onAbort`: `ctx.defer(() => transaction(event create + daily upsert increment))`

## UI

`getAiUsageSummary` server function returns `{ used, limit, percent, periodKey, resetsAt, status }`.

`AiUsageMeter` in chat panel footer: hidden below 80% usage; at 80%+ shows a subtle amber warning (`approaching daily limit · 82k / 100k`); at 100% shows `daily limit reached · resets midnight utc`. Refresh on `useChat` `onFinish`.

## Error contract

429 body: `{ code: "AI_USAGE_LIMIT", message, summary }`. Client shows `error.message` in existing chat error area.

## Configuration

`apps/web/src/lib/ai/usage/config.ts`:

- `dailyTokenLimit: 100_000`
- `warnAtPercent: 0.8`
- `window: "daily"`

Future session limits: new period key strategy + same tables.
