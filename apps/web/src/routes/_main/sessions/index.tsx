import { createFileRoute } from "@tanstack/react-router";

import { Page } from "~/components/page";
import { getJobs } from "~/data/job/get-jobs";
import { getWorkSessions } from "~/data/work-session/get-work-sessions";

import { CreateSessionDialog } from "./-components/create-session-dialog";
import { SessionListItem } from "./-components/session-list-item";

export const Route = createFileRoute("/_main/sessions/")({
	loader: async () => {
		const [sessions, jobs] = await Promise.all([getWorkSessions(), getJobs()]);

		return { sessions, jobs };
	},
	component: SessionsPage,
});

function SessionsPage() {
	const { sessions, jobs } = Route.useLoaderData();

	return (
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">
						Sessions
					</span>
				</Page.HeaderItem>
				<Page.HeaderItem className="ml-auto">
					<CreateSessionDialog jobs={jobs} />
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex flex-1 flex-col gap-6 p-8">
				<header className="flex flex-col gap-1">
					<h2 className="font-mono text-sm tracking-[0.2em] uppercase">
						Your sessions
					</h2>
					<p className="text-muted-foreground text-sm">
						{sessions.length === 0
							? "No sessions yet — log a shift with Add session, or start the timer."
							: `${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}.`}
					</p>
				</header>

				{sessions.length > 0 ? (
					<ul className="border-border bg-card divide-border divide-y rounded-md border">
						{sessions.map((session) => (
							<SessionListItem key={session.id} session={session} jobs={jobs} />
						))}
					</ul>
				) : null}
			</Page.Content>
		</Page>
	);
}
