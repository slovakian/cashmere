# Extension ↔ Account Link

**Status:** approved design, awaiting implementation plan
**Date:** 2026-05-21
**Owner:** jason

## Problem

The WXT browser extension is anonymous-only: the user types an hourly wage and currency into the popup, and the content script annotates prices with that. The wageslav3 web app already models a richer `Job` (HOURLY or SALARY, currency, deductions in future) that produces a much more accurate per-time earnings rate.

We want signed-in users to get that real rate inside the extension — without breaking the anonymous flow that anyone can use right now.

## Goals

1. A signed-in wageslav3 user can pick one of their jobs in the extension popup, and the content script annotates prices using that job's gross effective hourly rate, in that job's currency.
2. Anonymous users see today's behavior, unchanged.
3. A signed-in user can choose "No job" and fall back to manual wage entry at any time.
4. Wage and currency are read-only when a job is selected; the source of truth lives on wageslav3.
5. Account changes (login, logout, switching active job, editing a wage on the web) propagate to the extension without a manual refresh.

## Non-goals (v1)

- Net vs gross toggle (no deductions yet; the data shape will accommodate it later).
- Editing jobs from the popup.
- Token-based auth fallback for browsers that block third-party extension cookies (Safari ITP / Firefox strict). Documented limitation.
- Auto-linking anonymous extension preferences into a new account on sign-up.
- Multi-currency annotation on the same page.

## Decisions (already locked)

| Question                        | Decision                                                                                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth mechanism                  | Cookie session via host permission for `wageslav3.procka.org` (and `localhost:3000` in dev). Extension calls `/api/extension/snapshot` with `credentials: "include"`.   |
| Multi-job rate                  | User picks one job at a time in the popup. `null` = manual wage.                                                                                                        |
| Currency mismatch               | Job currency wins silently when a job is selected.                                                                                                                      |
| Manual override while signed-in | None. Wage + currency are read-only when a job is selected. Edit on wageslav3.                                                                                          |
| Sync model                      | Background caches snapshot in `storage.local`; refreshes on install/startup, on popup open, and on signal from a bridge content script running on the wageslav3 origin. |
| No-jobs UX                      | Empty-state CTA + manual-wage fallback enabled.                                                                                                                         |
| Job-selection link to timer     | Seed extension's `selectedJobId` from `activeJobId` once on first sync, then independent.                                                                               |

## Architecture

```
┌─────────────────────────────┐         ┌──────────────────────────┐
│  wageslav3 web (existing)   │         │   extension (WXT)        │
│                             │         │                          │
│  Better Auth /api/auth/*    │◀──cookie│  background (svc worker) │
│  NEW /api/extension/        │         │   • account snapshot     │
│      snapshot               │◀────────│   • caches to storage    │
│  EMIT wageslav3:auth-changed│         │   • broadcasts changes   │
│      window event           │─────────▶ wageslav-bridge content ─▶│
│      (login/logout/job)     │         │  popup (React)           │
└─────────────────────────────┘         │   • signed-in: job picker│
                                        │   • signed-out: manual   │
                                        │  content (annotate)      │
                                        │   • reads cached rate    │
                                        └──────────────────────────┘
```

### New web pieces

- **`apps/web/src/routes/api/extension/snapshot.ts`** — GET, auth-required JSON API.
- **CORS + Better Auth `trustedOrigins`** updated to allow `chrome-extension://<id>` and `moz-extension://<id>` (driven by env, see Configuration).
- **`window.dispatchEvent(new CustomEvent("wageslav3:auth-changed", { detail }))`** wired in after login, logout, `setActiveJob`, and `updateJob` mutations succeed.

### New extension pieces

- **`lib/effective-rate.ts`** — pure function deriving `{ hourlyRate, currency } | null` from a job. Handles HOURLY directly, SALARY via `annualSalaryMinor / annualHours`, returns `null` if salary lacks `annualHours`. Math is lifted from `apps/web/src/lib/format-job-wage.ts`.
- **`lib/account.ts`**
  - `AccountSnapshot` type and `accountSnapshot` storage item (`storage.defineItem<AccountSnapshot | null>("local:wageslav3AccountSnapshot")`).
  - `refreshAccountSnapshot()` — fetches `/api/extension/snapshot`, writes storage, returns null on 401.
  - `resolveActiveWage(settings, snapshot)` → `{ hourlyRate, currency, source: "manual" | "job" | "unavailable" }`. Single function the popup and content script both consume.
- **`entrypoints/wageslav-bridge.content.ts`** — matches the wageslav3 origins only; listens for `window` event, forwards to background via `browser.runtime.sendMessage`.
- **`entrypoints/background.ts`** — registers listeners _synchronously_ (per WXT `svc-register-listeners-synchronously`):
  - `runtime.onInstalled` / `runtime.onStartup` → refresh snapshot, attempt seed.
  - `runtime.onMessage` `account-changed` → refresh.
  - `runtime.onMessage` `refresh-snapshot` → refresh and reply.
- **`entrypoints/popup/App.tsx`** — adds account section (sign-in CTA OR identity + job picker), switches wage/currency to read-only when a job is selected.
- **`entrypoints/content.ts`** — replaces direct settings reads with `resolveActiveWage(settings, snapshot)`; also subscribes to `accountSnapshot.watch`.

### Settings model evolution

`lib/settings.ts` `ExtensionSettings` gains:

```ts
selectedJobId: string | null; // null = manual mode
firstSyncCompleted: boolean; // true once we've seeded selectedJobId
// from activeJobId on the first signed-in snapshot
```

`hourlyRate`, `currencyCode`, `enabled`, `themeMode` are unchanged.

## Data flow

### Sign-in

1. Popup "Sign in" → opens `${WXT_WAGESLAV_ORIGIN}/login?return=extension` in a new tab.
2. User completes Google OAuth; Better Auth cookie is set on the wageslav3 origin.
3. Web app dispatches `wageslav3:auth-changed` (`kind: "login"`).
4. Bridge content script forwards to background.
5. Background `refreshAccountSnapshot()` writes to `storage.local`.
6. On the first snapshot where `firstSyncCompleted === false` and `selectedJobId == null` and `activeJobId != null`, background sets `selectedJobId = activeJobId` and `firstSyncCompleted = true`.
7. Popup (if open) and content scripts re-render via `storage.watch`.

### Popup open

1. Mounts; renders from cached `extensionSettings` + `accountSnapshot` immediately.
2. Fires `{type: "refresh-snapshot"}` to background; UI updates when storage changes.

### Job change on web (`setActiveJob`, `updateJob`)

1. Web emits `wageslav3:auth-changed` after mutation success.
2. Bridge → background → refresh → storage write → all contexts re-render.

### Sign-out

1. Web emits `wageslav3:auth-changed` (`kind: "logout"`).
2. Refresh returns 401 → snapshot cleared to `null`.
3. Popup falls back to manual UI. Settings keep `selectedJobId` so re-login can restore the prior selection if that job still exists.
4. `firstSyncCompleted` stays `true` so re-signing in doesn't blow away the user's later choice.

### Annotation (hot path)

- Content scripts call `resolveActiveWage(settings, snapshot)`. Three outcomes:
  - `manual` — use `settings.hourlyRate` / `settings.currencyCode` (today's behavior).
  - `job` — use derived rate + currency.
  - `unavailable` — pause annotation; popup shows the error inline.
- Zero network calls in the hot path.

## Popup UX states

```
┌─ Signed out ────────────────┐    ┌─ Signed in, no jobs ────────┐
│ [Sign in to wageslav3]      │    │ Signed in as jason@…        │
│  (manual mode below)        │    │ ┌─ No jobs yet ─────────┐  │
│ ☑ Enable Life Cost          │    │ │ Create a job to use    │  │
│ Hourly wage: [$ 20.00 /hr]  │    │ │ your real wage.        │  │
│ Currency:    [USD ▾]        │    │ │ [Create a job on web →]│  │
│ Theme:       [light|dark|·] │    │ └────────────────────────┘  │
└─────────────────────────────┘    │ (manual fallback enabled)   │
                                   │ Hourly wage: [$ 20.00 /hr]  │
                                   │ Currency:    [USD ▾]        │
                                   └─────────────────────────────┘

┌─ Signed in, job selected ───────────────────────────────────────┐
│ Signed in as jason@…   [Sign out]                                │
│ Job: [ Barista (€18/hr)            ▾ ]   [Manage on wageslav3 →] │
│        ├ ☐ No job (set wage manually)                            │
│        ├ ● Barista — €18.00/hr                                   │
│        └ ○ Tutoring — $25.00/hr effective                        │
│ ─────────────────                                                │
│ Wage:     €18.00 / hr  (read-only, from Barista)                 │
│ Currency: EUR          (from Barista)                            │
│ ☑ Enable Life Cost                                               │
│ Theme:    [light|dark|system]                                    │
└──────────────────────────────────────────────────────────────────┘
```

Rules:

- First item in the job select is always **"No job (set wage manually)"** — picking it switches to manual mode.
- Salaried jobs render as `${effectiveHourly}/hr effective`.
- "Enable Life Cost" toggle is independent of sign-in state.
- "Sign in" link is `${WXT_WAGESLAV_ORIGIN}/login?return=extension`. We don't depend on the user re-opening the popup — the bridge picks up the post-login event regardless.
- Salaried job missing `annualHours` shows up in the picker but is greyed out with hint "Set annual hours on wageslav3"; selecting it surfaces the same "unavailable" state.

## Snapshot API contract

`GET /api/extension/snapshot`

- **Auth:** Better Auth session cookie. 401 with empty body if absent.
- **CORS:** `Access-Control-Allow-Credentials: true`, `Access-Control-Allow-Origin` echoed from a configured allowlist of extension origins (env-driven).
- **Response body** (Zod-validated server-side for stability):

```ts
{
  user: { id: string, email: string, name: string, image: string | null },
  activeJobId: string | null,
  jobs: Array<{
    id: string,
    name: string,
    wageType: "HOURLY" | "SALARY",
    hourlyRateMinor: number | null,
    annualSalaryMinor: number | null,
    annualHours: number | null,
    currency: string,
    isActive: boolean,
  }>
}
```

Includes inactive jobs — picker shows them all.

## Configuration

- **`WXT_WAGESLAV_ORIGIN`** (extension build-time env):
  - dev: `http://localhost:3000`
  - prod: `https://wageslav3.procka.org`
- Consumed by `wxt.config.ts` to template `host_permissions` and the bridge content script `matches`, and by `lib/account.ts` to build snapshot/sign-in URLs.
- **`EXTENSION_ALLOWED_ORIGINS`** (web env): comma-separated list of `chrome-extension://<id>` and `moz-extension://<id>` values, used for both Better Auth `trustedOrigins` and the snapshot route's CORS allowlist.

## Error handling

- **Network failure on refresh** — keep stale snapshot; popup shows "Couldn't refresh — using last sync from HH:MM"; annotation continues.
- **401 on refresh** — snapshot cleared to `null`; popup shows signed-out state; settings retain `selectedJobId`.
- **Selected job deleted** — `resolveActiveWage` returns `unavailable`; popup shows "That job was deleted. Pick another."; annotation pauses.
- **Salary job without `annualHours`** — picker greys it out; if it's the current selection, same `unavailable` state.
- **Cookie isolation (Safari ITP, Firefox strict)** — snapshot stays `null`; popup tooltip notes the limitation. v1 lives with this; token fallback can be layered on later without redesign.
- **Service worker context invalidation** — existing `ctx.onInvalidated` cleanup in content script applies; new bridge content script gets the same.

## Testing

Unit tests, vitest, matching existing extension conventions:

- `apps/extension/lib/effective-rate.test.ts` — HOURLY, SALARY w/ annualHours, SALARY w/o annualHours, zero/negative guards.
- `apps/extension/lib/account.test.ts`
  - `resolveActiveWage` matrix over `(signedIn, selectedJobId, snapshot)`.
  - `refreshAccountSnapshot` against `fetch` mock: 200, 401, network error.
- `apps/extension/lib/settings.test.ts` — round-trip of `selectedJobId` and `firstSyncCompleted`.
- Background-script seeding logic extracted into a pure function and unit-tested ("first sync after sign-in seeds `selectedJobId` once").
- `apps/web/src/routes/api/extension/snapshot.test.ts` — auth pass/fail, body shape, CORS headers.

Out of scope for v1: end-to-end browser tests.

## File plan

**New**

- `apps/extension/lib/account.ts`
- `apps/extension/lib/account.test.ts`
- `apps/extension/lib/effective-rate.ts`
- `apps/extension/lib/effective-rate.test.ts`
- `apps/extension/entrypoints/wageslav-bridge.content.ts`
- `apps/web/src/routes/api/extension/snapshot.ts`
- `apps/web/src/routes/api/extension/snapshot.test.ts`

**Modified**

- `apps/extension/wxt.config.ts` — host permissions + bridge entrypoint matches via env.
- `apps/extension/lib/settings.ts` — `selectedJobId`, `firstSyncCompleted`.
- `apps/extension/entrypoints/popup/App.tsx` — account section, job picker, read-only states, error surfaces.
- `apps/extension/entrypoints/background.ts` — synchronous listener registration, snapshot refresh wiring, first-sync seeding.
- `apps/extension/entrypoints/content.ts` — `resolveActiveWage`, subscribe to `accountSnapshot.watch`.
- `apps/web/src/features/auth/*` — emit `wageslav3:auth-changed` on login/logout success.
- `apps/web/src/data/job/*` — emit `wageslav3:auth-changed` on `setActiveJob` / `updateJob` success.
- `packages/env/*` — `EXTENSION_ALLOWED_ORIGINS`.
- `packages/auth/src/index.ts` — append extension origins to `trustedOrigins`.

## Open questions for plan phase

- Exact TanStack Start API-route file convention for `apps/web/src/routes/api/extension/snapshot.ts` (verify against an existing API route in the repo).
- Whether to consolidate the four web-side emit callsites behind a single `notifyExtension()` helper now or inline.
- Whether the bridge content script should use `@webext-core/messaging` or raw `browser.runtime.sendMessage` (one message type — probably raw is fine).
