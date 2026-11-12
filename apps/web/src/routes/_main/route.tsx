import {
	Link,
	Outlet,
	createFileRoute,
	useRouterState,
} from "@tanstack/react-router";

import { cn } from "@wagesav3/ui/lib/utils";
import UserMenu from "~/components/user-menu";
import { useAuth } from "~/features/auth/query";
import { SenecaWordmark } from "~/routes/extension/-components/seneca-wordmark";

const baseLinks = [{ to: "/", label: "Home", match: "/" }] as const;

const signedInLinks = [
	{ to: "/chat", label: "Chat", match: "/chat" },
	{ to: "/jobs", label: "Jobs", match: "/jobs" },
	{ to: "/settings/account", label: "Settings", match: "/settings" },
] as const;

const alwaysLinks = [
	{ to: "/extension", label: "Extension", match: "/extension" },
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
		<div className="flex h-screen w-full flex-col">
			<MainTopNav />
			<div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
				<div className="flex min-h-full flex-col">
					<Outlet />
				</div>
				<div className="from-background pointer-events-none sticky bottom-0 h-16 bg-gradient-to-t to-transparent" />
			</div>
		</div>
	);
}

function MainTopNav() {
	const { location } = useRouterState();
	const { data: session } = useAuth();

	const links: readonly NavLink[] = session
		? [...baseLinks, ...signedInLinks, ...alwaysLinks]
		: [...baseLinks, ...alwaysLinks];

	return (
		<header className="border-border flex h-14 shrink-0 items-center gap-4 border-b px-4 sm:px-6">
			<Link to="/" className="shrink-0">
				<SenecaWordmark className="text-base" />
			</Link>

			<nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
				{links.map(({ to, label, match }) => {
					const isActive =
						match === "/"
							? location.pathname === "/"
							: location.pathname === match ||
								location.pathname.startsWith(`${match}/`);

					return (
						<Link
							key={to}
							to={to}
							className={cn(
								"px-2.5 py-1.5 font-mono text-xs tracking-[0.16em] whitespace-nowrap uppercase transition-colors",
								isActive
									? "text-foreground"
									: "text-muted-foreground hover:text-foreground"
							)}
						>
							{label}
						</Link>
					);
				})}
			</nav>

			<div className="w-auto max-w-56 shrink-0">
				<UserMenu />
			</div>
		</header>
	);
}
