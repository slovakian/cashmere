import { z } from "zod";

export const userSchema = z.object({
	id: z.string(),
	name: z.string(),
	email: z.string(),
	emailVerified: z.boolean(),
	image: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
});

export const userInputSchema = userSchema.pick({
	name: true,
	email: true,
	emailVerified: true,
	image: true,
});

export const userResultSchema = userSchema.pick({
	id: true,
	name: true,
	email: true,
	emailVerified: true,
	image: true,
	createdAt: true,
	updatedAt: true,
});
