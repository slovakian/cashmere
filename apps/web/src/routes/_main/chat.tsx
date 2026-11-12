import { createFileRoute, redirect } from "@tanstack/react-router";

import { Page } from "~/components/page";
import { ChatPanel } from "~/features/ai";
import { prefetchAuth } from "~/features/auth/query";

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
			<Page.Header>
				<Page.HeaderItem>
					<span className="font-mono text-xs tracking-[0.2em] uppercase">
						Chat
					</span>
				</Page.HeaderItem>
				<Page.HeaderItem className="ml-auto">
					<SiteLinks />
				</Page.HeaderItem>
			</Page.Header>

			<Page.Content className="flex min-h-0 flex-1 flex-col">
				<ChatPanel
					initialMessage={message}
					autoSend={Boolean(message && send)}
				/>
			</Page.Content>
		</Page>
	);
}
