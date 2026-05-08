import { Link, Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { HomeIcon, Share2Icon } from "lucide-react";

import { cn } from "@wageslav3/ui/lib/utils";
import UserMenu from "~/components/user-menu";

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
	{ to: "/", label: "Home", icon: HomeIcon },
	{ to: "/extension", label: "Extension", icon: Share2Icon },
] as const;

export const Route = createFileRoute("/_main")({
	component: MainLayout,
});

function MainLayout() {
	return (
		<TimerProvider>
			<div className="flex h-screen flex-col px-6 pt-6">
				<div className="grid flex-1 grid-cols-[16rem_1fr_20rem] grid-rows-[3.5rem_1fr]">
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
					<div className="border-border flex items-center border-b px-4">
						<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
							Earnings Clock
						</p>
					</div>
					<div className="border-border flex items-center border-b px-4">
						<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
							Conversions
						</p>
					</div>

					{/* Bottom row */}
					<div className="border-border flex flex-col overflow-y-auto border-r">
						<LeftSidebarContent />
					</div>

					<div className="relative flex flex-col overflow-y-auto">
						<div className="flex min-h-full flex-col">
							<Outlet />
						</div>
						<div className="from-background pointer-events-none sticky bottom-0 h-16 bg-gradient-to-t to-transparent" />
					</div>

					<div className="border-border overflow-y-auto border-l p-4">
						<RightSidebarContent />
					</div>
				</div>
			</div>
		</TimerProvider>
	);
}

function LeftSidebarContent() {
	const { location } = useRouterState();

	return (
		<div className="flex h-full flex-col">
			<div className="flex flex-1 flex-col gap-1 p-3">
				{links.map(({ to, label, icon: Icon }) => {
					const isActive = location.pathname === to;
					return (
						<Link
							key={to}
							to={to}
							className={cn(
								"flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
								isActive
									? "bg-muted text-foreground"
									: "text-muted-foreground hover:text-foreground hover:bg-muted/50",
							)}
						>
							<Icon data-icon="inline-start" />
							{label}
						</Link>
					);
				})}
			</div>
			<div className="p-3">
				<UserMenu />
			</div>
		</div>
	);
}
