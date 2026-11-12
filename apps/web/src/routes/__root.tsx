import type { QueryClient } from "@tanstack/react-query";
import {
	HeadContent,
	Outlet,
	Scripts,
	createRootRouteWithContext,
} from "@tanstack/react-router";

import { Toaster } from "@wagesav3/ui/components/sonner";
import { prefetchAuth } from "~/features/auth/query";
import { useEmitExtensionAuthChange } from "~/features/extension-bridge/notify";

import appCss from "../index.css?url";

export interface RouterAppContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
	beforeLoad: async ({ context, matches }) => {
		// Prerendered pages are built without a request, so they must not bake a session into HTML.
		if (matches.some((match) => match.staticData.prerender)) {
			return;
		}

		await prefetchAuth(context.queryClient);
	},
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				// Tells the Seneca price-detection extension to leave this app alone
				// (§6.14). Domain-independent, so it survives preview/staging branches.
				// Meta name stays wagesav3-extension (extension contract; do not rename).
				name: "wagesav3-extension",
				content: "disabled",
			},
			{
				title: "Seneca",
			},
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
			{
				rel: "apple-touch-icon",
				sizes: "180x180",
				href: "/favicon180.png",
			},
			{
				rel: "icon",
				type: "image/png",
				sizes: "32x32",
				href: "/favicon32.png",
			},
		],
	}),

	component: RootDocument,
});

function RootDocument() {
	useEmitExtensionAuthChange();

	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body>
				<Outlet />
				<Toaster theme="light" richColors />
				{/* DevTools temporarily disabled */}
				{/* <TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
						TanStackQueryDevtools,
					]}
				/> */}
				<Scripts />
			</body>
		</html>
	);
}
