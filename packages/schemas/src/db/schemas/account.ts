import { z } from "zod";

export const accountSchema = z.object({
	id: z.string(),
	accountId: z.string(),
	providerId: z.string(),
	userId: z.string(),
	accessToken: z.string().nullable(),
	refreshToken: z.string().nullable(),
	idToken: z.string().nullable(),
	accessTokenExpiresAt: z.date().nullable(),
	refreshTokenExpiresAt: z.date().nullable(),
	scope: z.string().nullable(),
	password: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const accountInputSchema = accountSchema.pick({
	accountId: true,
	providerId: true,
	userId: true,
	accessToken: true,
	refreshToken: true,
	idToken: true,
	accessTokenExpiresAt: true,
	refreshTokenExpiresAt: true,
	scope: true,
	password: true,
});

export const accountResultSchema = accountSchema.pick({
	id: true,
	accountId: true,
	providerId: true,
	userId: true,
	accessTokenExpiresAt: true,
	refreshTokenExpiresAt: true,
	scope: true,
	createdAt: true,
	updatedAt: true,
});
