import { describe, expect, it } from "vite-plus/test";

import { findPrices } from "./price-detector";

const usd = { globalDefault: "USD" } as const;

describe("findPrices — symbol position and code-vs-symbol (§6.3)", () => {
	it("detects a prefixed symbol", () => {
		expect.hasAssertions();
		const [match] = findPrices("It costs $12.99 today", usd);
		expect(match).toMatchObject({
			amount: 12.99,
			currencyCode: "USD",
			raw: "$12.99",
		});
	});

	it("detects a suffixed symbol with a space", () => {
		expect.hasAssertions();
		const [match] = findPrices("Total 12,99 €", { globalDefault: "EUR" });
		expect(match).toMatchObject({ amount: 12.99, currencyCode: "EUR" });
	});

	it("detects an ISO code on either side", () => {
		expect.hasAssertions();
		expect(findPrices("USD 12", usd)[0]).toMatchObject({
			amount: 12,
			currencyCode: "USD",
		});
		expect(findPrices("12.00 USD", usd)[0]).toMatchObject({
			amount: 12,
			currencyCode: "USD",
		});
	});

	it("reports start/end offsets into the source text", () => {
		expect.hasAssertions();
		const [match] = findPrices("buy $5 now", usd);
		expect("buy $5 now".slice(match!.start, match!.end)).toBe("$5");
	});
});

describe("findPrices — decimal-count variation (§6.4)", () => {
	it("treats yen with no minor unit", () => {
		expect.hasAssertions();
		const [match] = findPrices("¥1.200", { globalDefault: "JPY" });
		expect(match).toMatchObject({ amount: 1200, currencyCode: "JPY" });
	});

	it("treats a three-decimal dinar correctly", () => {
		expect.hasAssertions();
		const [match] = findPrices("BHD 1.234", { globalDefault: "BHD" });
		expect(match?.amount).toBeCloseTo(1.234, 5);
	});
});

describe("findPrices — ranges, sale pairs, per-unit, qualifiers (§6.12)", () => {
	it("returns two matches for a range", () => {
		expect.hasAssertions();
		const matches = findPrices("$10–$20", usd);
		expect(matches.map((m) => m.amount)).toStrictEqual([10, 20]);
	});

	it("returns two matches for a strikethrough sale pair", () => {
		expect.hasAssertions();
		const matches = findPrices("$19.99 $9.99", usd);
		expect(matches.map((m) => m.amount)).toStrictEqual([19.99, 9.99]);
	});

	it("annotates only the amount of a per-unit price", () => {
		expect.hasAssertions();
		const [match] = findPrices("$3.99/lb", usd);
		expect(match).toMatchObject({ amount: 3.99, raw: "$3.99" });
	});

	it("ignores a leading 'from' qualifier and matches the amount", () => {
		expect.hasAssertions();
		const [match] = findPrices("from $5", usd);
		expect(match?.amount).toBe(5);
	});
});

describe("findPrices — ambiguous symbol uses the resolver context (§6.2)", () => {
	it("resolves a bare dollar via the global default", () => {
		expect.hasAssertions();
		expect(findPrices("$50", { globalDefault: "CAD" })[0]?.currencyCode).toBe(
			"CAD",
		);
	});

	it("resolves a bare dollar via the page locale", () => {
		expect.hasAssertions();
		expect(
			findPrices("$50", { globalDefault: "USD", pageLocale: "en-AU" })[0]
				?.currencyCode,
		).toBe("AUD");
	});
});

describe("findPrices — no false positives (§6.12 / §6.16)", () => {
	it.each([
		"the date is 12/31/2024",
		"call 555-1234",
		"version v1.2.3",
		"page 42 of 100",
		"plain 1234 number",
	])("finds nothing in %s", (text) => {
		expect.hasAssertions();
		expect(findPrices(text, usd)).toStrictEqual([]);
	});

	it("does not match a bare single letter glued to a number", () => {
		expect.hasAssertions();
		// 'L' is a currency symbol for several currencies but far too noisy to match bare.
		expect(findPrices("L 50 litres", usd)).toStrictEqual([]);
	});

	it("skips zero and negative amounts", () => {
		expect.hasAssertions();
		expect(findPrices("$0 free", usd)).toStrictEqual([]);
	});
});

describe("findPrices — multiple prices in one string", () => {
	it("returns each price in document order", () => {
		expect.hasAssertions();
		const matches = findPrices("eggs $3, milk €4, sushi ¥500", {
			globalDefault: "USD",
		});
		expect(matches.map((m) => m.amount)).toStrictEqual([3, 4, 500]);
	});
});
