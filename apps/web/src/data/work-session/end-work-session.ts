import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const endWorkSession = createServerFn({ method: "POST" })
	.inputValidator(z.object({ workSessionId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ endedAt: number }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const session = await prisma.workSession.findFirst({
			where: { id: data.workSessionId, userId },
		});

		if (!session) {
			throw new Error("Work session not found");
		}

		if (session.endedAt) {
			return { endedAt: session.endedAt.getTime() };
		}

		const endedAt = new Date();

		await prisma.$transaction([
			// Close any still-open break first so billable time stays correct.
			prisma.workSessionBreak.updateMany({
				where: { workSessionId: session.id, endedAt: null },
				data: { endedAt },
			}),
			prisma.workSession.update({
				where: { id: session.id },
				data: { endedAt },
			}),
		]);

		return { endedAt: endedAt.getTime() };
	});
