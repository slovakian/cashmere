import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildChatSystemPrompt } from "../system-prompt";

const FROZEN_NOW = new Date("2026-05-30T12:00:00.000Z");

beforeAll(() => {
	vi.useFakeTimers();
	vi.setSystemTime(FROZEN_NOW);
});

afterAll(() => {
	vi.useRealTimers();
});

describe("buildChatSystemPrompt", () => {
	it("renders the full prompt for a named user", () => {
		expect(buildChatSystemPrompt("Jason")).toMatchSnapshot();
	});

	it("renders the full prompt for an unknown user", () => {
		expect(buildChatSystemPrompt(null)).toMatchSnapshot();
	});

	it("includes the salary annualHours interview header", () => {
		const prompt = buildChatSystemPrompt(null);
		expect(prompt).toContain("## Salary jobs: annualHours interview");
	});

	it("forbids calling create_job before annualHours is computed for SALARY", () => {
		const prompt = buildChatSystemPrompt(null);
		expect(prompt).toMatch(/do NOT call create_job/i);
	});

	it("requires countryCode on every create_job call", () => {
		const prompt = buildChatSystemPrompt(null);
		expect(prompt).toMatch(/countryCode.*REQUIRED/i);
		expect(prompt).toMatch(/never call create_job without countryCode/i);
	});
});
