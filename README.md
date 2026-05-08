# wageslav3

This project was created with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack), a modern TypeScript stack that combines React, TanStack Start, Self, and more.

## Features

- **TypeScript** - For type safety and improved developer experience
- **TanStack Start** - SSR framework with TanStack Router
- **TailwindCSS** - Utility-first CSS for rapid UI development
- **Shared UI package** - shadcn/ui primitives live in `packages/ui`
- **Prisma** - TypeScript-first ORM
- **SQLite/Turso** - Database engine
- **Authentication** - Better-Auth
- **Oxlint** and **Oxfmt** - Linting and formatting
- **Turborepo** - Optimized monorepo build system

## Getting Started

First, install the dependencies:

```bash
bun install
```

## Database Setup

This project uses SQLite with Prisma.

1. Start the local SQLite database (optional):
   D1 local development and migrations are handled automatically by Alchemy during dev and deploy.

2. Update your `.env` file in the `apps/web` directory with the appropriate connection details if needed.

3. Apply the schema to your database:

```bash
bun run db:push
```

Then, run the development server:

```bash
bun run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser to see the fullstack application.

## UI Customization

React web apps in this stack share shadcn/ui primitives through `packages/ui`.

- Change design tokens and global styles in `packages/ui/src/styles/globals.css`
- Update shared primitives in `packages/ui/src/components/*`
- Adjust shadcn aliases or style config in `packages/ui/components.json` and `apps/web/components.json`

### Add more shared components

Run this from the project root to add more primitives to the shared UI package:

```bash
npx shadcn@latest add accordion dialog popover sheet table -c packages/ui
```

Import shared components like this:

```tsx
import { Button } from "@wageslav3/ui/components/button";
```

### Add app-specific blocks

If you want to add app-specific blocks instead of shared primitives, run the shadcn CLI from `apps/web`.

## Deployment (Cloudflare via Alchemy)

- Dev: cd apps/web && bun run alchemy dev
- Deploy: cd apps/web && bun run deploy
- Destroy: cd apps/web && bun run destroy

For more details, see the guide on [Deploying to Cloudflare with Alchemy](https://www.better-t-stack.dev/docs/guides/cloudflare-alchemy).

## Git Hooks and Formatting

- Format (write): `bun run fmt`
- Format (check only): `bun run fmt:check`
- Lint: `bun run lint`
- Lint with fixes: `bun run lint:fix`
- Format + lint fixes: `bun run check`

## Project Structure

```
wageslav3/
├── apps/
│   ├── web/         # Fullstack application (React + TanStack Start)
│   └── extension/   # Browser extension (WXT): price → “life time” overlays
├── packages/
│   ├── ui/          # Shared shadcn/ui components and styles
│   ├── auth/        # Authentication configuration & logic
│   └── db/          # Database schema & queries
```

## Browser extension (Safari)

The extension lives in `apps/extension` (WXT). Chrome and Firefox builds only need **Bun** and repo dependencies.

**Safari** additionally requires **macOS** with **Xcode** or **Xcode Command Line Tools** (`xcrun`), because Apple’s `safari-web-extension-converter` wraps the built web extension for Xcode. That step does not run on Linux or Windows. See `apps/extension/README.md` for scripts (`build:safari`, `safari:convert`, `safari:package`) and the full workflow.

## Available Scripts

- `bun run dev` / `bun run dev:web`: Start the web application (TanStack Start / Vite)
- `bun run dev:extension`: Start the browser extension (WXT) dev server
- `bun run dev:infra`: Start Alchemy infra dev (IaC preview)
- `bun run build`: Build all applications
- `bun run check-types`: Check TypeScript types across all apps
- `bun run db:push`: Push schema changes to database
- `bun run db:generate`: Generate database client/types
- `bun run db:migrate`: Run database migrations
- `bun run fmt`: Format the repo with Oxfmt
- `bun run fmt:check`: Check formatting without writing
- `bun run lint`: Run Oxlint
- `bun run lint:fix`: Run Oxlint with safe fixes
- `bun run check`: Run Oxfmt then Oxlint with fixes
