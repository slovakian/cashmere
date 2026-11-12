import { createFileRoute } from "@tanstack/react-router";

import { Page } from "~/components/page";
import { getJobs } from "~/data/job/get-jobs";
import { formatJobAnnualSalary, formatJobWage } from "~/lib/format-job-wage";

import { SiteLinks } from "../-components/site-links";
import { CreateJobForm } from "./-components/create-job-form";

export const Route = createFileRoute("/_main/jobs/")({
	loader: async () => await getJobs(),
	component: JobsPage,
});

function JobsPage() {
	const jobs = Route.useLoaderData();

	return (
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">
						Jobs
					</span>
				</Page.HeaderItem>
				<Page.HeaderItem className="ml-auto">
					<SiteLinks />
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex flex-1 flex-col gap-10 p-8">
				<section className="flex max-w-lg flex-col gap-4">
					<header className="flex flex-col gap-1">
						<h2 className="font-mono text-sm tracking-[0.2em] uppercase">
							Add a job
						</h2>
						<p className="text-muted-foreground text-sm">
							Save wage details for each income source. Set one as active so the
							browser extension can convert prices into life-time cost.
						</p>
					</header>
					<CreateJobForm />
				</section>

				<section className="flex flex-col gap-4">
					<header className="flex flex-col gap-1">
						<h2 className="font-mono text-sm tracking-[0.2em] uppercase">
							Your jobs
						</h2>
						<p className="text-muted-foreground text-sm">
							{jobs.length === 0
								? "No jobs yet — create one above for the extension."
								: `${jobs.length} saved ${jobs.length === 1 ? "job" : "jobs"}.`}
						</p>
					</header>

					{jobs.length > 0 ? (
						<ul className="border-border bg-card divide-border divide-y rounded-md border font-mono text-sm">
							{jobs.map((job) => {
								const annualSalary = formatJobAnnualSalary(job);

								return (
									<li key={job.id} className="flex flex-col gap-3 px-4 py-3">
										<div className="grid grid-cols-[1fr_auto] items-center gap-4">
											<div className="flex flex-col gap-0.5">
												<span className="text-foreground">{job.name}</span>
												<span className="text-muted-foreground text-xs">
													{formatJobWage(job)}
													{annualSalary ? (
														<span className="text-muted-foreground/70">
															{" "}
															· {annualSalary}
														</span>
													) : null}
													<span className="text-muted-foreground/70">
														{" "}
														· {job.currency}
													</span>
												</span>
											</div>
											{job.isActive ? (
												<span className="text-primary text-xs tracking-[0.2em] uppercase">
													Active
												</span>
											) : null}
										</div>
										{job.notes ? (
											<div
												data-testid="job-notes"
												className="border-border/60 bg-muted/30 flex flex-col gap-1 rounded-md border px-3 py-2"
											>
												<span className="text-muted-foreground text-[10px] tracking-[0.2em] uppercase">
													AI assumptions
												</span>
												<p className="text-foreground/80 text-xs whitespace-pre-wrap">
													{job.notes}
												</p>
												<span className="text-muted-foreground/80 text-[10px]">
													Ask the AI in chat to revise these assumptions.
												</span>
											</div>
										) : null}
									</li>
								);
							})}
						</ul>
					) : null}
				</section>
			</Page.Content>
		</Page>
	);
}
