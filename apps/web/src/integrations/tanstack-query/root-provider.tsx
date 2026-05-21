import { QueryClient } from "@tanstack/react-query";

const SSR_STALE_TIME_MS = 60_000;

export function createQueryClient() {
	return new QueryClient({
		defaultOptions: {
			queries: {
				// Avoid refetching immediately after SSR hydration.
				staleTime: SSR_STALE_TIME_MS,
			},
		},
	});
}

export function getContext() {
	const queryClient = createQueryClient();

	return {
		queryClient,
	};
}

export default function TanstackQueryProvider() {}
