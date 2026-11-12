import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wagesav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const deleteJob = createServerFn({ method: "POST" })
	.inputValidator(z.object({ jobId: z.string().min(1) }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<{ id: string }> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		const existing = await prisma.job.findFirst({
			where: { id: data.jobId, userId },
			select: { id: true },
		});

		if (!existing) {
			throw new Error("Job not found");
		}

		// Historical work sessions used Restrict; with the site timer gone, clear
		// orphaned sessions (breaks cascade) so jobs remain deletable.
		await prisma.$transaction(async (tx) => {
			await tx.workSession.deleteMany({ where: { jobId: existing.id } });
			await tx.job.delete({ where: { id: existing.id } });
		});

		return { id: existing.id };
	});
