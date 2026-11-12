import { Link, createFileRoute } from "@tanstack/react-router";

import { buttonVariants } from "@wagesav3/ui/components/button";
import { cn } from "@wagesav3/ui/lib/utils";
import { Page } from "~/components/page";
import { useAuth } from "~/features/auth/query";

export const Route = createFileRoute("/_main/")({
	component: HomeComponent,
});

function HomeComponent() {
	const { data: session } = useAuth();

	return (
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">
						Home
					</span>
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex flex-1 flex-col">
				<div className="flex flex-1 flex-col items-start justify-center gap-8 p-8">
					<div className="flex max-w-xl flex-col gap-3">
						<p className="text-muted-foreground font-mono text-xs tracking-[0.24em] uppercase">
							time is money
						</p>
						<h1 className="font-mono text-3xl tracking-tight sm:text-4xl">
							See prices as work time.
						</h1>
						<p className="text-muted-foreground text-sm leading-relaxed">
							Save your wage as a job, then use the browser extension to turn
							product prices into life-time cost — how long you work to afford
							them.
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-3">
						{session ? (
							<Link
								to="/jobs"
								className={cn(
									buttonVariants(),
									"font-mono text-xs tracking-[0.16em] uppercase"
								)}
							>
								Manage jobs
							</Link>
						) : (
							<Link
								to="/login"
								className={cn(
									buttonVariants(),
									"font-mono text-xs tracking-[0.16em] uppercase"
								)}
							>
								Sign in
							</Link>
						)}
						<Link
							to="/extension"
							className={cn(
								buttonVariants({ variant: "outline" }),
								"font-mono text-xs tracking-[0.16em] uppercase"
							)}
						>
							Get the extension
						</Link>
					</div>
				</div>
			</Page.Content>
		</Page>
	);
}
