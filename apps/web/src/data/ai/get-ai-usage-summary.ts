import { createServerFn } from "@tanstack/react-start";

import { protectedMiddleware } from "~/data/middleware/protected";
import { getAiUsageSummaryForUser } from "~/lib/ai/usage";

export const getAiUsageSummary = createServerFn({ method: "GET" })
	.middleware([protectedMiddleware])
	.handler(
		async ({ context }) =>
			await getAiUsageSummaryForUser(context.session.user.id)
	);
