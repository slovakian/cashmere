import { Home02Icon, Share02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link, Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";

import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
} from "@wageslav3/ui/components/sidebar";
import UserMenu from "~/components/user-menu";

import { Page, PageHeaderOutlet, PageHeaderProvider } from "~/components/page";
import { RightSidebarContent } from "./-components/right-sidebar-content";
import { TimerProvider } from "./-components/timer-context";

const ASCII_MARK = String.raw`
 __        __
 \ \      / /
  \ \ /\ / /
   \ V  V /
    \_/\_/
`.trim();

const links = [
	{ to: "/", label: "Home", icon: Home02Icon },
	{ to: "/extension", label: "Extension", icon: Share02Icon },
] as const;

export const Route = createFileRoute("/_main")({
	component: MainLayout,
});

function MainLayout() {
	return (
		<TimerProvider>
			<PageHeaderProvider>
				<SidebarProvider>
					<div className="flex h-screen w-full flex-col px-6 pt-6 pb-6">
						<div className="relative grid flex-1 grid-cols-[16rem_1fr_20rem] grid-rows-[3.5rem_1fr] overflow-hidden">
							{/* Vertical separator lines spanning the full grid height */}
							<div
								aria-hidden
								className="bg-border pointer-events-none absolute inset-y-0 left-[16rem] z-10 w-px"
							/>
							<div
								aria-hidden
								className="bg-border pointer-events-none absolute inset-y-0 right-[20rem] z-10 w-px"
							/>

							{/* Top row */}
							<div className="border-border flex items-center gap-3 border-b px-4">
								<pre className="text-sidebar-primary overflow-hidden font-mono text-[0.35rem] leading-none">
									{ASCII_MARK}
								</pre>
								<div>
									<p className="font-mono text-sm font-semibold tracking-tight">WageSlave</p>
									<p className="text-muted-foreground text-xs">time == money</p>
								</div>
							</div>
							<div className="border-border flex min-w-0 border-b">
								<PageHeaderOutlet
									fallback={
										<Page.HeaderItem>
											<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
												Earnings Clock
											</p>
										</Page.HeaderItem>
									}
								/>
							</div>
							<div className="border-border flex items-center border-b px-4">
								<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
									Conversions
								</p>
							</div>

							{/* Bottom row */}
							<div className="flex flex-col overflow-y-auto">
								<LeftSidebarContent />
							</div>

							<div className="relative flex flex-col overflow-y-auto">
								<div className="flex min-h-full flex-col">
									<Outlet />
								</div>
								<div className="from-background pointer-events-none sticky bottom-0 h-16 bg-gradient-to-t to-transparent" />
							</div>

							<div className="flex flex-col overflow-y-auto px-4 pt-4">
								<RightSidebarContent />
							</div>
						</div>
					</div>
				</SidebarProvider>
			</PageHeaderProvider>
		</TimerProvider>
	);
}

function LeftSidebarContent() {
	const { location } = useRouterState();

	return (
		<Sidebar collapsible="none" className="h-full w-full border-0 bg-transparent">
			<SidebarContent className="px-2 py-3">
				<SidebarGroup className="p-0">
					<SidebarMenu>
						{links.map(({ to, label, icon }) => {
							const isActive = location.pathname === to;
							return (
								<SidebarMenuItem key={to}>
									<SidebarMenuButton
										isActive={isActive}
										render={
											<Link to={to}>
												<HugeiconsIcon icon={icon} strokeWidth={2} />
												<span>{label}</span>
											</Link>
										}
									/>
								</SidebarMenuItem>
							);
						})}
					</SidebarMenu>
				</SidebarGroup>
			</SidebarContent>
			<SidebarFooter className="p-3">
				<UserMenu />
			</SidebarFooter>
		</Sidebar>
	);
}
