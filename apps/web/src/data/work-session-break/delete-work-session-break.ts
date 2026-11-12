import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const deleteWorkSessionBreak = createServerFn({ method: "POST" })
	.inputValidator(z.object({ breakId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ id: string }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const br = await prisma.workSessionBreak.findFirst({
			where: { id: data.breakId, workSession: { userId } },
			select: { id: true },
		});

		if (!br) {
			throw new Error("Break not found");
		}

		await prisma.workSessionBreak.delete({ where: { id: br.id } });

		return { id: br.id };
	});
