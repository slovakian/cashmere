import { createFileRoute } from "@tanstack/react-router";

import { Page } from "~/components/page";
import { getJobs } from "~/data/job/get-jobs";
import { formatJobWage } from "~/lib/format-job-wage";

import { CreateJobForm } from "./-components/create-job-form";

export const Route = createFileRoute("/_main/jobs/")({
	loader: () => getJobs(),
	component: JobsPage,
});

function JobsPage() {
	const jobs = Route.useLoaderData();

	return (
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">Jobs</span>
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex flex-1 flex-col gap-10 p-8">
				<section className="flex max-w-lg flex-col gap-4">
					<header className="flex flex-col gap-1">
						<h2 className="font-mono text-sm tracking-[0.2em] uppercase">Add a job</h2>
						<p className="text-muted-foreground text-sm">
							Save wage details for each income source. Pick a job on the timer, or choose None to
							enter a wage manually.
						</p>
					</header>
					<CreateJobForm />
				</section>

				<section className="flex flex-col gap-4">
					<header className="flex flex-col gap-1">
						<h2 className="font-mono text-sm tracking-[0.2em] uppercase">Your jobs</h2>
						<p className="text-muted-foreground text-sm">
							{jobs.length === 0
								? "No jobs yet — create one above to use it on the timer."
								: `${jobs.length} saved ${jobs.length === 1 ? "job" : "jobs"}.`}
						</p>
					</header>

					{jobs.length > 0 ? (
						<ul className="border-border bg-card divide-border divide-y rounded-md border font-mono text-sm">
							{jobs.map((job) => (
								<li key={job.id} className="grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-3">
									<div className="flex flex-col gap-0.5">
										<span className="text-foreground">{job.name}</span>
										<span className="text-muted-foreground text-xs">
											{formatJobWage(job)}
											<span className="text-muted-foreground/70"> · {job.currency}</span>
										</span>
									</div>
									{job.isActive ? (
										<span className="text-primary text-xs tracking-[0.2em] uppercase">Active</span>
									) : null}
								</li>
							))}
						</ul>
					) : null}
				</section>
			</Page.Content>
		</Page>
	);
}
