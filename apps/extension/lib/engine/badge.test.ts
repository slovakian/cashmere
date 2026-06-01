import { describe, expect, it } from "vite-plus/test";

import { computeBadgeContent } from "./badge";

const fx = {
	asOf: "2026-01-01",
	base: "USD",
	rates: { USD: 1, EUR: 0.5 },
} as const;

const wage = { wageCurrency: "USD", hourlyRate: 20, fxTable: fx };

describe("computeBadgeContent", () => {
	it("converts work time for a same-currency price", () => {
		expect.hasAssertions();
		const content = computeBadgeContent(
			{ start: 0, end: 3, amount: 50, currencyCode: "USD", raw: "$50" },
			wage,
		);
		expect(content).toStrictEqual({
			text: " (2h 30m)",
			ariaLabel: "Life cost: 2 hours 30 minutes",
		});
	});

	it("converts a foreign price through the FX table first", () => {
		expect.hasAssertions();
		// EUR 10 → 20 USD (rate 0.5) → 60 minutes at $20/hr.
		const content = computeBadgeContent(
			{ start: 0, end: 3, amount: 10, currencyCode: "EUR", raw: "€10" },
			wage,
		);
		expect(content?.text).toBe(" (1h 0m)");
	});

	it("returns null for a foreign price when conversion is disabled", () => {
		expect.hasAssertions();
		expect(
			computeBadgeContent(
				{ start: 0, end: 3, amount: 10, currencyCode: "EUR", raw: "€10" },
				{ ...wage, convertForeign: false },
			),
		).toBeNull();
	});

	it("returns null when the FX table has no rate", () => {
		expect.hasAssertions();
		expect(
			computeBadgeContent(
				{ start: 0, end: 3, amount: 10, currencyCode: "JPY", raw: "¥10" },
				wage,
			),
		).toBeNull();
	});

	it("returns null for amounts below the minimum threshold (in wage currency)", () => {
		expect.hasAssertions();
		expect(
			computeBadgeContent(
				{ start: 0, end: 2, amount: 1, currencyCode: "USD", raw: "$1" },
				{ ...wage, minThreshold: 5 },
			),
		).toBeNull();
	});

	it("honours the workDays display format", () => {
		expect.hasAssertions();
		const content = computeBadgeContent(
			{ start: 0, end: 5, amount: 1280, currencyCode: "USD", raw: "$1280" },
			{ ...wage, displayFormat: "workDays" },
		);
		// $1280 / $20 = 64h = 8 work days.
		expect(content?.text).toBe(" (8.0 work days)");
	});
});
