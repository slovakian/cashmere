# Settings

Settings live in [`apps/extension/lib/settings.ts`](../../apps/extension/lib/settings.ts),
stored in `storage.local` under `local:wageslav3ExtensionSettings`.
`normalizeExtensionSettings(partial)` validates and fills defaults for any stored
shape, so a missing or corrupt field never crashes the engine.

Any change to a setting triggers a **full reset** in the content script (stop →
re-read → rescan), so edits take effect immediately and cleanly.

## Fields

| Setting              | Type                      | Default          | What it does                                                                                 |
| -------------------- | ------------------------- | ---------------- | -------------------------------------------------------------------------------------------- |
| `enabled`            | boolean                   | `true`           | Master switch. When off, no annotation.                                                      |
| `hourlyRate`         | number                    | `20`             | Manual wage (used when no job selected). Must be > 0.                                        |
| `currencyCode`       | string                    | `"USD"`          | Wage currency; also the global default for resolving ambiguous symbols.                      |
| `themeMode`          | `light`/`dark`/`system`   | `"dark"`         | Popup appearance only.                                                                       |
| `selectedJobId`      | string \| null            | `null`           | When signed in, annotate using this job's rate/currency instead of the manual wage.          |
| `firstSyncCompleted` | boolean                   | `false`          | Internal: seeded `selectedJobId` from the account's active job once on first sign-in.        |
| `displayFormat`      | `hoursMinutes`/`workDays` | `"hoursMinutes"` | Badge format: `(34h 15m)` vs `(4.2 work days)`.                                              |
| `minThreshold`       | number                    | `0`              | Skip prices below this amount (in the wage currency) to reduce clutter.                      |
| `convertForeign`     | boolean                   | `true`           | When off, only the wage currency is annotated; foreign prices are skipped.                   |
| `symbolDefaults`     | `Record<string,string>`   | `{}`             | Per-symbol currency overrides, e.g. `{ "$": "CAD" }`. Used in the resolution chain.          |
| `fxOverrides`        | `Record<string,number>`   | `{}`             | User FX rate overrides (units per USD) merged over the bundled table.                        |
| `blockedDomains`     | `string[]`                | `[]`             | Hostnames the engine never runs on (banking, dashboards). Matches the host or any subdomain. |

## Validation notes

- `hourlyRate` ≤ 0 or non-finite → reset to the default (20).
- `currencyCode` is normalised through the currency list; unknown → `USD`.
- `minThreshold` < 0 or non-finite → clamped to 0.
- `symbolDefaults` keeps only string values; `fxOverrides` keeps only finite
  positive numbers; `blockedDomains` keeps only non-empty strings. Invalid entries
  are silently dropped.

## Where settings come from

- The **popup** ([`entrypoints/popup/App.tsx`](../../apps/extension/entrypoints/popup/App.tsx))
  edits wage, currency, job selection, and theme today.
- When signed in, the **account snapshot** can override the wage via the selected
  job (see [conversion-and-wage.md](./conversion-and-wage.md)).

> **Not yet surfaced in the popup UI:** `displayFormat`, `minThreshold`,
> `convertForeign`, `symbolDefaults`, `fxOverrides`, and `blockedDomains` are
> implemented, validated, and consumed by the engine, but the popup controls for
> them are Phase 4 work. They can be set programmatically/storage today.

## A note on where the schema lives

The spec suggested the settings shape live in `@wageslav3/schemas` so web and
extension agree. It currently lives **extension-local** to avoid touching the web
sign-in sync path. Moving it into the shared package is a sensible follow-up if you
want signed-in sync of the new engine fields.
