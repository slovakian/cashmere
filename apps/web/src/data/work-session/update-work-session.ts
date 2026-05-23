import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wageslav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

const inputSchema = z
	.object({
		workSessionId: z.string().min(1),
		startedAt: z.coerce.date(),
		endedAt: z.coerce.date(),
		note: z.string().trim().max(2000).optional().nullable(),
	})
	.superRefine((value, ctx) => {
		if (value.endedAt.getTime() <= value.startedAt.getTime()) {
			ctx.addIssue({
				code: "custom",
				message: "endedAt must be after startedAt",
				path: ["endedAt"],
			});
		}
	});

export const updateWorkSession = createServerFn({ method: "POST" })
	.inputValidator(inputSchema)
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ id: string }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const session = await prisma.workSession.findFirst({
			where: { id: data.workSessionId, userId },
			include: { breaks: true },
		});
		if (!session) {
			throw new Error("Work session not found");
		}

		const startMs = data.startedAt.getTime();
		const endMs = data.endedAt.getTime();

		for (const br of session.breaks) {
			const bs = br.startedAt.getTime();
			const be = (br.endedAt ?? br.startedAt).getTime();
			if (bs < startMs || be > endMs) {
				throw new Error(
					"Existing breaks fall outside the new session window — adjust or remove them first",
				);
			}
		}

		await prisma.workSession.update({
			where: { id: session.id },
			data: {
				startedAt: data.startedAt,
				endedAt: data.endedAt,
				note: data.note ?? null,
			},
		});

		return { id: session.id };
	});
