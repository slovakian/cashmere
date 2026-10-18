# WageSav3 extension — agent instructions

This app is a **WXT** browser extension (`wxt` 0.20.26). Human-oriented docs live in [README.md](./README.md). Engine architecture: [`docs/extension/`](../../docs/extension/README.md).

## Versioning (mandatory)

**`package.json` → `"version"` is the single source of truth.** WXT reads it for the built manifest and store ZIP names (e.g. `.output/extension-1.2.0-chrome.zip`). You MUST NOT hardcode version strings elsewhere.

### Semantic versioning

Use [SemVer](https://semver.org/) (`MAJOR.MINOR.PATCH`, no prefix). Bump **before** building a store ZIP or telling the user to submit.

| Bump                | When                                                                                                                   | Examples                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **PATCH** (`x.y.Z`) | Bug fixes, copy tweaks, internal refactors, dependency bumps with no user-visible behavior change                      | crash fix, badge styling, test-only changes                 |
| **MINOR** (`x.Y.0`) | New user-visible capability, new permissions/host patterns, manifest changes that are backward-compatible              | price engine, job picker, new popup setting                 |
| **MAJOR** (`X.0.0`) | Breaking change for existing users: removed permissions, incompatible storage schema, behavior users relied on changes | rename storage keys without migration, drop supported sites |

**Rules:**

- You MUST choose the correct semver level from the table above. When unsure between PATCH and MINOR, prefer **MINOR** if any store-facing behavior or manifest field changed.
- You MUST NOT skip versions or reuse a version already submitted to the Chrome Web Store. The store rejects `<=` the live listing version.
- You MUST NOT publish under `0.x` unless the project explicitly resets to pre-1.0; this extension is **1.x** and stays on normal semver.
- You MUST NOT change `version` without a deliberate release intent (bump + zip + submit workflow).

## Chrome Web Store release workflow

Credentials live in **`.env.submit`** (gitignored). Never commit it or paste secrets into chat.

When preparing or executing a release:

1. **Bump** `package.json` `"version"` per semver above.
2. **Test** (from repo root or this package): `bun run test` (runs extension Vitest project).
3. **Zip** (from `apps/extension`): `bun run zip` → `.output/extension-{version}-chrome.zip`.
4. **Submit** (human or local only): `bun run wxt submit --chrome-zip .output/extension-{version}-chrome.zip`  
   Optional dry run: add `--dry-run` to verify Chrome OAuth only.
5. **Commit** the version bump (and any release-related source changes) **after** submit succeeds or when the user confirms submit is done:
   - Message pattern: `chore(extension): release vX.Y.Z for Chrome Web Store`
   - Stage only tracked files; **never** `.env.submit`, `.output/`, or `.wxt/`.

Firefox/Edge are not configured in this repo's submit env; Chrome-only unless `.env.submit` is extended.

## What agents must not do

- Do **not** run `wxt submit` without explicit user approval (uploads to the live listing).
- Do **not** commit `.output/` ZIPs or build artifacts.
- Do **not** duplicate version in `wxt.config.ts` — only `package.json`.
- Do **not** weaken production host patterns: `wxt.config.ts` always includes `https://wageslav3.procka.org/*` (live CWS zip) and `https://wagesav3.procka.org/*` (canonical). Do not rotate the Chrome extension ID.

## Day-to-day development

```bash
bun run dev          # Chrome, port 5555
bun run build        # production → .output/chrome-mv3
bun run zip          # store ZIP for Chrome
```

Publishing reference: [WXT publishing guide](https://wxt.dev/guide/essentials/publishing.md).
