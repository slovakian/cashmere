# WageSav3 extension (WXT + React)

This app is a [WXT](https://wxt.dev) browser extension. See the [WXT guide](https://wxt.dev/guide/essentials/project-structure) for day-to-day development.

**Agents:** versioning and Chrome Web Store release rules are in [AGENTS.md](./AGENTS.md) (semver is mandatory).

**How the price-detection engine works:** see [`docs/extension/`](../../docs/extension/README.md) — architecture, detection/parsing, DOM rendering & the freeze defence, conversion/wage, settings, testing, and known limitations.

## Account link

Anyone can use the popup as a standalone hourly-wage entry tool. Signing in to WageSav3 unlocks an extra job picker that swaps the manual wage for the real gross hourly rate of a chosen job (currency follows the job). Pick **"No job (set wage manually)"** at any time to fall back to manual entry.

The backend origin is set per build via `WXT_WAGESLAV_ORIGIN` in `.env.development` / `.env.production` (live CWS zip still uses `https://wageslav3.procka.org`). Account state syncs through a bridge content script on the app origin plus a background fetch of `/api/extension/snapshot`.

## Scripts

From the monorepo root:

```bash
bun run --filter extension dev          # Chrome (default), dev server on port 5555
bun run --filter extension build        # Production build → `.output/chrome-mv3`
bun run --filter extension zip          # Zip for Chrome Web Store
```

Or from `apps/extension`:

| Script                                                       | What it does                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `bun run dev`                                                | Dev mode (Chrome by default)                                            |
| `bun run dev:firefox`                                        | Dev mode for Firefox                                                    |
| `bun run build`                                              | Production build for Chrome (MV3)                                       |
| `bun run build:firefox`                                      | Production build for Firefox                                            |
| `bun run build:safari`                                       | Production build for Safari Web Extension output → `.output/safari-mv3` |
| `bun run zip` / `bun run zip:firefox` / `bun run zip:safari` | Create store ZIPs under `.output/`                                      |

## Safari builds

Safari is different from Chrome/Firefox: Apple expects you to turn the web extension into an Xcode project (and typically wrap it in a Mac/iOS app) before App Store distribution. WXT does **not** automate Safari store submission; see [Publishing → Safari](https://wxt.dev/guide/essentials/publishing.html#safari).

**Requirements (macOS only):**

- **Xcode** (or at least **Xcode Command Line Tools**, which provide `xcrun`). Install from the Mac App Store, or run `xcode-select --install` for CLT only.

**Workflow:**

1. Build the Safari-target bundle (MV3, aligned with our default Chrome build):

   ```bash
   bun run build:safari
   ```

2. Generate an Xcode wrapper project from the **built** output directory (not the repo root):

   ```bash
   bun run safari:convert
   ```

   Or do both in one step:

   ```bash
   bun run safari:package
   ```

The converter reads `.output/safari-mv3` and emits an Xcode project in the current directory (see Apple’s [Converting a web extension for Safari](https://developer.apple.com/documentation/safariservices/safari_web_extensions/converting_a_web_extension_for_safari)).

You cannot run `safari:convert` / `safari:package` on Linux or Windows CI without macOS; use a Mac runner or a local machine for that step.

Optional: `bun run zip:safari` creates `.output/extension-*-safari.zip` for archiving or Apple’s notarization flow if you need a zip of the web extension assets.
