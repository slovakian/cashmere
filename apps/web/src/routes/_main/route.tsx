import {
	Link,
	Outlet,
	createFileRoute,
	useRouterState,
} from "@tanstack/react-router";

import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
} from "@wagesav3/ui/components/sidebar";
import UserMenu from "~/components/user-menu";
import { useAuth } from "~/features/auth/query";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "~/lib/brand";
import { SenecaWordmark } from "~/routes/extension/-components/seneca-wordmark";

import { ExtensionNavItem } from "./-components/extension-nav-item";
import { GlitchSymbol } from "./-components/glitch-symbol";

const baseLinks = [{ to: "/", label: "Home", match: "/" }] as const;

const signedInLinks = [
	{ to: "/chat", label: "Chat", match: "/chat" },
	{ to: "/jobs", label: "Jobs", match: "/jobs" },
	{ to: "/settings/account", label: "Settings", match: "/settings" },
] as const;

interface NavLink {
	to: string;
	label: string;
	match: string;
}

export const Route = createFileRoute("/_main")({
	component: MainLayout,
});

function MainLayout() {
	return (
		<SidebarProvider>
			<div className="flex h-screen w-full flex-col px-6 pt-6 pb-6">
				<div className="relative grid flex-1 grid-cols-[16rem_1fr_24rem] overflow-hidden">
					{/* Vertical separator lines spanning the full grid height */}
					<div
						aria-hidden
						className="bg-border pointer-events-none absolute inset-y-0 left-[16rem] z-10 w-px"
					/>
					<div
						aria-hidden
						className="bg-border pointer-events-none absolute inset-y-0 right-[24rem] z-10 w-px"
					/>

					{/* Left column */}
					<div className="flex flex-col overflow-y-auto">
						<LeftSidebarContent />
					</div>

					{/* Center column */}
					<div className="relative flex flex-col overflow-y-auto">
						<div className="flex min-h-full flex-col">
							<Outlet />
						</div>
						<div className="from-background pointer-events-none sticky bottom-0 h-16 bg-gradient-to-t to-transparent" />
					</div>

					{/* Right column */}
					<RightSidebarContent />
				</div>
			</div>
		</SidebarProvider>
	);
}

function RightSidebarContent() {
	const { data: session } = useAuth();

	return (
		<div className="flex min-h-0 flex-col overflow-hidden">
			<div className="border-border flex h-14 shrink-0 items-center border-b px-4 font-mono text-xs tracking-[0.2em] uppercase">
				Insights
			</div>
			{session ? (
				<div className="text-muted-foreground flex flex-col gap-3 p-4 font-mono text-xs leading-relaxed">
					<p>Chat is parked on its own page for now.</p>
					<Link to="/chat" className="text-foreground hover:underline">
						Open chat →
					</Link>
				</div>
			) : (
				<div className="text-muted-foreground p-4 font-mono text-xs">
					Sign in to chat with the {PRODUCT_NAME} assistant.
				</div>
			)}
		</div>
	);
}

function LeftSidebarContent() {
	const { location } = useRouterState();
	const { data: session } = useAuth();

	const links: readonly NavLink[] = session
		? [...baseLinks, ...signedInLinks]
		: baseLinks;

	return (
		<Sidebar
			collapsible="none"
			className="h-full w-full border-0 bg-transparent"
		>
			<SidebarHeader className="p-0">
				<div className="border-border flex h-14 shrink-0 flex-col justify-center border-b px-2">
					<SenecaWordmark className="text-base" />
					<p className="text-muted-foreground truncate font-mono text-[0.65rem] leading-tight">
						{PRODUCT_TAGLINE}
					</p>
				</div>
			</SidebarHeader>
			<SidebarContent className="flex flex-1 flex-col px-2 py-3">
				<SidebarGroup className="p-0">
					<SidebarMenu>
						{links.map(({ to, label, match }) => {
							const isActive =
								match === "/"
									? location.pathname === "/"
									: location.pathname === match ||
										location.pathname.startsWith(`${match}/`);

							return (
								<SidebarMenuItem key={to}>
									<SidebarMenuButton
										isActive={isActive}
										render={
											<Link to={to} className="group">
												<span
													aria-hidden
													className="inline-flex w-3 justify-center font-mono leading-none"
												>
													{isActive ? (
														<GlitchSymbol className="text-primary" />
													) : (
														<span className="opacity-0 transition-opacity group-hover:opacity-100">
															→
														</span>
													)}
												</span>
												<span className="font-mono">{label}</span>
											</Link>
										}
									/>
								</SidebarMenuItem>
							);
						})}
					</SidebarMenu>
				</SidebarGroup>
				<div className="mt-auto pt-3">
					<ExtensionNavItem />
				</div>
			</SidebarContent>
			<SidebarFooter className="border-border border-t p-3">
				<UserMenu />
			</SidebarFooter>
		</Sidebar>
	);
}
