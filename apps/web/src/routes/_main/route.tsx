import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_main")({
	component: MainLayout,
});

function MainLayout() {
	return (
		<div className="flex min-h-screen w-full flex-col">
			<div className="relative flex min-h-0 flex-1 flex-col">
				<Outlet />
			</div>
		</div>
	);
}
