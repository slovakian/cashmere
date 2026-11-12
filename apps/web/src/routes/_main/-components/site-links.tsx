import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { cn } from "@wagesav3/ui/lib/utils";
import { useAuth } from "~/features/auth/query";
import { senecaLinkClass } from "~/lib/seneca-link";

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
			<Link key="home" to="/" className={senecaLinkClass}>
				Home
			</Link>
		);
	}

	if (session) {
		parts.push(
			<Link key="chat" to="/chat" className={senecaLinkClass}>
				Chat
			</Link>,
			<Link key="jobs" to="/jobs" className={senecaLinkClass}>
				Jobs
			</Link>,
			<Link key="settings" to="/settings/account" className={senecaLinkClass}>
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
