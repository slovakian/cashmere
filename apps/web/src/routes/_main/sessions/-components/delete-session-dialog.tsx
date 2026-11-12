import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@wagesav3/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@wagesav3/ui/components/dialog";
import { deleteWorkSession } from "~/data/work-session/delete-work-session";

export function DeleteSessionDialog({
	sessionId,
	open,
	onOpenChange,
}: {
	sessionId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const router = useRouter();
	const [submitting, setSubmitting] = useState(false);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-sm">
				<DialogHeader>
					<DialogTitle className="font-mono text-sm tracking-[0.2em] uppercase">
						Delete session?
					</DialogTitle>
					<DialogDescription>
						This permanently removes the session and its breaks.
					</DialogDescription>
				</DialogHeader>
				<div className="flex items-center justify-end gap-2">
					<Button
						type="button"
						variant="ghost"
						className="font-mono"
						onClick={() => {
							onOpenChange(false);
						}}
						disabled={submitting}
					>
						Cancel
					</Button>
					<Button
						type="button"
						variant="destructive"
						className="font-mono"
						disabled={submitting}
						onClick={async () => {
							if (submitting) {
								return;
							}

							setSubmitting(true);

							try {
								await deleteWorkSession({ data: { workSessionId: sessionId } });
								toast.success("Session deleted");
								onOpenChange(false);
								await router.invalidate();
							} catch (error) {
								const message =
									error instanceof Error ? error.message : "Failed to delete";

								toast.error(message);
							} finally {
								setSubmitting(false);
							}
						}}
					>
						{submitting ? "Deleting…" : "Delete"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
