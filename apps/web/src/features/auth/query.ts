import { queryOptions, useQuery } from "@tanstack/react-query";

import { authClient } from "./client";

export const AUTH_QUERY_KEY = "auth";

export const authQueryOptions = queryOptions({
	queryKey: [AUTH_QUERY_KEY],
	queryFn: async () => {
		const { data } = await authClient.getSession();
		return data;
	},
});

export function useAuth() {
	return useQuery(authQueryOptions);
}
