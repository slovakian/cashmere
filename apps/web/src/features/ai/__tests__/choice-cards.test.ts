import { describe, expect, it } from "vitest";

import { parseSuggestChoicesArgs } from "../choice-cards";

describe(parseSuggestChoicesArgs, () => {
	it("parses labeled choices and defaults value to label", () => {
		expect(
			parseSuggestChoicesArgs(
				JSON.stringify({
					choices: [
						{ label: "Hourly" },
						{ label: "Salary", value: "I'm paid salary" },
					],
				})
			)
		).toEqual([
			{ label: "Hourly", value: "Hourly" },
			{ label: "Salary", value: "I'm paid salary" },
		]);
	});

	it("returns null for fewer than two valid choices", () => {
		expect(
			parseSuggestChoicesArgs(JSON.stringify({ choices: [{ label: "Only" }] }))
		).toBeNull();
	});

	it("returns null for invalid JSON", () => {
		expect(parseSuggestChoicesArgs("{")).toBeNull();
	});
});
