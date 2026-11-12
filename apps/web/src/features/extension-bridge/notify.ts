import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { authQueryOptions } from "~/features/auth/query";

export type ExtensionEventKind = "login" | "logout" | "jobChange";

export const EXTENSION_EVENT_NAME = "wagesav3:auth-changed";

export function notifyExtension(kind: ExtensionEventKind): void {
	if (typeof window === "undefined") {
		return;
	}

	window.dispatchEvent(
		new CustomEvent(EXTENSION_EVENT_NAME, { detail: { kind } })
	);
}

/** Mount once at the app root so the extension bridge sees login + logout transitions. */
export function useEmitExtensionAuthChange(): void {
	const { data } = useQuery(authQueryOptions);
	const previousUserId = useRef<string | null | undefined>(undefined);

	useEffect(() => {
		const currentUserId = data?.user?.id ?? null;

		if (previousUserId.current === undefined) {
			previousUserId.current = currentUserId;

			if (currentUserId) {
				notifyExtension("login");
			}

			return;
		}

		if (previousUserId.current !== currentUserId) {
			notifyExtension(currentUserId ? "login" : "logout");
			previousUserId.current = currentUserId;
		}
	}, [data]);
}
