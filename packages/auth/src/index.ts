import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { oAuthProxy } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";

import { createPrismaClient } from "@wageslav3/db";
import { env } from "@wageslav3/env/server";

const PRODUCTION_URL = "https://wageslav3.procka.org";

function isPullRequestDeploy(appUrl: string) {
	return appUrl.includes("pr-");
}

export function createAuth() {
	const prisma = createPrismaClient();

	return betterAuth({
		database: prismaAdapter(prisma, {
			provider: "sqlite",
		}),
		trustedOrigins: [
			env.APP_URL,
			PRODUCTION_URL,
			"https://pr-*.wageslav3.procka.org",
			...(env.EXTENSION_ALLOWED_ORIGINS ?? "")
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean),
		],
		secret: env.BETTER_AUTH_SECRET,
		baseURL: env.APP_URL,
		socialProviders: {
			google: {
				clientId: env.GOOGLE_CLIENT_ID,
				clientSecret: env.GOOGLE_CLIENT_SECRET,
			},
		},
		user: {
			deleteUser: {
				enabled: true,
			},
		},
		plugins: [
			...(isPullRequestDeploy(env.APP_URL)
				? [oAuthProxy({ productionURL: PRODUCTION_URL })]
				: []),
			tanstackStartCookies(),
		],
	});
}
