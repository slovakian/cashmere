# DB Schemas — `src/db/`

This module contains **Zod 4** validation schemas derived from the Prisma models defined in `packages/db/prisma/schema/*.prisma`.

**Before generating schemas, load the `zod-4` skill** to ensure you use the correct Zod 4 API.

## Prisma Schema Location

```
packages/db/prisma/schema/schema.prisma   (datasource + generator config)
packages/db/prisma/schema/auth.prisma     (auth models: User, Session, Account, Verification)
```

When adding new models, check **all** `.prisma` files in that directory.

## File Structure

```
src/db/
  schemas/
    user.ts              → UserSchema, UserInputSchema, UserResultSchema
    session.ts           → SessionSchema, SessionInputSchema, SessionResultSchema
    account.ts           → AccountSchema, AccountInputSchema, AccountResultSchema
    verification.ts      → VerificationSchema, VerificationInputSchema, VerificationResultSchema
    index.ts             → barrel re-export of all schemas
  index.ts               → re-exports from schemas/
```

## Variants

Each Prisma model generates **3 schema variants**:

| Variant    | Export Name               | Purpose                                                                     |
| ---------- | ------------------------- | --------------------------------------------------------------------------- |
| **Full**   | `{ModelName}Schema`       | All scalar fields (no relations). Validates a complete model object.        |
| **Input**  | `{ModelName}InputSchema`  | Fields for **create** operations. Omits auto-generated and relation fields. |
| **Result** | `{ModelName}ResultSchema` | API response shape. Omits sensitive fields (tokens, secrets).               |

### Full Schema Rules

- Include all **scalar** fields from the Prisma model.
- **Exclude relation fields** (e.g., `sessions Session[]`, `user User @relation(...)`).
- Map Prisma types to Zod 4 types using the type map below.
- Preserve nullable (`String?` → `z.string().nullable()`).

### Input Schema Rules

Derived from the full schema via `.pick()`. Include only fields a user would provide when creating a record.

**Always exclude:**

- `id` (auto-generated)
- `createdAt` (auto-generated via `@default(now())`)
- `updatedAt` (auto-generated via `@updatedAt`)
- Any relation fields (already excluded from full schema)

**Include everything else**, even fields with defaults (the schema validates shape, the DB applies defaults).

### Result Schema Rules

Derived from the full schema via `.pick()` or `.omit()`. This is what an API returns to clients.

**Always exclude sensitive fields:**

- Passwords, tokens, secrets (e.g., `token`, `accessToken`, `refreshToken`, `idToken`, `password`)
- Any field that should never leave the server

If no fields need omission, use `.pick({})` with all fields listed, or simply re-export the full schema with an alias.

## Prisma → Zod 4 Type Map

| Prisma Type                       | Zod 4 Schema                  |
| --------------------------------- | ----------------------------- |
| `String`                          | `z.string()`                  |
| `String?`                         | `z.string().nullable()`       |
| `Boolean`                         | `z.boolean()`                 |
| `Boolean?`                        | `z.boolean().nullable()`      |
| `Int`                             | `z.number().int()`            |
| `Int?`                            | `z.number().int().nullable()` |
| `Float` / `Decimal` / `Double`    | `z.number()`                  |
| `Float?` / `Decimal?` / `Double?` | `z.number().nullable()`       |
| `DateTime`                        | `z.date()`                    |
| `DateTime?`                       | `z.date().nullable()`         |
| `Json`                            | `z.unknown()`                 |
| `Json?`                           | `z.unknown().nullable()`      |
| `Enum`                            | `z.enum([...])`               |

## Enum Handling

Prisma enums are defined outside models. For each enum:

```typescript
// In the model's schema file, or in a shared enums.ts if used across models
export const roleEnum = z.enum(["ADMIN", "USER", "GUEST"]);
export type Role = z.infer<typeof roleEnum>;
```

If an enum is only used by one model, place it in that model's schema file. If shared across models, place it in a `schemas/enums.ts` file and import from there.

## Adding a New Schema

1. Read the Prisma model definition from `packages/db/prisma/schema/*.prisma`.
2. Create `schemas/{model-name}.ts` (kebab-case, matching the Prisma `@@map` value or lowercase model name).
3. Define the full schema, input schema (via `.pick()`), and result schema (via `.pick()` or `.omit()`).
4. Export all three as named exports.
5. Re-export from `schemas/index.ts` — add to the barrel file.
6. If the model introduces new enums, handle them per the enum rules above.

## Example

```typescript
import { z } from "zod";

export const exampleSchema = z.object({
	id: z.string(),
	email: z.email(),
	name: z.string().min(1),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const exampleInputSchema = exampleSchema.pick({
	email: true,
	name: true,
});

export const exampleResultSchema = exampleSchema.pick({
	id: true,
	email: true,
	name: true,
	createdAt: true,
	updatedAt: true,
});
```

## Barrel File Convention (`schemas/index.ts`)

Re-export everything from individual schema files:

```typescript
export * from "./user";
export * from "./session";
// etc.
```
