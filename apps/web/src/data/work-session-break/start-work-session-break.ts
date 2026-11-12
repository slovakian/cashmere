import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const startWorkSessionBreak = createServerFn({ method: "POST" })
	.inputValidator(z.object({ workSessionId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(
		async ({ data, context }): Promise<{ id: string; startedAt: number }> => {
			const userId = context.session.user.id;
			const prisma = createPrismaClient();

			const session = await prisma.workSession.findFirst({
				where: { id: data.workSessionId, userId, endedAt: null },
			});

			if (!session) {
				throw new Error("Live work session not found");
			}

			const openBreak = await prisma.workSessionBreak.findFirst({
				where: { workSessionId: session.id, endedAt: null },
			});

			if (openBreak) {
				return { id: openBreak.id, startedAt: openBreak.startedAt.getTime() };
			}

			const created = await prisma.workSessionBreak.create({
				data: { workSessionId: session.id, startedAt: new Date() },
			});

			return { id: created.id, startedAt: created.startedAt.getTime() };
		}
	);
