import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { buildChatSystemPrompt } from "../system-prompt";

const FROZEN_NOW = new Date("2026-05-30T12:00:00.000Z");
const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

function readFixture(name: string) {
	return readFileSync(join(fixturesDir, name), "utf8");
}

function promptFor(userName: string | null) {
	return buildChatSystemPrompt(userName, { now: FROZEN_NOW });
}

describe("buildChatSystemPrompt", () => {
	it("renders the full prompt for a named user", () => {
		expect(promptFor("Jason")).toBe(readFixture("named-user.txt"));
	});

	it("renders the full prompt for an unknown user", () => {
		expect(promptFor(null)).toBe(readFixture("unknown-user.txt"));
	});

	it("includes the salary annualHours interview header", () => {
		const prompt = promptFor(null);
		expect(prompt).toContain("## Salary jobs: annualHours interview");
	});

	it("forbids calling create_job before annualHours is computed for SALARY", () => {
		const prompt = promptFor(null);
		expect(prompt).toMatch(/do NOT call create_job/i);
	});

	it("requires countryCode on every create_job call", () => {
		const prompt = promptFor(null);
		expect(prompt).toMatch(/countryCode.*REQUIRED/i);
		expect(prompt).toMatch(/never call create_job without countryCode/i);
	});
});
