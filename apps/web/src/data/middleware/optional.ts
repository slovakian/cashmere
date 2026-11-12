import { createMiddleware } from "@tanstack/react-start";

import { createAuth } from "@wagesav3/auth";

/**
 * Resolves the Better Auth session but does NOT throw when it is absent.
 * `context.session` is `null` for anonymous visitors. Use this for reads that
 * must work for both signed-in and anonymous users (e.g. the timer loader).
 */
export const optionalAuthMiddleware = createMiddleware().server(
	async ({ next, request }) => {
		const session = await createAuth().api.getSession({
			headers: request.headers,
		});

		return await next({ context: { session } });
	}
);
