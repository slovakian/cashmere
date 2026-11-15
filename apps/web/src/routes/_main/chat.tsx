import { Link, createFileRoute, redirect } from "@tanstack/react-router";

import { Page } from "~/components/page";
import { SenecaMark } from "~/components/seneca-mark";
import { ChatPanel } from "~/features/ai";
import { prefetchAuth } from "~/features/auth/query";
import { PRODUCT_NAME } from "~/lib/brand";

import { SiteLinks } from "./-components/site-links";

export interface ChatSearch {
	message?: string;
	send?: boolean;
}

function parseChatSearch(raw: Record<string, unknown>): ChatSearch {
	const message = typeof raw.message === "string" ? raw.message : undefined;
	const sendRaw = raw.send;

	const send =
		sendRaw === true || sendRaw === "true" || sendRaw === "1" || sendRaw === 1;

	return {
		message,
		send: send ? true : undefined,
	};
}

export const Route = createFileRoute("/_main/chat")({
	validateSearch: (search: Record<string, unknown>) => parseChatSearch(search),
	beforeLoad: async ({ context }) => {
		const session = await prefetchAuth(context.queryClient);

		if (!session) {
			throw redirect({ to: "/login" });
		}
	},
	component: ChatPage,
});

function ChatPage() {
	const { message, send } = Route.useSearch();

	return (
		<Page>
			<Page.Content className="flex min-h-dvh flex-1 flex-col p-3 sm:p-4 md:p-6">
				<div className="border-border bg-card/50 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border shadow-xs">
					<header className="border-border flex shrink-0 items-center gap-3 border-b px-4 py-3">
						<Link
							to="/"
							aria-label={`${PRODUCT_NAME} home`}
							viewTransition
							className="shrink-0"
						>
							<SenecaMark className="size-7" size={28} />
						</Link>
						<span className="text-muted-foreground font-mono text-xs tracking-[0.2em] uppercase">
							Chat
						</span>
						<SiteLinks className="ml-auto" />
					</header>

					<div className="flex min-h-0 flex-1 flex-col">
						<ChatPanel
							initialMessage={message}
							autoSend={Boolean(message && send)}
						/>
					</div>
				</div>
			</Page.Content>
		</Page>
	);
}
