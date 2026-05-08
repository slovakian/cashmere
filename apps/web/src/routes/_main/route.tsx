import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_main")({
	component: MainLayout,
});

function MainLayout() {
	return (
		<div className="bg-background min-h-svh">
			<Outlet />
		</div>
	);
}
