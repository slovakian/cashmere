import { describe, expect, it } from "vite-plus/test";

import { WAGE_PER_HOUR, minutesToAfford } from "./wage";

describe("minutesToAfford", () => {
	it("converts amount and hourly rate to minutes", () => {
		expect.hasAssertions();
		expect(minutesToAfford(20, 20)).toBe(60);
		expect(minutesToAfford(10, 20)).toBe(30);
	});
});

describe("WAGE_PER_HOUR", () => {
	it("is twenty for v1", () => {
		expect.hasAssertions();
		expect(WAGE_PER_HOUR).toBe(20);
	});
});
