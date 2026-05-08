# Web App (`apps/web`)

TanStack Start app with file-based routing. Uses `@tanstack/react-start` for SSR and server functions.

## Data Layer

All server-side data access goes through **`src/data/`**. See `src/data/AGENTS.md` for full conventions on creating server functions, middleware, naming, and directory structure.

Key points:

- One server function per file, organized by entity under `src/data/<entity>/`
- Use `protectedMiddleware` from `~/data/middleware/protected` for authenticated endpoints
- Public endpoints omit middleware entirely
- Validate input with `.validator()` + Zod

## Key paths

| Path                   | Purpose                                       |
| ---------------------- | --------------------------------------------- |
| `src/routes/`          | File-based routing (TanStack Router)          |
| `src/data/`            | Server functions (data access layer)          |
| `src/data/middleware/` | Server function middleware                    |
| `src/middleware/`      | Legacy middleware (do not add new files here) |
| `src/components/`      | Shared UI components                          |
| `src/lib/`             | Client-side utilities (helpers)               |
| `src/features/auth/`   | Auth client, query options, and hooks         |

## Commands

- Dev server: `bun run dev:web`
- Build: `bun run build` (from this directory)
- Test: `bun run test` (from this directory)

## File Organization

**Naming**: Use kebab-case: `some-final-name.tsx`

**Scope rules**:

- **Route-local**: Files used by a single route go in that route's folder, prefixed with `-` so TanStack Router ignores them (e.g., `routes/dashboard/-components/`)
- **Feature-local**: Files used by a single feature go in that feature's folder (e.g., `src/features/auth/-utils/`)
- **Global**: Files used across the app go in the root `src/` directory (e.g., `src/components/`, `src/lib/`)

## Auth

**Always use `useAuth` from `~/features/auth/query` to access session data in components.** Do not use `authClient.useSession()` directly — it bypasses the shared TanStack Query cache and deduplication.

```ts
import { useAuth } from "~/features/auth/query";

const { data: session, isPending } = useAuth();
```

Use `authClient` from `~/features/auth/client` only for mutations (sign in, sign out, etc.).

## Aliases

- `~/` → `src/`
- `@wageslav3/ui/*` → `packages/ui/src/*`
