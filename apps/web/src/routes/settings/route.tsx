import {
	Link,
	Outlet,
	createFileRoute,
	redirect,
	useRouterState,
} from "@tanstack/react-router";

import {
	Sidebar,
	SidebarContent,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
} from "@wagesav3/ui/components/sidebar";
import { prefetchAuth } from "~/features/auth/query";

export const Route = createFileRoute("/settings")({
	beforeLoad: async ({ context }) => {
		const session = await prefetchAuth(context.queryClient);

		if (!session) {
			throw redirect({ to: "/login" });
		}
	},
	component: SettingsLayout,
});

const navGroups = [
	{
		label: "General",
		items: [
			{ to: "/settings/account", label: "Account", match: "/settings/account" },
		],
	},
	{
		label: "Danger Zone",
		items: [
			{
				to: "/settings/danger-zone",
				label: "Delete Account",
				match: "/settings/danger-zone",
			},
		],
	},
] as const;

function SettingsLayout() {
	return (
		<SidebarProvider>
			<div className="flex h-screen w-full flex-col px-6 pt-6 pb-6">
				<div className="mx-auto flex w-full max-w-6xl flex-1 overflow-hidden">
					<div className="relative grid w-full grid-cols-[14rem_1fr] overflow-hidden">
						<div
							aria-hidden
							className="bg-border pointer-events-none absolute inset-y-0 left-[14rem] z-10 w-px"
						/>

						<div className="flex flex-col overflow-y-auto">
							<SettingsSidebar />
						</div>

						<div className="relative flex flex-col overflow-y-auto">
							<div className="flex min-h-full flex-col">
								<Outlet />
							</div>
							<div className="from-background pointer-events-none sticky bottom-0 h-16 bg-gradient-to-t to-transparent" />
						</div>
					</div>
				</div>
			</div>
		</SidebarProvider>
	);
}

function SettingsSidebar() {
	const { location } = useRouterState();

	return (
		<Sidebar
			collapsible="none"
			className="h-full w-full border-0 bg-transparent"
		>
			<SidebarHeader className="p-0">
				<div className="border-border flex h-14 shrink-0 items-center border-b px-4 font-mono text-xs tracking-[0.2em] uppercase">
					Settings
				</div>
			</SidebarHeader>
			<SidebarContent className="px-2 py-3">
				{navGroups.map((group) => (
					<SidebarGroup key={group.label} className="p-0">
						<SidebarGroupLabel className="font-mono text-[0.65rem] tracking-[0.2em] uppercase">
							{group.label}
						</SidebarGroupLabel>
						<SidebarMenu>
							{group.items.map(({ to, label, match }) => {
								const isActive =
									location.pathname === match ||
									location.pathname.startsWith(`${match}/`);

								return (
									<SidebarMenuItem key={to}>
										<SidebarMenuButton
											isActive={isActive}
											render={
												<Link to={to} className="group">
													<span
														aria-hidden
														className="text-primary inline-flex w-3 justify-center font-mono leading-none"
													>
														{isActive ? (
															"▸"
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
				))}
			</SidebarContent>
		</Sidebar>
	);
}
