import { z } from "zod";

export const sessionSchema = z.object({
	id: z.string(),
	expiresAt: z.date(),
	token: z.string(),
	createdAt: z.date(),
	updatedAt: z.date(),
	ipAddress: z.string().nullable(),
	userAgent: z.string().nullable(),
	userId: z.string(),
});

export const sessionInputSchema = sessionSchema.pick({
	expiresAt: true,
	token: true,
	ipAddress: true,
	userAgent: true,
	userId: true,
});

export const sessionResultSchema = sessionSchema.pick({
	id: true,
	expiresAt: true,
	createdAt: true,
	updatedAt: true,
	ipAddress: true,
	userAgent: true,
	userId: true,
});
