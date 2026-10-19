import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/extension/legal/privacy-policy")({
	beforeLoad: () => {
		throw redirect({ to: "/privacy-policy", statusCode: 301 });
	},
});
