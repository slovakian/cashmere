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
			select: { id: true, isActive: true },
		});

		if (!existing) {
			throw new Error("Job not found");
		}

		const sessionCount = await prisma.workSession.count({
			where: { jobId: existing.id },
		});

		if (sessionCount > 0) {
			throw new Error(
				`Job has ${sessionCount} work session(s) and cannot be deleted. Delete its sessions first or keep the job for history.`
			);
		}

		await prisma.job.delete({ where: { id: existing.id } });

		return { id: existing.id };
	});
