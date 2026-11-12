import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@wagesav3/ui/components/dialog";
import type { TimerSnapshotJob } from "~/data/timer/get-timer-snapshot";
import { createWorkSessionBreak } from "~/data/work-session-break/create-work-session-break";
import { deleteWorkSessionBreak } from "~/data/work-session-break/delete-work-session-break";
import { updateWorkSessionBreak } from "~/data/work-session-break/update-work-session-break";
import type { WorkSessionRow } from "~/data/work-session/get-work-sessions";
import { updateWorkSession } from "~/data/work-session/update-work-session";

import { SessionForm } from "./session-form";

export function EditSessionDialog({
	session,
	jobs,
	open,
	onOpenChange,
}: {
	session: WorkSessionRow;
	jobs: readonly TimerSnapshotJob[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const router = useRouter();
	const [submitting, setSubmitting] = useState(false);

	const originalBreaks = session.breaks;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-xl">
				<DialogHeader>
					<DialogTitle className="font-mono text-sm tracking-[0.2em] uppercase">
						Edit session
					</DialogTitle>
					<DialogDescription>
						Adjust times, note, and breaks. Job is locked.
					</DialogDescription>
				</DialogHeader>
				<SessionForm
					mode="edit"
					jobs={jobs}
					submitLabel="Save changes"
					initialValues={{
						jobId: session.jobId,
						timeMode: "endTime",
						startedAt: new Date(session.startedAt),
						endedAt: new Date(session.endedAt),
						note: session.note ?? "",
						breaks: originalBreaks.map((b) => ({
							id: b.id,
							startedAt: new Date(b.startedAt),
							endedAt: new Date(b.endedAt),
						})),
					}}
					onCancel={() => {
						onOpenChange(false);
					}}
					onSubmit={async (parsed) => {
						if (submitting) {
							return;
						}

						setSubmitting(true);

						try {
							// 1. Update the session window/note first.
							await updateWorkSession({
								data: {
									workSessionId: session.id,
									startedAt: parsed.startedAt,
									endedAt: parsed.endedAt,
									note: parsed.note,
								},
							});

							// 2. Diff breaks by id.
							const originalById = new Map(
								originalBreaks.map((b) => [b.id, b])
							);

							const submittedIds = new Set<string>();
							const promises: Promise<unknown>[] = [];

							for (const br of parsed.breaks) {
								if (br.id) {
									submittedIds.add(br.id);
									const orig = originalById.get(br.id);

									const changed =
										!orig ||
										orig.startedAt !== br.startedAt.getTime() ||
										orig.endedAt !== br.endedAt.getTime();

									if (changed) {
										promises.push(
											updateWorkSessionBreak({
												data: {
													breakId: br.id,
													startedAt: br.startedAt,
													endedAt: br.endedAt,
												},
											})
										);
									}
								} else {
									promises.push(
										createWorkSessionBreak({
											data: {
												workSessionId: session.id,
												startedAt: br.startedAt,
												endedAt: br.endedAt,
											},
										})
									);
								}
							}

							for (const orig of originalBreaks) {
								if (!submittedIds.has(orig.id)) {
									promises.push(
										deleteWorkSessionBreak({ data: { breakId: orig.id } })
									);
								}
							}

							await Promise.all(promises);

							toast.success("Session updated");
							onOpenChange(false);
							await router.invalidate();
						} finally {
							setSubmitting(false);
						}
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
