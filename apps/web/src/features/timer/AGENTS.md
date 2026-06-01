# Timer feature

Real-time work timer (the homepage). Zustand store, slices pattern, mounted via a Provider whose initial state comes from the `_main` route loader.

## Slices (`store/slices/`)

- `preferences` — `hourlyWage`, `homeCountryCode`, `comparisonCountryCodes`. **Signed-in:** seeded from the `_main` loader snapshot (`getTimerSnapshot` → DB `user_preferences`); `snapshot.ssrComparisons` (earnings=0) drives the homepage table HTML before hydration — do not rely on Zustand for first paint. Writes go to the server via `persistence.savePreferences` (`updateUserPreferences`). **Anonymous:** localStorage only; SSR shows a fixed-height glitch placeholder (`timer-comparison-placeholder.tsx`), then the store after mount. A signed-in user with no row yet (`snapshot.preferences === null`) loads from localStorage post-mount and migrates it to the DB. Comparison codes are stored raw (JSON in a `TEXT` column) and filtered on read (`getCountry`), so dropping a country from the PPP list never breaks a saved row.
- `job` — `jobs` list + `selectedJobId` from loader (`null` ⇒ manual wage from preferences).
- `session` — one session: `start` / `end` / `reset`; snapshots wage at start.
- `breaks` — in-session pauses: `startBreak` / `endBreak`, at most one open.
- `clock` — `now`, bumped every 250ms by `useTimerClock` while running.

## DI shape

`createTimerStore({ initialState, persistence })`. `initialState` = `getTimerSnapshot` loader data (signed-in: jobs + active Job + live session + breaks; else null). `persistence` = `createServerPersistence(getJobId)` for signed-in users when a job is selected, else `noopPersistence` (in-memory only). Store is created per-Provider (`useState` factory) — no SSR singleton.

## Break model

One session start/end. `Take break`/`Resume` open & close `WorkSessionBreak` rows. **Earnings = session elapsed − break time**, using the frozen wage snapshot (never the live wage). Salary→hourly snapshot rule: see `packages/db/AGENTS.md`.

## SSR / hydration (homepage header)

Zustand state is **not** serialized across the SSR boundary. For signed-in users, homepage header controls (`JobSelector`, `WageEditor`, country/currency row) must not read the store until after hydration.

- Loader: `_main` → `getTimerSnapshot()` (already in place).
- Pure view-model: `deriveTimerSnapshotUi(snapshot)` in `~/data/timer/derive-timer-snapshot-ui.ts` (shared with `createTimerStore` via `resolveSelectedJobId`).
- Bridge hook: `useTimerHeaderUi(snapshot)` — loader snapshot while `signedIn && !hydrated`, then live store (same pattern as `TimerComparison` + `useHydrated`).
- Prefer `timerSnapshot.signedIn` over `useAuth()` for showing the job selector (avoids a client-only auth flash).

## Selectors

`useTimerField.<key>()` are auto-generated raw-state hooks. Derived values are pure `select*` fns wrapped by `use*` hooks (`store/selectors.ts`).

### Earnings currency (live display)

`selectEarningsCurrency` / `useEarningsCurrency` / `useMoneyFormatter` follow this order:

1. **Active session** — `session.wage.currency` (frozen at start; changing job or country must not change formatting mid-session).
2. **Selected job** — `job.currency` when signed in and a job is selected.
3. **Manual / guest** — currency from `homeCountryCode` via `COUNTRIES`.

`selectCountryPickerLocked` / `useCountryPickerLocked`: when true, the homepage hides the country dropdown and shows read-only **Currency** — job pay currency or the session snapshot must not diverge from what the user edits under **Country**.

## Tests

Each test calls `createTimerStore()` with a mock persistence — fresh store per test, so the `__mocks__/zustand` reset pattern is **not** needed.
