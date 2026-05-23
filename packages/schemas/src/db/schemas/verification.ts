import { z } from "zod";

export const verificationSchema = z.object({
	id: z.string(),
	identifier: z.string(),
	value: z.string(),
	expiresAt: z.date(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const verificationInputSchema = verificationSchema.pick({
	identifier: true,
	value: true,
	expiresAt: true,
});

export const verificationResultSchema = verificationSchema.pick({
	id: true,
	identifier: true,
	expiresAt: true,
	createdAt: true,
	updatedAt: true,
});
