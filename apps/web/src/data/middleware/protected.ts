import { createMiddleware } from "@tanstack/react-start";

import { createAuth } from "@wagesav3/auth";

export const protectedMiddleware = createMiddleware().server(
	async ({ next, request }) => {
		const session = await createAuth().api.getSession({
			headers: request.headers,
		});

		if (!session) {
			throw new Error("Unauthorized");
		}

		return await next({ context: { session } });
	}
);
