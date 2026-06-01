import { describe, expect, it } from "vite-plus/test";

import {
	allSymbolsLongestFirst,
	currencyDecimals,
	getCurrency,
	symbolToCurrencyCodes,
} from "./currency-registry";

describe("getCurrency", () => {
	it("returns metadata for a known code", () => {
		expect.hasAssertions();
		const usd = getCurrency("USD");
		expect(usd).toMatchObject({ code: "USD", decimals: 2 });
		expect(usd?.symbols).toContain("$");
	});

	it("is case-insensitive on the code", () => {
		expect.hasAssertions();
		expect(getCurrency("usd")?.code).toBe("USD");
	});

	it("returns undefined for an unknown code", () => {
		expect.hasAssertions();
		expect(getCurrency("ZZZ")).toBeUndefined();
	});
});

describe("currencyDecimals", () => {
	it("uses two decimals for ordinary currencies", () => {
		expect.hasAssertions();
		expect(currencyDecimals("USD")).toBe(2);
		expect(currencyDecimals("EUR")).toBe(2);
	});

	it("uses zero decimals for minor-unit-less currencies", () => {
		expect.hasAssertions();
		expect(currencyDecimals("JPY")).toBe(0);
		expect(currencyDecimals("KRW")).toBe(0);
		expect(currencyDecimals("VND")).toBe(0);
	});

	it("uses three decimals for Gulf dinars", () => {
		expect.hasAssertions();
		expect(currencyDecimals("BHD")).toBe(3);
		expect(currencyDecimals("KWD")).toBe(3);
		expect(currencyDecimals("OMR")).toBe(3);
	});

	it("defaults to two decimals for an unknown code", () => {
		expect.hasAssertions();
		expect(currencyDecimals("ZZZ")).toBe(2);
	});
});

describe("symbolToCurrencyCodes", () => {
	it("returns every candidate code for an ambiguous symbol", () => {
		expect.hasAssertions();
		const dollarCodes = symbolToCurrencyCodes("$");
		expect(dollarCodes).toContain("USD");
		expect(dollarCodes).toContain("CAD");
		expect(dollarCodes).toContain("AUD");
	});

	it("disambiguates the yen/yuan symbol to both codes", () => {
		expect.hasAssertions();
		const yenCodes = symbolToCurrencyCodes("¥");
		expect(yenCodes).toContain("JPY");
		expect(yenCodes).toContain("CNY");
	});

	it("maps a unique symbol to a single code", () => {
		expect.hasAssertions();
		expect(symbolToCurrencyCodes("€")).toStrictEqual(["EUR"]);
	});

	it("returns an empty list for an unknown symbol", () => {
		expect.hasAssertions();
		expect(symbolToCurrencyCodes("###")).toStrictEqual([]);
	});

	it("treats an ISO code as a marker for itself", () => {
		expect.hasAssertions();
		// USD/EUR/GBP do not carry their code in the popup symbol data; the registry
		// still has to recognise "USD 12" / "12 EUR".
		expect(symbolToCurrencyCodes("USD")).toStrictEqual(["USD"]);
		expect(symbolToCurrencyCodes("EUR")).toStrictEqual(["EUR"]);
	});
});

describe("allSymbolsLongestFirst", () => {
	it("orders symbols longest-first so greedy matching prefers specific markers", () => {
		expect.hasAssertions();
		const symbols = allSymbolsLongestFirst();
		const caIndex = symbols.indexOf("CA$");
		const dollarIndex = symbols.indexOf("$");
		expect(caIndex).toBeGreaterThanOrEqual(0);
		expect(dollarIndex).toBeGreaterThanOrEqual(0);
		expect(caIndex).toBeLessThan(dollarIndex);
	});

	it("never lets a shorter symbol precede a longer one", () => {
		expect.hasAssertions();
		const lengths = allSymbolsLongestFirst().map((s) => s.length);
		const sorted = [...lengths].sort((a, b) => b - a);
		expect(lengths).toStrictEqual(sorted);
	});
});
