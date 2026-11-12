import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

const inputSchema = z
	.object({
		breakId: z.string().min(1),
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

export const updateWorkSessionBreak = createServerFn({ method: "POST" })
	.inputValidator(inputSchema)
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ id: string }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const br = await prisma.workSessionBreak.findFirst({
			where: { id: data.breakId, workSession: { userId } },
			include: {
				workSession: { include: { breaks: true } },
			},
		});

		if (!br) {
			throw new Error("Break not found");
		}

		const session = br.workSession;
		const startMs = data.startedAt.getTime();
		const endMs = data.endedAt.getTime();
		const sessionStart = session.startedAt.getTime();
		const sessionEnd = (session.endedAt ?? new Date()).getTime();

		if (startMs < sessionStart || endMs > sessionEnd) {
			throw new Error("Break must lie within the session window");
		}

		for (const sibling of session.breaks) {
			if (sibling.id === br.id) {
				continue;
			}

			const bs = sibling.startedAt.getTime();
			const be = (sibling.endedAt ?? new Date()).getTime();

			if (startMs < be && endMs > bs) {
				throw new Error("Break overlaps an existing break");
			}
		}

		await prisma.workSessionBreak.update({
			where: { id: br.id },
			data: { startedAt: data.startedAt, endedAt: data.endedAt },
		});

		return { id: br.id };
	});
