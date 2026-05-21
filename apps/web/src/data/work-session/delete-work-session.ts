import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wageslav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const deleteWorkSession = createServerFn({ method: "POST" })
	.inputValidator(z.object({ workSessionId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ id: string }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const session = await prisma.workSession.findFirst({
			where: { id: data.workSessionId, userId },
			select: { id: true },
		});
		if (!session) {
			throw new Error("Work session not found");
		}

		await prisma.workSession.delete({ where: { id: session.id } });

		return { id: session.id };
	});
