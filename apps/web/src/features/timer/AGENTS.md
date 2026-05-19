# Timer feature

Real-time work timer (the homepage). Zustand store, slices pattern, mounted via a Provider whose initial state comes from the `_main` route loader.

## Slices (`store/slices/`)

- `preferences` — anonymous wage source (`hourlyWage`, `homeCountryCode`); rehydrated from localStorage after mount.
- `job` — `jobs` list + `selectedJobId` from loader (`null` ⇒ manual wage from preferences).
- `session` — one session: `start` / `end` / `reset`; snapshots wage at start.
- `breaks` — in-session pauses: `startBreak` / `endBreak`, at most one open.
- `clock` — `now`, bumped every 250ms by `useTimerClock` while running.

## DI shape

`createTimerStore({ initialState, persistence })`. `initialState` = `getTimerSnapshot` loader data (signed-in: jobs + active Job + live session + breaks; else null). `persistence` = `createServerPersistence(getJobId)` for signed-in users when a job is selected, else `noopPersistence` (in-memory only). Store is created per-Provider (`useState` factory) — no SSR singleton.

## Break model

One session start/end. `Take break`/`Resume` open & close `WorkSessionBreak` rows. **Earnings = session elapsed − break time**, using the frozen wage snapshot (never the live wage). Salary→hourly snapshot rule: see `packages/db/AGENTS.md`.

## Selectors

`useTimerField.<key>()` are auto-generated raw-state hooks. Derived values are pure `select*` fns wrapped by `use*` hooks (`store/selectors.ts`).

## Tests

Each test calls `createTimerStore()` with a mock persistence — fresh store per test, so the `__mocks__/zustand` reset pattern is **not** needed.
