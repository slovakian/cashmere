import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@wagesav3/ui/components/button";
import { Input } from "@wagesav3/ui/components/input";
import { Label } from "@wagesav3/ui/components/label";
import { Page } from "~/components/page";
import { authClient } from "~/features/auth/client";

export const Route = createFileRoute("/settings/danger-zone")({
	component: DangerZone,
});

const CONFIRM_PHRASE = "delete my account";

function DangerZone() {
	const navigate = useNavigate();
	const [confirmText, setConfirmText] = useState("");
	const [isDeleting, setIsDeleting] = useState(false);

	const canDelete =
		confirmText.trim().toLowerCase() === CONFIRM_PHRASE && !isDeleting;

	async function handleDelete() {
		setIsDeleting(true);
		const { error } = await authClient.deleteUser({});

		if (error) {
			setIsDeleting(false);
			toast.error(error.message ?? "Failed to delete account");

			return;
		}

		toast.success("Account deleted");
		await navigate({ to: "/" });
	}

	return (
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">
						Danger Zone
					</span>
				</Page.HeaderItem>
			</Page.Header>
			<Page.Content className="flex flex-1 flex-col gap-8 p-8">
				<section className="border-destructive/40 bg-destructive/5 flex flex-col gap-4 rounded-md border p-6">
					<header className="flex flex-col gap-1">
						<h2 className="font-mono text-sm tracking-[0.2em] uppercase">
							Delete Account
						</h2>
						<p className="text-muted-foreground text-sm">
							Permanently delete your account and all associated data. This
							action cannot be undone.
						</p>
					</header>

					<div className="flex flex-col gap-2">
						<Label htmlFor="delete-confirm" className="font-mono text-xs">
							Type{" "}
							<span className="text-foreground font-semibold">
								"{CONFIRM_PHRASE}"
							</span>{" "}
							to confirm
						</Label>
						<Input
							id="delete-confirm"
							value={confirmText}
							onChange={(event) => {
								setConfirmText(event.target.value);
							}}
							placeholder={CONFIRM_PHRASE}
							autoComplete="off"
							className="max-w-sm font-mono"
						/>
					</div>

					<div>
						<Button
							variant="destructive"
							disabled={!canDelete}
							onClick={() => {
								void handleDelete();
							}}
						>
							{isDeleting ? "Deleting…" : "Delete my account"}
						</Button>
					</div>
				</section>
			</Page.Content>
		</Page>
	);
}
