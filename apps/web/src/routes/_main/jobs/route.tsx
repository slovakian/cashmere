import { createFileRoute, redirect } from "@tanstack/react-router";

import { authQueryOptions } from "~/features/auth/query";

export const Route = createFileRoute("/_main/jobs")({
	beforeLoad: async ({ context }) => {
		const session = await context.queryClient.ensureQueryData(authQueryOptions);
		if (!session) {
			throw redirect({ to: "/login" });
		}
	},
});
