import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { tanstackStartCookies } from "better-auth/tanstack-start";

import { createPrismaClient } from "@wageslav3/db";
import { env } from "@wageslav3/env/server";

export function createAuth() {
	const prisma = createPrismaClient();

	return betterAuth({
		database: prismaAdapter(prisma, {
			provider: "sqlite",
		}),
		trustedOrigins: [
			env.CORS_ORIGIN,
			...(env.EXTENSION_ALLOWED_ORIGINS ?? "")
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean),
		],
		secret: env.BETTER_AUTH_SECRET,
		baseURL: env.BETTER_AUTH_URL,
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
		plugins: [tanstackStartCookies()],
	});
}
