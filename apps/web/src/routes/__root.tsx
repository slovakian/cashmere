import type { QueryClient } from "@tanstack/react-query";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";

import { Toaster } from "@wageslav3/ui/components/sonner";
import { prefetchAuth } from "~/features/auth/query";
import { useEmitExtensionAuthChange } from "~/features/extension-bridge/notify";

import appCss from "../index.css?url";

export interface RouterAppContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
	beforeLoad: async ({ context }) => {
		await prefetchAuth(context.queryClient);
	},
	head: () => ({
		meta: [
			{
				charSet: "utf8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				// Tells the WageSlav3 price-detection extension to leave this app alone
				// (§6.14). Domain-independent, so it survives preview/staging branches.
				name: "wageslav3-extension",
				content: "disabled",
			},
			{
				title: "WageSlav3",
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
		<html lang="en" className="dark">
			<head>
				<HeadContent />
			</head>
			<body>
				<Outlet />
				<Toaster richColors />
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
