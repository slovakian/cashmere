import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { buttonVariants } from "@wagesav3/ui/components/button";
import { cn } from "@wagesav3/ui/lib/utils";
import { useAuth } from "~/features/auth/query";

const linkClass = cn(buttonVariants({ variant: "link" }), "h-auto p-0 text-sm");

/** In-content site links — used instead of a top nav bar. */
export function SiteLinks({ className }: { className?: string }) {
	const { data: session } = useAuth();
	const { location } = useRouterState();
	const onHome = location.pathname === "/";

	if (!session && onHome) {
		return null;
	}

	const parts: ReactNode[] = [];

	if (!onHome) {
		parts.push(
			<Link key="home" to="/" className={linkClass}>
				Home
			</Link>
		);
	}

	if (session) {
		parts.push(
			<Link key="chat" to="/chat" className={linkClass}>
				Chat
			</Link>,
			<Link key="jobs" to="/jobs" className={linkClass}>
				Jobs
			</Link>,
			<Link key="settings" to="/settings/account" className={linkClass}>
				Settings
			</Link>
		);
	}

	if (parts.length === 0) {
		return null;
	}

	return (
		<p
			className={cn("text-muted-foreground text-sm leading-relaxed", className)}
		>
			{parts.map((part, i) => (
				<span key={`part-${i}`}>
					{i > 0 ? " · " : null}
					{part}
				</span>
			))}
		</p>
	);
}
