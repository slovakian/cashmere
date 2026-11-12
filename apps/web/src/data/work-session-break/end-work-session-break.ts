import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const endWorkSessionBreak = createServerFn({ method: "POST" })
	.inputValidator(z.object({ breakId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ endedAt: number }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		// Ownership is enforced through the parent session's userId.
		const workSessionBreak = await prisma.workSessionBreak.findFirst({
			where: { id: data.breakId, workSession: { userId } },
		});

		if (!workSessionBreak) {
			throw new Error("Break not found");
		}

		if (workSessionBreak.endedAt) {
			return { endedAt: workSessionBreak.endedAt.getTime() };
		}

		const endedAt = new Date();
		await prisma.workSessionBreak.update({
			where: { id: workSessionBreak.id },
			data: { endedAt },
		});

		return { endedAt: endedAt.getTime() };
	});
