import { createServerFn } from "@tanstack/react-start";

import { optionalAuthMiddleware } from "~/data/middleware/optional";

/**
 * Resolves the current Better Auth session from request cookies.
 * Returns `null` for anonymous visitors — safe to call from any route loader.
 */
export const getSession = createServerFn({ method: "GET" })
	.middleware([optionalAuthMiddleware])
	.handler(async ({ context }) => context.session);
