import { queryOptions, useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { getSession } from "~/data/auth/get-session";

export const AUTH_QUERY_KEY = "auth";

const AUTH_STALE_TIME_MS = 60_000;

export const authQueryOptions = queryOptions({
	queryKey: [AUTH_QUERY_KEY],
	queryFn: async () => await getSession(),
	staleTime: AUTH_STALE_TIME_MS,
});

export async function prefetchAuth(queryClient: QueryClient) {
	return await queryClient.ensureQueryData(authQueryOptions);
}

export function useAuth() {
	return useQuery(authQueryOptions);
}
