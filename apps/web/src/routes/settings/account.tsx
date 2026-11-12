import { createFileRoute } from "@tanstack/react-router";

import { Skeleton } from "@wagesav3/ui/components/skeleton";
import { Page } from "~/components/page";
import { useAuth } from "~/features/auth/query";

export const Route = createFileRoute("/settings/account")({
	component: AccountSettings,
});

function AccountSettings() {
	const { data: session, isPending } = useAuth();

	return (
		<Page>
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">
						Account
					</span>
				</Page.HeaderItem>
			</Page.Header>
			<Page.Content className="flex flex-1 flex-col gap-8 p-8">
				<section className="flex flex-col gap-4">
					<header className="flex flex-col gap-1">
						<h2 className="font-mono text-sm tracking-[0.2em] uppercase">
							Profile
						</h2>
						<p className="text-muted-foreground text-sm">
							Your account information from your sign-in provider.
						</p>
					</header>

					<dl className="border-border bg-card divide-border divide-y rounded-md border font-mono text-sm">
						<Row label="Name">
							{isPending ? (
								<Skeleton className="h-4 w-32" />
							) : (
								(session?.user.name ?? "—")
							)}
						</Row>
						<Row label="Email">
							{isPending ? (
								<Skeleton className="h-4 w-48" />
							) : (
								(session?.user.email ?? "—")
							)}
						</Row>
						<Row label="User ID">
							{isPending ? (
								<Skeleton className="h-4 w-40" />
							) : (
								<span className="text-muted-foreground">
									{session?.user.id ?? "—"}
								</span>
							)}
						</Row>
					</dl>
				</section>
			</Page.Content>
		</Page>
	);
}

function Row({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="grid grid-cols-[8rem_1fr] items-center gap-4 px-4 py-3">
			<dt className="text-muted-foreground text-xs tracking-[0.2em] uppercase">
				{label}
			</dt>
			<dd>{children}</dd>
		</div>
	);
}
