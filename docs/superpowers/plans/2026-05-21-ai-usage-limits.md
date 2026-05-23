# AI Chat Token Usage & Daily Limits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Track OpenRouter token usage per user in D1, enforce a 100k daily UTC cap on `/api/ai/chat`, and show a subtle usage meter in the chat sidebar.

**Architecture:** `AiChatUsageDaily` for fast pre-checks; `AiChatUsageEvent` for audit. TanStack AI `createAiUsageMiddleware` accumulates `onUsage` per iteration and `ctx.defer`s a Prisma transaction on finish/abort. `getAiUsageSummary` server fn powers the UI meter.

**Tech Stack:** Prisma (D1/SQLite), TanStack AI middleware, TanStack Start server functions, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-05-21-ai-usage-limits-design.md`

**Branch / worktree:** `feat/ai-usage-limits` at `.worktrees/feat-ai-usage-limits`

---

## File Structure

| Path                                           | Responsibility                                 |
| ---------------------------------------------- | ---------------------------------------------- |
| `packages/db/prisma/schema/ai.prisma`          | Usage models                                   |
| `packages/schemas/src/ai-usage.ts`             | `AiUsageSummary` Zod schema                    |
| `apps/web/src/lib/ai/usage/*`                  | Config, period keys, check, record, middleware |
| `apps/web/src/data/ai/get-ai-usage-summary.ts` | Protected server fn                            |
| `apps/web/src/routes/api/ai/chat.ts`           | Pre-check + middleware wiring                  |
| `apps/web/src/features/ai/usage-meter.tsx`     | Subtle footer UI                               |

---

## Verification

- [ ] `bun run check-types` from repo root
- [ ] `vp check` on touched packages
- [ ] Manual: signed-in chat streams; meter updates; 429 when over limit
