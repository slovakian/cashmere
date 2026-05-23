# Data Layer — `src/data/`

All server functions live under `src/data/`. This is the single source of truth for data access in the web app.

## Directory Structure

```
src/data/
  middleware/
    protected.ts       # Auth-protected middleware (throws on no session)
  <entity>/
    <verb>-<entity>.ts # One server function per file
  AGENTS.md
```

Group server functions by **entity/domain**. Each file exports exactly one server function. If an entity only has one function, a flat file is fine.

## Naming Conventions

| What      | Pattern                             | Example                            |
| --------- | ----------------------------------- | ---------------------------------- |
| Directory | `kebab-case` entity name            | `shift/`, `user/`, `ppp-rate/`     |
| File      | `verb-entity.ts`                    | `get-shifts.ts`, `create-shift.ts` |
| Export    | `camelCase` matching filename       | `export const getShifts = ...`     |
| Verbs     | `get`, `create`, `update`, `delete` | `get-user.ts`, `update-shift.ts`   |

## Creating a Server Function

```ts
// src/data/shift/get-shifts.ts
import { createServerFn } from "@tanstack/react-start";
import { protectedMiddleware } from "~/data/middleware/protected";

export const getShifts = createServerFn({ method: "GET" })
	.middleware([protectedMiddleware])
	.handler(async ({ context }) => {
		const { session } = context;
		// query DB using session.user.id
	});
```

### With validation (Zod):

```ts
import { createServerFn } from "@tanstack/react-start";
import { protectedMiddleware } from "~/data/middleware/protected";
import { z } from "zod";

export const createShift = createServerFn({ method: "POST" })
	.inputValidator(z.object({ name: z.string().min(1), hourlyRate: z.number().positive() }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }) => {
		// data is fully typed and validated
		// context.session is guaranteed to exist
	});
```

## Middleware

### `protectedMiddleware` — Use for authenticated routes

Located at `src/data/middleware/protected.ts`. Resolves the session via Better Auth and **throws `"Unauthorized"`** if no session exists. The resolved `context.session` is non-null in the handler.

```ts
.middleware([protectedMiddleware])
```

### Public functions — No middleware needed

If a function should be accessible without authentication, simply omit `.middleware([protectedMiddleware])`. No auth middleware is applied by default.

### Custom middleware

Create new middleware files in `src/data/middleware/`. Use `createMiddleware()` from `@tanstack/react-start`:

```ts
import { createMiddleware } from "@tanstack/react-start";

export const myMiddleware = createMiddleware().server(async ({ next, request }) => {
	// do work before the handler
	const result = await next();
	// do work after the handler
	return result;
});
```

Middleware can be chained: `.middleware([protectedMiddleware, myMiddleware])`. Order matters — they execute left-to-right on the way in, right-to-left on the way out.

## Method choice

- **`GET`**: Read/fetch operations. Callable from route loaders and components.
- **`POST`**: Write/mutation operations (create, update, delete).

## Key imports

- `createServerFn` from `@tanstack/react-start`
- `createMiddleware` from `@tanstack/react-start`
- `z` from `zod`
- DB access via `createPrismaClient` from `@wageslav3/db`
- Auth via `createAuth` from `@wageslav3/auth`
- Path alias: `~/` maps to `src/`

## Rules

1. **One exported server function per file.** Name the export the same as the file (camelCased).
2. **Always use `protectedMiddleware` for user-scoped data.** Only omit it for genuinely public endpoints.
3. **Use `.inputValidator()` with Zod** for any function that accepts input. Never trust raw client data.
4. **Never import route-level code** (components, hooks, routers) from data layer files.
5. **Never access `request.headers` directly** for auth — use the middleware-provided `context.session` instead.
