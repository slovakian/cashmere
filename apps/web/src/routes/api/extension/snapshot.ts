import { createFileRoute } from "@tanstack/react-router";

import { createAuth } from "@wagesav3/auth";
import { createPrismaClient } from "@wagesav3/db";
import { env } from "@wagesav3/env/server";
import { accountSnapshotSchema } from "@wagesav3/schemas";
import type { AccountSnapshot } from "@wagesav3/schemas";

function corsHeaders(request: Request): Headers {
	const headers = new Headers({
		"access-control-allow-credentials": "true",
		"access-control-allow-methods": "GET, OPTIONS",
		"access-control-allow-headers": "content-type",
		vary: "origin",
	});

	const origin = request.headers.get("origin");

	const allowed = (env.EXTENSION_ALLOWED_ORIGINS ?? "")
		.split(",")
		.map((s: string) => s.trim())
		.filter(Boolean);

	if (origin && allowed.includes(origin)) {
		headers.set("access-control-allow-origin", origin);
	}

	return headers;
}

export const Route = createFileRoute("/api/extension/snapshot")({
	server: {
		handlers: {
			OPTIONS: async ({ request }) =>
				new Response(null, { status: 204, headers: corsHeaders(request) }),
			GET: async ({ request }) => {
				const headers = corsHeaders(request);

				const session = await createAuth().api.getSession({
					headers: request.headers,
				});

				if (!session) {
					return new Response("", { status: 401, headers });
				}

				const prisma = createPrismaClient();

				const jobs = await prisma.job.findMany({
					where: { userId: session.user.id },
					orderBy: [{ isActive: "desc" }, { name: "asc" }],
				});

				const activeJob = jobs.find((j) => j.isActive) ?? null;

				const snapshot: AccountSnapshot = {
					user: {
						id: session.user.id,
						email: session.user.email,
						name: session.user.name ?? null,
						image: session.user.image ?? null,
					},
					activeJobId: activeJob?.id ?? null,
					jobs: jobs.map((j) => ({
						id: j.id,
						name: j.name,
						wageType: j.wageType,
						hourlyRateMinor: j.hourlyRateMinor,
						annualSalaryMinor: j.annualSalaryMinor,
						annualHours: j.annualHours,
						currency: j.currency,
						isActive: j.isActive,
					})),
				};

				const parsed = accountSnapshotSchema.parse(snapshot);
				headers.set("content-type", "application/json");

				return new Response(JSON.stringify(parsed), { status: 200, headers });
			},
		},
	},
});
