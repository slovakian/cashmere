import { getCurrency, symbolToCurrencyCodes } from "./currency-registry";

export interface CurrencyMatchInput {
	/** An ISO code found in or adjacent to the match (`US$`, `12 USD`, `R$`). */
	explicitCode?: string;
	/** The matched currency symbol when no explicit code is present. */
	symbol?: string;
}

export interface CurrencyResolveContext {
	/** User overrides: bare symbol → ISO code (e.g. `{ "$": "CAD" }`). */
	userSymbolDefaults?: Record<string, string>;
	/** Page locale: `document.documentElement.lang` / content-language. */
	pageLocale?: string | null;
	/** Hostname public-suffix hint, e.g. `ca`, `au`, `co.uk`. */
	tld?: string | null;
	/** Global default currency from settings. Always present. */
	globalDefault: string;
}

/** Region/territory code → currency. Used for both locale regions and TLDs. */
const REGION_TO_CURRENCY: Record<string, string> = {
	US: "USD",
	CA: "CAD",
	AU: "AUD",
	NZ: "NZD",
	GB: "GBP",
	UK: "GBP",
	DE: "EUR",
	FR: "EUR",
	ES: "EUR",
	IT: "EUR",
	JP: "JPY",
	CN: "CNY",
	SG: "SGD",
	HK: "HKD",
	MX: "MXN",
	BR: "BRL",
	IN: "INR",
	SE: "SEK",
	NO: "NOK",
	DK: "DKK",
};

/** Bare language code → currency, a weaker fallback than an explicit region. */
const LANGUAGE_TO_CURRENCY: Record<string, string> = {
	ja: "JPY",
	zh: "CNY",
	de: "EUR",
	fr: "EUR",
	es: "EUR",
	it: "EUR",
	sv: "SEK",
	nb: "NOK",
	da: "DKK",
};

function currencyFromLocale(locale: string | null | undefined): string | null {
	if (!locale) {
		return null;
	}

	const [language, region] = locale.split(/[-_]/);

	if (region != null && REGION_TO_CURRENCY[region.toUpperCase()] != null) {
		return REGION_TO_CURRENCY[region.toUpperCase()];
	}

	if (
		language != null &&
		LANGUAGE_TO_CURRENCY[language.toLowerCase()] != null
	) {
		return LANGUAGE_TO_CURRENCY[language.toLowerCase()];
	}

	return null;
}

function currencyFromTld(tld: string | null | undefined): string | null {
	if (!tld) {
		return null;
	}

	// Take the final label (`com.au` → `au`) and map as a region.
	const last = tld.split(".").pop();

	if (last == null) {
		return null;
	}

	return REGION_TO_CURRENCY[last.toUpperCase()] ?? null;
}

/**
 * Resolve which ISO code an ambiguous symbol means, via the deterministic chain in
 * §6.2. Pure — every signal arrives through `context`, nothing is read from globals.
 * Returns null when the symbol is unknown or no currency can be determined.
 */
export function resolveCurrency(
	match: CurrencyMatchInput,
	context: CurrencyResolveContext
): string | null {
	// Step 1: an explicit, valid ISO code always wins.
	if (match.explicitCode != null) {
		const explicit = getCurrency(match.explicitCode);

		if (explicit != null) {
			return explicit.code;
		}
	}

	if (match.symbol == null) {
		return null;
	}

	const candidates = symbolToCurrencyCodes(match.symbol);

	if (candidates.length === 0) {
		return null;
	}

	if (candidates.length === 1) {
		return candidates[0];
	}

	const prefersCandidate = (code: string | null | undefined): string | null =>
		code != null && candidates.includes(code) ? code : null;

	// Step 2: user per-symbol default.
	const userDefault = prefersCandidate(
		context.userSymbolDefaults?.[match.symbol]
	);

	if (userDefault != null) {
		return userDefault;
	}

	// Step 3: page locale.
	const localeCurrency = prefersCandidate(
		currencyFromLocale(context.pageLocale)
	);

	if (localeCurrency != null) {
		return localeCurrency;
	}

	// Step 4: TLD heuristic.
	const tldCurrency = prefersCandidate(currencyFromTld(context.tld));

	if (tldCurrency != null) {
		return tldCurrency;
	}

	// Step 5: global default, else the first (most common) candidate.
	return prefersCandidate(context.globalDefault) ?? candidates[0];
}
