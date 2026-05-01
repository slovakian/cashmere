import { Outlet, createFileRoute } from "@tanstack/react-router";

import Header from "~/components/header";

export const Route = createFileRoute("/_app")({
	component: AppLayout,
});

function AppLayout() {
	return (
		<div className="bg-background min-h-svh">
			<div className="mx-auto grid w-full max-w-7xl gap-4 px-4 py-4 md:grid-cols-[18rem_minmax(0,1fr)] md:gap-6 md:px-6 lg:px-8">
				<Header />
				<main className="min-w-0">
					<Outlet />
				</main>
			</div>
		</div>
	);
}
