import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { createPrismaClient } from "@wageslav3/db";
import { protectedMiddleware } from "~/data/middleware/protected";

export const setActiveJob = createServerFn({ method: "POST" })
	.inputValidator(z.object({ jobId: z.string().min(1).nullable() }))
	.middleware([protectedMiddleware])
	.handler(async ({ data, context }): Promise<void> => {
		const userId = context.session.user.id;
		const prisma = createPrismaClient();

		await prisma.$transaction(async (tx) => {
			await tx.job.updateMany({
				where: { userId, isActive: true },
				data: { isActive: false },
			});

			if (data.jobId) {
				const updated = await tx.job.updateMany({
					where: { id: data.jobId, userId },
					data: { isActive: true },
				});
				if (updated.count === 0) {
					throw new Error("Job not found");
				}
			}
		});
	});
