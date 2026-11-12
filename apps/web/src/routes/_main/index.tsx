import { Link, createFileRoute } from "@tanstack/react-router";

import { buttonVariants } from "@wagesav3/ui/components/button";
import { cn } from "@wagesav3/ui/lib/utils";
import { Page } from "~/components/page";
import { getActiveJob } from "~/data/job/get-active-job";
import { useAuth } from "~/features/auth/query";
import {
	CHROME_EXTENSION_STORE_URL,
	PRODUCT_NAME,
	PRODUCT_TAGLINE,
	UPDATE_EARNINGS_CHAT_MESSAGE,
} from "~/lib/brand";
import { describeActiveWage } from "~/lib/format-job-wage";

import { PriceHoursDemo } from "./-components/price-hours-demo";

export const Route = createFileRoute("/_main/")({
	loader: async () => ({ activeJob: await getActiveJob() }),
	component: HomeComponent,
});

function HomeComponent() {
	const { data: session } = useAuth();
	const { activeJob } = Route.useLoaderData();
	const wageCopy = activeJob ? describeActiveWage(activeJob) : null;

	return (
		<Page>
			<Page.Content className="section-soft flex flex-1 flex-col">
				<div className="flex flex-1 flex-col items-start justify-center gap-8 p-8">
					<img
						src="/favicon32.png"
						alt=""
						width={40}
						height={40}
						className="size-10"
					/>

					<p className="font-heading text-foreground max-w-2xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
						{PRODUCT_NAME}
						<span className="text-muted-foreground font-medium"> — </span>
						<span className="font-medium">{PRODUCT_TAGLINE}</span>
					</p>

					<PriceHoursDemo />

					{session ? (
						<div className="flex max-w-lg flex-col gap-4">
							{wageCopy ? (
								<p className="text-foreground text-sm leading-relaxed">
									{wageCopy.hourlySentence}
									{wageCopy.salaryBasis ? (
										<>
											{" "}
											That&apos;s based on{" "}
											<strong className="font-semibold">
												{wageCopy.salaryBasis}
											</strong>
											.
										</>
									) : null}
								</p>
							) : (
								<p className="text-muted-foreground text-sm leading-relaxed">
									No active wage yet. Set one so the extension can measure
									prices in hours of your life.
								</p>
							)}

							<div className="flex flex-wrap items-center gap-3">
								<Link
									to="/chat"
									search={{
										message: UPDATE_EARNINGS_CHAT_MESSAGE,
										send: true,
									}}
									className={cn(buttonVariants(), "text-sm")}
								>
									Update my earnings
								</Link>
								<a
									href={CHROME_EXTENSION_STORE_URL}
									target="_blank"
									rel="noreferrer"
									className={cn(
										buttonVariants({ variant: "outline" }),
										"text-sm"
									)}
								>
									Get the Chrome extension
								</a>
							</div>
						</div>
					) : (
						<div className="flex flex-wrap items-center gap-3">
							<Link to="/login" className={cn(buttonVariants(), "text-sm")}>
								Sign in
							</Link>
							<a
								href={CHROME_EXTENSION_STORE_URL}
								target="_blank"
								rel="noreferrer"
								className={cn(
									buttonVariants({ variant: "outline" }),
									"text-sm"
								)}
							>
								Get the Chrome extension
							</a>
						</div>
					)}
				</div>
			</Page.Content>
		</Page>
	);
}
