import { describe, expect, it } from "vite-plus/test";

import { resolveCurrency } from "./currency-resolver";

const base = { globalDefault: "USD" };

describe("resolveCurrency — step 1: explicit ISO code wins (§6.2)", () => {
	it("trusts an explicit code even when a symbol is present", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ explicitCode: "CAD", symbol: "$" }, base)).toBe(
			"CAD",
		);
	});

	it("normalises the explicit code to upper case", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ explicitCode: "eur" }, base)).toBe("EUR");
	});

	it("ignores an unknown explicit code and falls through the chain", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ explicitCode: "ZZZ", symbol: "$" }, base)).toBe(
			"USD",
		);
	});
});

describe("resolveCurrency — unambiguous symbols", () => {
	it("returns the only candidate for a unique symbol", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ symbol: "€" }, { globalDefault: "USD" })).toBe(
			"EUR",
		);
	});

	it("returns null for an unknown symbol", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ symbol: "###" }, base)).toBeNull();
	});

	it("returns null when neither code nor symbol is given", () => {
		expect.hasAssertions();
		expect(resolveCurrency({}, base)).toBeNull();
	});
});

describe("resolveCurrency — ambiguous symbol resolution chain (§6.2)", () => {
	it("step 2: user per-symbol default", () => {
		expect.hasAssertions();
		expect(
			resolveCurrency(
				{ symbol: "$" },
				{ ...base, userSymbolDefaults: { $: "CAD" } },
			),
		).toBe("CAD");
	});

	it("step 3: page locale region", () => {
		expect.hasAssertions();
		expect(
			resolveCurrency({ symbol: "$" }, { ...base, pageLocale: "en-CA" }),
		).toBe("CAD");
	});

	it("step 4: TLD heuristic", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ symbol: "$" }, { ...base, tld: "au" })).toBe(
			"AUD",
		);
	});

	it("step 5: global default when it is a candidate", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ symbol: "$" }, { globalDefault: "SGD" })).toBe(
			"SGD",
		);
	});

	it("last resort: first candidate when the global default is not a candidate", () => {
		expect.hasAssertions();
		expect(resolveCurrency({ symbol: "$" }, { globalDefault: "EUR" })).toBe(
			"USD",
		);
	});
});

describe("resolveCurrency — chain precedence", () => {
	it("user default beats page locale", () => {
		expect.hasAssertions();
		expect(
			resolveCurrency(
				{ symbol: "$" },
				{ ...base, userSymbolDefaults: { $: "CAD" }, pageLocale: "en-AU" },
			),
		).toBe("CAD");
	});

	it("page locale beats TLD", () => {
		expect.hasAssertions();
		// ¥ is JPY or CNY; ja locale picks JPY even though the .cn TLD points to CNY.
		expect(
			resolveCurrency(
				{ symbol: "¥" },
				{ ...base, pageLocale: "ja", tld: "cn" },
			),
		).toBe("JPY");
	});

	it("only applies a hint when it names one of the symbol's candidates", () => {
		expect.hasAssertions();
		// de-DE region is EUR, which is not a $ candidate, so the chain continues to the default.
		expect(
			resolveCurrency(
				{ symbol: "$" },
				{ globalDefault: "USD", pageLocale: "de-DE" },
			),
		).toBe("USD");
	});
});
