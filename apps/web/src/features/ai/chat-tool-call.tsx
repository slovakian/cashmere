import { useEffect, useState } from "react";

import {
	Item,
	ItemContent,
	ItemMedia,
	ItemTitle,
} from "@wagesav3/ui/components/item";

export const TOOL_LABELS: Record<
	string,
	{ active: string; done: string; failed: string }
> = {
	list_jobs: {
		active: "Reading jobs",
		done: "Read jobs",
		failed: "Couldn't read jobs",
	},
	create_job: {
		active: "Creating job",
		done: "Created job",
		failed: "Couldn't create job",
	},
	update_job: {
		active: "Updating job",
		done: "Updated job",
		failed: "Couldn't update job",
	},
	delete_job: {
		active: "Deleting job",
		done: "Deleted job",
		failed: "Couldn't delete job",
	},
	set_active_job: {
		active: "Switching active job",
		done: "Switched active job",
		failed: "Couldn't switch active job",
	},
	list_sessions: {
		active: "Reading sessions",
		done: "Read sessions",
		failed: "Couldn't read sessions",
	},
	create_session: {
		active: "Logging session",
		done: "Logged session",
		failed: "Couldn't log session",
	},
	update_session: {
		active: "Editing session",
		done: "Edited session",
		failed: "Couldn't edit session",
	},
	delete_session: {
		active: "Deleting session",
		done: "Deleted session",
		failed: "Couldn't delete session",
	},
};

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function Spinner() {
	const [i, setI] = useState(0);
	useEffect(() => {
		const id = setInterval(() => {
			setI((v) => (v + 1) % SPINNER_FRAMES.length);
		}, 80);

		return () => {
			clearInterval(id);
		};
	}, []);

	return (
		<span className="inline-block w-[1ch] text-center tabular-nums">
			{SPINNER_FRAMES[i]}
		</span>
	);
}

function Dots() {
	const [i, setI] = useState(1);
	useEffect(() => {
		const id = setInterval(() => {
			setI((v) => (v % 3) + 1);
		}, 350);

		return () => {
			clearInterval(id);
		};
	}, []);

	return (
		<span aria-hidden className="inline-block w-[3ch] text-left tabular-nums">
			{".".repeat(i)}
		</span>
	);
}

export function ToolCallItem({
	name,
	done,
	failed,
	inFlight,
}: {
	name: string;
	done: boolean;
	failed: boolean;
	inFlight: boolean;
}) {
	const label = TOOL_LABELS[name] ?? { active: name, done: name, failed: name };
	const isActive = !done && !failed && inFlight;

	const containerClass = failed
		? "border-destructive/30 bg-destructive/[0.06] text-destructive/90"
		: done
			? "border-primary/15 bg-primary/[0.04] text-primary/60"
			: isActive
				? "border-primary/15 bg-primary/[0.04] text-primary/80"
				: "border-primary/15 bg-primary/[0.04] text-primary/50";

	return (
		<Item
			size="xs"
			className={`${containerClass} rounded-md border py-1 font-mono`}
		>
			<ItemMedia
				variant="icon"
				className={failed ? "text-destructive/80" : "text-primary/70"}
			>
				{failed ? (
					<span className="inline-block w-[1ch] text-center text-[11px]">
						✕
					</span>
				) : done ? (
					<span className="inline-block w-[1ch] text-center text-[11px]">
						✓
					</span>
				) : isActive ? (
					<Spinner />
				) : (
					<span className="inline-block w-[1ch] text-center text-[11px]">
						·
					</span>
				)}
			</ItemMedia>
			<ItemContent>
				<ItemTitle className="text-[11px] font-normal tracking-tight">
					{failed ? (
						label.failed
					) : done ? (
						label.done
					) : isActive ? (
						<>
							{label.active}
							<Dots />
						</>
					) : (
						label.active
					)}
				</ItemTitle>
			</ItemContent>
		</Item>
	);
}
