import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

const inputSchema = z
	.object({
		workSessionId: z.string().min(1),
		startedAt: z.coerce.date(),
		endedAt: z.coerce.date(),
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

export const createWorkSessionBreak = createServerFn({ method: "POST" })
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
		const sessionStart = session.startedAt.getTime();
		const sessionEnd = (session.endedAt ?? new Date()).getTime();

		if (startMs < sessionStart || endMs > sessionEnd) {
			throw new Error("Break must lie within the session window");
		}

		for (const br of session.breaks) {
			const bs = br.startedAt.getTime();
			const be = (br.endedAt ?? new Date()).getTime();

			if (startMs < be && endMs > bs) {
				throw new Error("Break overlaps an existing break");
			}
		}

		const created = await prisma.workSessionBreak.create({
			data: {
				workSessionId: session.id,
				startedAt: data.startedAt,
				endedAt: data.endedAt,
			},
		});

		return { id: created.id };
	});
