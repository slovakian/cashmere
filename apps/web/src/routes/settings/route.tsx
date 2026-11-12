import {
	Link,
	Outlet,
	createFileRoute,
	redirect,
	useRouterState,
} from "@tanstack/react-router";

import { cn } from "@wagesav3/ui/lib/utils";
import { prefetchAuth } from "~/features/auth/query";
import { SenecaWordmark } from "~/routes/extension/-components/seneca-wordmark";

export const Route = createFileRoute("/settings")({
	beforeLoad: async ({ context }) => {
		const session = await prefetchAuth(context.queryClient);

		if (!session) {
			throw redirect({ to: "/login" });
		}
	},
	component: SettingsLayout,
});

const navItems = [
	{ to: "/settings/account", label: "Account", match: "/settings/account" },
	{
		to: "/settings/danger-zone",
		label: "Delete Account",
		match: "/settings/danger-zone",
	},
] as const;

function SettingsLayout() {
	const { location } = useRouterState();

	return (
		<div className="flex h-screen w-full flex-col">
			<header className="border-border flex h-14 shrink-0 items-center gap-4 border-b px-4 sm:px-6">
				<Link to="/" className="shrink-0">
					<SenecaWordmark className="text-base" />
				</Link>
				<span className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase">
					Settings
				</span>
				<nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
					{navItems.map(({ to, label, match }) => {
						const isActive =
							location.pathname === match ||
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
				<Link
					to="/"
					className="text-muted-foreground hover:text-foreground shrink-0 font-mono text-xs tracking-[0.16em] uppercase"
				>
					Home
				</Link>
			</header>

			<div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
				<div className="mx-auto flex min-h-full w-full max-w-3xl flex-col">
					<Outlet />
				</div>
				<div className="from-background pointer-events-none sticky bottom-0 h-16 bg-gradient-to-t to-transparent" />
			</div>
		</div>
	);
}
