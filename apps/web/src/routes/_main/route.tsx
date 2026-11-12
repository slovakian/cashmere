import { Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_main")({
	component: MainLayout,
});

function MainLayout() {
	return (
		<div className="flex min-h-dvh w-full flex-col">
			<Outlet />
		</div>
	);
}
