import { describe, expect, it, vi, beforeEach } from "vitest";

import { Route } from "./snapshot";

const getSession = vi.fn<() => Promise<unknown>>();
const findMany = vi.fn<() => Promise<unknown>>();

vi.mock(import("@wagesav3/auth"), () => ({
	createAuth: () => ({ api: { getSession } }),
}));

vi.mock(import("@wagesav3/db"), () => ({
	createPrismaClient: () => ({ job: { findMany } }),
}));

vi.mock(import("@wagesav3/env/server"), () => ({
	env: { EXTENSION_ALLOWED_ORIGINS: "chrome-extension://abc" },
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const handler = (Route.options as any).server.handlers.GET as (ctx: {
	request: Request;
}) => Promise<Response>;

function request(originHeader: string | null = "chrome-extension://abc") {
	return new Request("https://wagesav3.procka.org/api/extension/snapshot", {
		headers: originHeader ? { origin: originHeader } : {},
	});
}

beforeEach(() => {
	getSession.mockReset();
	findMany.mockReset();
});

describe("GET /api/extension/snapshot", () => {
	it("returns 401 with CORS headers when no session", async () => {
		getSession.mockResolvedValue(null);
		const res = await handler({ request: request() });
		expect(res.status).toBe(401);
		expect(res.headers.get("access-control-allow-credentials")).toBe("true");
		expect(res.headers.get("access-control-allow-origin")).toBe(
			"chrome-extension://abc"
		);
	});

	it("returns 200 with snapshot for an authed user", async () => {
		getSession.mockResolvedValue({
			user: { id: "u1", email: "x@y", name: "X", image: null },
		});
		findMany.mockResolvedValue([
			{
				id: "j1",
				name: "Barista",
				wageType: "HOURLY",
				hourlyRateMinor: 1800,
				annualSalaryMinor: null,
				annualHours: null,
				currency: "EUR",
				isActive: true,
			},
		]);
		const res = await handler({ request: request() });
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body).toEqual({
			user: { id: "u1", email: "x@y", name: "X", image: null },
			activeJobId: "j1",
			jobs: [
				{
					id: "j1",
					name: "Barista",
					wageType: "HOURLY",
					hourlyRateMinor: 1800,
					annualSalaryMinor: null,
					annualHours: null,
					currency: "EUR",
					isActive: true,
				},
			],
		});
	});

	it("omits CORS allow-origin for non-allowlisted origins", async () => {
		getSession.mockResolvedValue(null);
		const res = await handler({ request: request("https://evil.example") });
		expect(res.headers.get("access-control-allow-origin")).toBeNull();
	});
});
