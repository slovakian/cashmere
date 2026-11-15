import { Link, createFileRoute } from "@tanstack/react-router";
import { Fragment } from "react";

import { Page } from "~/components/page";
import { SenecaMark } from "~/components/seneca-mark";
import { getActiveJob } from "~/data/job/get-active-job";
import { useAuth } from "~/features/auth/query";
import {
	CHROME_EXTENSION_STORE_URL,
	GUIDED_HOME_ACTIONS,
	PRODUCT_NAME,
	PRODUCT_TAGLINE,
} from "~/lib/brand";
import { describeActiveWage } from "~/lib/format-job-wage";
import { senecaLinkClass } from "~/lib/seneca-link";

import { PriceHoursExample } from "./-components/price-hours-demo";
import { SiteLinks } from "./-components/site-links";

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
			<Page.Content className="flex min-h-dvh flex-1 flex-col justify-center">
				<article className="mx-auto flex w-full max-w-xl flex-col gap-6 px-6 py-24 sm:px-8 sm:py-32">
					<SenecaMark />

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
									) : null}
								</p>
							) : (
								<p className="text-foreground text-sm leading-relaxed">
									No active wage yet — set one so the extension can measure
									prices in hours of your life.
								</p>
							)}
							<p className="text-foreground text-sm leading-relaxed">
								You can <GuidedActionList />.
							</p>
						</div>
					) : (
						<p className="text-foreground text-sm leading-relaxed">
							<Link to="/login" className={senecaLinkClass}>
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
							className={senecaLinkClass}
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

function GuidedActionList() {
	const last = GUIDED_HOME_ACTIONS.length - 1;

	return (
		<>
			{GUIDED_HOME_ACTIONS.map((action, index) => (
				<Fragment key={action.id}>
					{index > 0 ? (index === last ? ", or " : ", ") : null}
					<Link
						to="/chat"
						search={{
							message: action.message,
							send: true,
						}}
						className={senecaLinkClass}
						viewTransition
					>
						{action.label}
					</Link>
				</Fragment>
			))}
		</>
	);
}
