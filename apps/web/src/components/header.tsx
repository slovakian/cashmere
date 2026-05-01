import { Link } from "@tanstack/react-router";
import { GaugeIcon, HomeIcon, Share2Icon } from "lucide-react";

import {
	NavigationMenu,
	NavigationMenuItem,
	NavigationMenuLink,
	NavigationMenuList,
	navigationMenuTriggerStyle,
} from "@wageslav3/ui/components/navigation-menu";

import UserMenu from "./user-menu";

const ASCII_MARK = String.raw`
 __        __
 \ \      / /
  \ \ /\ / /
   \ V  V /
    \_/\_/
`.trim();

export default function Header() {
	const links = [
		{ to: "/", label: "Home", description: "Timer and wage tracker", icon: HomeIcon },
		{ to: "/dashboard", label: "Dashboard", description: "Saved work context", icon: GaugeIcon },
		{
			to: "/extension",
			label: "Extension",
			description: "Price to time browser tool",
			icon: Share2Icon,
		},
	] as const;

	return (
		<aside className="border-sidebar-border bg-sidebar text-sidebar-foreground h-fit rounded-2xl border p-3 shadow-sm md:sticky md:top-6">
			<div className="flex flex-col gap-4">
				<div className="flex items-center justify-between gap-3 md:flex-col md:items-start">
					<Link to="/" className="flex min-w-0 items-center gap-3">
						<pre className="text-sidebar-primary overflow-hidden font-mono text-[0.35rem] leading-none sm:text-[0.45rem]">
							{ASCII_MARK}
						</pre>
						<div className="min-w-0">
							<p className="font-mono text-sm font-semibold tracking-tight">WageSlave</p>
							<p className="text-muted-foreground hidden text-xs md:block">time == money</p>
						</div>
					</Link>
					<UserMenu />
				</div>

				<NavigationMenu className="max-w-none items-stretch justify-start" align="start">
					<NavigationMenuList className="w-full flex-col items-stretch justify-start gap-1 sm:flex-row sm:flex-wrap md:flex-col">
						{links.map(({ to, label, description, icon: Icon }) => (
							<NavigationMenuItem key={to}>
								<NavigationMenuLink
									render={<Link to={to} />}
									className={navigationMenuTriggerStyle({
										className:
											"w-full justify-start gap-2 px-3 py-2 text-left font-mono sm:w-auto md:w-full",
									})}
								>
									<Icon data-icon="inline-start" />
									<span className="flex min-w-0 flex-col">
										<span>{label}</span>
										<span className="text-muted-foreground hidden text-[0.68rem] font-normal md:block">
											{description}
										</span>
									</span>
								</NavigationMenuLink>
							</NavigationMenuItem>
						))}
					</NavigationMenuList>
				</NavigationMenu>
			</div>
		</aside>
	);
}
