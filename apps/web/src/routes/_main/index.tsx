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

import { PriceHoursExample } from "./-components/price-hours-demo";
import { SiteLinks } from "./-components/site-links";

export const Route = createFileRoute("/_main/")({
	loader: async () => ({ activeJob: await getActiveJob() }),
	component: HomeComponent,
});

const linkClass = cn(buttonVariants({ variant: "link" }), "h-auto p-0 text-sm");

function HomeComponent() {
	const { data: session } = useAuth();
	const { activeJob } = Route.useLoaderData();
	const wageCopy = activeJob ? describeActiveWage(activeJob) : null;

	return (
		<Page>
			<Page.Content className="section-soft flex flex-1 flex-col">
				<article className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-6 py-16 sm:px-8">
					<img
						src="/favicon32.png"
						alt=""
						width={32}
						height={32}
						className="size-8"
					/>

					<p className="font-heading text-foreground text-2xl leading-snug tracking-tight text-balance sm:text-3xl">
						<strong className="font-semibold">{PRODUCT_NAME}</strong>
						<span className="text-muted-foreground font-normal"> — </span>
						<span className="font-normal">{PRODUCT_TAGLINE}</span>
					</p>

					<p className="text-foreground text-sm leading-relaxed">
						Set your wage. {PRODUCT_NAME} converts prices into hours of life
						spent to buy that thing.
					</p>

					<PriceHoursExample />

					{session ? (
						<div className="flex flex-col gap-3">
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
									) : null}{" "}
									<Link
										to="/chat"
										search={{
											message: UPDATE_EARNINGS_CHAT_MESSAGE,
											send: true,
										}}
										className={linkClass}
									>
										Update my earnings
									</Link>
									.
								</p>
							) : (
								<p className="text-foreground text-sm leading-relaxed">
									No active wage yet.{" "}
									<Link
										to="/chat"
										search={{
											message: UPDATE_EARNINGS_CHAT_MESSAGE,
											send: true,
										}}
										className={linkClass}
									>
										Set your earnings
									</Link>{" "}
									so the extension can measure prices in hours of your life.
								</p>
							)}
						</div>
					) : (
						<p className="text-foreground text-sm leading-relaxed">
							<Link to="/login" className={linkClass}>
								Sign in
							</Link>{" "}
							to save your wage so the extension can convert prices into hours
							of your life — not just a guest estimate.
						</p>
					)}

					<p className="text-foreground text-sm leading-relaxed">
						<a
							href={CHROME_EXTENSION_STORE_URL}
							target="_blank"
							rel="noreferrer"
							className={linkClass}
						>
							Get the Chrome Extension
						</a>
						. Firefox and Safari are not supported yet.
					</p>

					<SiteLinks className="pt-2" />
				</article>
			</Page.Content>
		</Page>
	);
}
