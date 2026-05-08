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
| `src/lib/`             | Client-side utilities (auth client, helpers)  |

## Commands

- Dev server: `bun run dev:web`
- Build: `bun run build` (from this directory)
- Test: `bun run test` (from this directory)

## Aliases

- `~/` → `src/`
- `@wageslav3/ui/*` → `packages/ui/src/*`
