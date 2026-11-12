import { CURRENCY_OPTIONS } from "../currencies";

/**
 * Static currency metadata for the detection engine (§4.1).
 *
 * Derived from the popup's `CURRENCY_OPTIONS` (single source of truth for symbols)
 * and augmented with the two facts the parser/formatter need: how many decimal
 * places a currency carries, and which conventional position its symbol takes.
 *
 * Note: ISO 4217 numeric codes (`isoNumberCode` in the spec type) are intentionally
 * omitted from v1 — no engine logic consumes them, so populating ~160 of them would
 * be dead data. The field can be added later for multi-currency display later without
 * touching consumers.
 */
export interface Currency {
	code: string;
	symbols: string[];
	decimals: number;
	defaultSymbolPosition: "prefix" | "suffix";
}

export const DEFAULT_DECIMALS = 2;

/** Currencies with no minor unit — a trailing group of digits is NOT cents (§6.4). */
const ZERO_DECIMAL_CODES = new Set([
	"JPY",
	"KRW",
	"VND",
	"CLP",
	"ISK",
	"HUF",
	"XAF",
	"XOF",
	"XPF",
	"PYG",
	"RWF",
	"UGX",
	"GNF",
	"BIF",
	"DJF",
	"MGA",
]);

/** Gulf dinars and a few others use three decimal places (§6.4). */
const THREE_DECIMAL_CODES = new Set([
	"BHD",
	"KWD",
	"OMR",
	"TND",
	"IQD",
	"JOD",
	"LYD",
]);

/** Currencies whose symbol conventionally trails the amount (informational — §6.3). */
const SUFFIX_POSITION_CODES = new Set([
	"SEK",
	"NOK",
	"DKK",
	"ISK",
	"PLN",
	"CZK",
	"HUF",
]);

/**
 * Bare symbols that are ambiguous across many currencies (§6.2). The popup data
 * assigns each currency a *disambiguated* symbol (e.g. `CA$`, `A$`), so the bare
 * forms below would otherwise resolve to a single code. Listing the candidate
 * families here is what lets `currency-resolver` apply its context chain. Order is
 * a weak prior: the most globally common code first.
 */
const SYMBOL_FAMILIES: Record<string, string[]> = {
	$: [
		"USD",
		"CAD",
		"AUD",
		"NZD",
		"SGD",
		"HKD",
		"MXN",
		"ARS",
		"CLP",
		"COP",
		"BRL",
	],
	US$: ["USD"],
	"¥": ["JPY", "CNY"],
	"£": ["GBP", "GIP"],
	kr: ["SEK", "NOK", "DKK", "ISK"],
	Rs: ["INR", "PKR", "LKR", "NPR", "SCR"],
};

function decimalsFor(code: string): number {
	if (ZERO_DECIMAL_CODES.has(code)) {
		return 0;
	}

	if (THREE_DECIMAL_CODES.has(code)) {
		return 3;
	}

	return DEFAULT_DECIMALS;
}

const BY_CODE = new Map<string, Currency>(
	CURRENCY_OPTIONS.map((option) => [
		option.code,
		{
			code: option.code,
			symbols: option.symbols,
			decimals: decimalsFor(option.code),
			defaultSymbolPosition: SUFFIX_POSITION_CODES.has(option.code)
				? "suffix"
				: "prefix",
		} satisfies Currency,
	])
);

/** symbol → candidate codes, seeded from per-currency symbols and merged with the families above. */
const BY_SYMBOL: Map<string, string[]> = (() => {
	const index = new Map<string, string[]>();

	const push = (symbol: string, code: string) => {
		const list = index.get(symbol) ?? [];

		if (!list.includes(code)) {
			list.push(code);
		}

		index.set(symbol, list);
	};

	// Families first so their ordering is the prior.
	for (const [symbol, codes] of Object.entries(SYMBOL_FAMILIES)) {
		for (const code of codes) {
			push(symbol, code);
		}
	}

	for (const option of CURRENCY_OPTIONS) {
		// Index the ISO code as a marker for itself so "USD 12" / "12 EUR" resolve even
		// when the popup symbol data does not list the code among its symbols.
		push(option.code, option.code);

		for (const symbol of option.symbols) {
			push(symbol, option.code);
		}
	}

	return index;
})();

const SYMBOLS_LONGEST_FIRST: string[] = [
	...new Set([...BY_SYMBOL.keys(), ...Object.keys(SYMBOL_FAMILIES)]),
].toSorted((a, b) => b.length - a.length);

export function getCurrency(code: string): Currency | undefined {
	return BY_CODE.get(code.toUpperCase());
}

export function currencyDecimals(code: string): number {
	return getCurrency(code)?.decimals ?? DEFAULT_DECIMALS;
}

export function symbolToCurrencyCodes(symbol: string): string[] {
	return BY_SYMBOL.get(symbol) ?? [];
}

/** Every known symbol/code marker, longest-first, for greedy left-to-right matching (§6.3). */
export function allSymbolsLongestFirst(): string[] {
	return SYMBOLS_LONGEST_FIRST;
}
