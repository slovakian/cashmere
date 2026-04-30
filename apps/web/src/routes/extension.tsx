import { Link, Outlet, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/extension")({
	component: ExtensionLayout,
});

function ExtensionLayout() {
	return (
		<div className="bg-background text-foreground flex min-h-svh flex-col">
			<main className="flex flex-1 flex-col">
				<Outlet />
			</main>
			<footer className="border-border border-t py-6">
				<div className="container mx-auto flex justify-center gap-6 px-4">
					<Link
						to="/extension/legal/privacy-policy"
						className="text-muted-foreground hover:text-foreground text-sm transition-colors"
					>
						Privacy Policy
					</Link>
				</div>
			</footer>
		</div>
	);
}
