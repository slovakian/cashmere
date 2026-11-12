import { createFileRoute, redirect } from "@tanstack/react-router";

import { prefetchAuth } from "~/features/auth/query";

export const Route = createFileRoute("/_main/sessions")({
	beforeLoad: async ({ context }) => {
		const session = await prefetchAuth(context.queryClient);

		if (!session) {
			throw redirect({ to: "/login" });
		}
	},
});
