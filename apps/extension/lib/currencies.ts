export interface CurrencyOption {
	code: string;
	name: string;
	symbols: string[];
}

export const DEFAULT_CURRENCY_CODE = "USD";

export const POPULAR_CURRENCY_CODES = ["USD", "EUR", "GBP"] as const;

export const CURRENCY_OPTIONS: CurrencyOption[] = [
	{ code: "USD", name: "US Dollar", symbols: ["$"] },
	{ code: "EUR", name: "Euro", symbols: ["€"] },
	{ code: "GBP", name: "British Pound", symbols: ["£"] },
	{ code: "AED", name: "UAE Dirham", symbols: ["د.إ", "AED"] },
	{ code: "AFN", name: "Afghan Afghani", symbols: ["؋", "AFN"] },
	{ code: "ALL", name: "Albanian Lek", symbols: ["L", "ALL"] },
	{ code: "AMD", name: "Armenian Dram", symbols: ["֏", "AMD"] },
	{ code: "ANG", name: "Netherlands Antillean Guilder", symbols: ["ƒ", "ANG"] },
	{ code: "AOA", name: "Angolan Kwanza", symbols: ["Kz", "AOA"] },
	{ code: "ARS", name: "Argentine Peso", symbols: ["ARS$", "AR$", "ARS"] },
	{
		code: "AUD",
		name: "Australian Dollar",
		symbols: ["A$", "AUD$", "AU$", "AUD"],
	},
	{ code: "AWG", name: "Aruban Florin", symbols: ["ƒ", "AWG"] },
	{ code: "AZN", name: "Azerbaijani Manat", symbols: ["₼", "AZN"] },
	{
		code: "BAM",
		name: "Bosnia-Herzegovina Convertible Mark",
		symbols: ["KM", "BAM"],
	},
	{ code: "BBD", name: "Barbadian Dollar", symbols: ["Bds$", "BBD"] },
	{ code: "BDT", name: "Bangladeshi Taka", symbols: ["৳", "BDT"] },
	{ code: "BGN", name: "Bulgarian Lev", symbols: ["лв", "BGN"] },
	{ code: "BHD", name: "Bahraini Dinar", symbols: ["BD", "BHD"] },
	{ code: "BIF", name: "Burundian Franc", symbols: ["FBu", "BIF"] },
	{ code: "BMD", name: "Bermudian Dollar", symbols: ["BM$", "BMD"] },
	{ code: "BND", name: "Brunei Dollar", symbols: ["B$", "BND"] },
	{ code: "BOB", name: "Bolivian Boliviano", symbols: ["Bs.", "BOB"] },
	{ code: "BRL", name: "Brazilian Real", symbols: ["R$", "BRL"] },
	{ code: "BSD", name: "Bahamian Dollar", symbols: ["B$", "BSD"] },
	{ code: "BTN", name: "Bhutanese Ngultrum", symbols: ["Nu.", "BTN"] },
	{ code: "BWP", name: "Botswana Pula", symbols: ["P", "BWP"] },
	{ code: "BYN", name: "Belarusian Ruble", symbols: ["Br", "BYN"] },
	{ code: "BZD", name: "Belize Dollar", symbols: ["BZ$", "BZD"] },
	{
		code: "CAD",
		name: "Canadian Dollar",
		symbols: ["C$", "CAD$", "CA$", "CAD"],
	},
	{ code: "CDF", name: "Congolese Franc", symbols: ["FC", "CDF"] },
	{ code: "CHF", name: "Swiss Franc", symbols: ["CHF"] },
	{ code: "CLP", name: "Chilean Peso", symbols: ["CLP$", "CLP"] },
	{ code: "CNY", name: "Chinese Yuan", symbols: ["¥", "CN¥", "CNY"] },
	{ code: "COP", name: "Colombian Peso", symbols: ["COL$", "COP"] },
	{ code: "CRC", name: "Costa Rican Colon", symbols: ["₡", "CRC"] },
	{ code: "CUP", name: "Cuban Peso", symbols: ["CUP$", "CUP"] },
	{ code: "CVE", name: "Cape Verdean Escudo", symbols: ["Esc", "CVE"] },
	{ code: "CZK", name: "Czech Koruna", symbols: ["Kč", "CZK"] },
	{ code: "DJF", name: "Djiboutian Franc", symbols: ["Fdj", "DJF"] },
	{ code: "DKK", name: "Danish Krone", symbols: ["kr", "DKK"] },
	{ code: "DOP", name: "Dominican Peso", symbols: ["RD$", "DOP"] },
	{ code: "DZD", name: "Algerian Dinar", symbols: ["DA", "DZD"] },
	{ code: "EGP", name: "Egyptian Pound", symbols: ["E£", "EGP"] },
	{ code: "ETB", name: "Ethiopian Birr", symbols: ["Br", "ETB"] },
	{ code: "FJD", name: "Fijian Dollar", symbols: ["FJ$", "FJD"] },
	{ code: "GEL", name: "Georgian Lari", symbols: ["₾", "GEL"] },
	{ code: "GHS", name: "Ghanaian Cedi", symbols: ["₵", "GHS"] },
	{ code: "GIP", name: "Gibraltar Pound", symbols: ["£", "GIP"] },
	{ code: "GMD", name: "Gambian Dalasi", symbols: ["D", "GMD"] },
	{ code: "GNF", name: "Guinean Franc", symbols: ["FG", "GNF"] },
	{ code: "GTQ", name: "Guatemalan Quetzal", symbols: ["Q", "GTQ"] },
	{ code: "GYD", name: "Guyanese Dollar", symbols: ["G$", "GYD"] },
	{ code: "HKD", name: "Hong Kong Dollar", symbols: ["HK$", "HKD"] },
	{ code: "HNL", name: "Honduran Lempira", symbols: ["L", "HNL"] },
	{ code: "HTG", name: "Haitian Gourde", symbols: ["G", "HTG"] },
	{ code: "HUF", name: "Hungarian Forint", symbols: ["Ft", "HUF"] },
	{ code: "IDR", name: "Indonesian Rupiah", symbols: ["Rp", "IDR"] },
	{ code: "ILS", name: "Israeli New Shekel", symbols: ["₪", "ILS"] },
	{ code: "INR", name: "Indian Rupee", symbols: ["₹", "INR"] },
	{ code: "ISK", name: "Icelandic Krona", symbols: ["kr", "ISK"] },
	{ code: "JMD", name: "Jamaican Dollar", symbols: ["J$", "JMD"] },
	{ code: "JOD", name: "Jordanian Dinar", symbols: ["JD", "JOD"] },
	{ code: "JPY", name: "Japanese Yen", symbols: ["¥", "JP¥", "JPY"] },
	{ code: "KES", name: "Kenyan Shilling", symbols: ["KSh", "KES"] },
	{ code: "KHR", name: "Cambodian Riel", symbols: ["៛", "KHR"] },
	{ code: "KRW", name: "South Korean Won", symbols: ["₩", "KRW"] },
	{ code: "KWD", name: "Kuwaiti Dinar", symbols: ["KD", "KWD"] },
	{ code: "KYD", name: "Cayman Islands Dollar", symbols: ["CI$", "KYD"] },
	{ code: "KZT", name: "Kazakhstani Tenge", symbols: ["₸", "KZT"] },
	{ code: "LAK", name: "Lao Kip", symbols: ["₭", "LAK"] },
	{ code: "LBP", name: "Lebanese Pound", symbols: ["ل.ل", "LBP"] },
	{ code: "LKR", name: "Sri Lankan Rupee", symbols: ["Rs", "LKR"] },
	{ code: "MAD", name: "Moroccan Dirham", symbols: ["DH", "MAD"] },
	{ code: "MDL", name: "Moldovan Leu", symbols: ["L", "MDL"] },
	{ code: "MGA", name: "Malagasy Ariary", symbols: ["Ar", "MGA"] },
	{ code: "MKD", name: "Macedonian Denar", symbols: ["ден", "MKD"] },
	{ code: "MMK", name: "Myanmar Kyat", symbols: ["K", "MMK"] },
	{ code: "MNT", name: "Mongolian Togrog", symbols: ["₮", "MNT"] },
	{ code: "MOP", name: "Macanese Pataca", symbols: ["MOP$", "MOP"] },
	{ code: "MUR", name: "Mauritian Rupee", symbols: ["₨", "MUR"] },
	{ code: "MVR", name: "Maldivian Rufiyaa", symbols: ["Rf", "MVR"] },
	{ code: "MWK", name: "Malawian Kwacha", symbols: ["MK", "MWK"] },
	{ code: "MXN", name: "Mexican Peso", symbols: ["MX$", "Mex$", "MXN"] },
	{ code: "MYR", name: "Malaysian Ringgit", symbols: ["RM", "MYR"] },
	{ code: "MZN", name: "Mozambican Metical", symbols: ["MT", "MZN"] },
	{ code: "NAD", name: "Namibian Dollar", symbols: ["N$", "NAD"] },
	{ code: "NGN", name: "Nigerian Naira", symbols: ["₦", "NGN"] },
	{ code: "NIO", name: "Nicaraguan Cordoba", symbols: ["C$", "NIO"] },
	{ code: "NOK", name: "Norwegian Krone", symbols: ["kr", "NOK"] },
	{ code: "NPR", name: "Nepalese Rupee", symbols: ["Rs", "NPR"] },
	{ code: "NZD", name: "New Zealand Dollar", symbols: ["NZ$", "NZD"] },
	{ code: "OMR", name: "Omani Rial", symbols: ["OMR"] },
	{ code: "PAB", name: "Panamanian Balboa", symbols: ["B/.", "PAB"] },
	{ code: "PEN", name: "Peruvian Sol", symbols: ["S/", "PEN"] },
	{ code: "PGK", name: "Papua New Guinean Kina", symbols: ["K", "PGK"] },
	{ code: "PHP", name: "Philippine Peso", symbols: ["₱", "PHP"] },
	{ code: "PKR", name: "Pakistani Rupee", symbols: ["Rs", "PKR"] },
	{ code: "PLN", name: "Polish Zloty", symbols: ["zł", "PLN"] },
	{ code: "PYG", name: "Paraguayan Guarani", symbols: ["₲", "PYG"] },
	{ code: "QAR", name: "Qatari Riyal", symbols: ["QR", "QAR"] },
	{ code: "RON", name: "Romanian Leu", symbols: ["lei", "RON"] },
	{ code: "RSD", name: "Serbian Dinar", symbols: ["дин.", "RSD"] },
	{ code: "RUB", name: "Russian Ruble", symbols: ["₽", "RUB"] },
	{ code: "RWF", name: "Rwandan Franc", symbols: ["FRw", "RWF"] },
	{ code: "SAR", name: "Saudi Riyal", symbols: ["SR", "SAR"] },
	{ code: "SCR", name: "Seychellois Rupee", symbols: ["Rs", "SCR"] },
	{ code: "SEK", name: "Swedish Krona", symbols: ["kr", "SEK"] },
	{ code: "SGD", name: "Singapore Dollar", symbols: ["S$", "SGD"] },
	{ code: "THB", name: "Thai Baht", symbols: ["฿", "THB"] },
	{ code: "TND", name: "Tunisian Dinar", symbols: ["DT", "TND"] },
	{ code: "TRY", name: "Turkish Lira", symbols: ["₺", "TRY"] },
	{ code: "TTD", name: "Trinidad and Tobago Dollar", symbols: ["TT$", "TTD"] },
	{ code: "TWD", name: "New Taiwan Dollar", symbols: ["NT$", "TWD"] },
	{ code: "TZS", name: "Tanzanian Shilling", symbols: ["TSh", "TZS"] },
	{ code: "UAH", name: "Ukrainian Hryvnia", symbols: ["₴", "UAH"] },
	{ code: "UGX", name: "Ugandan Shilling", symbols: ["USh", "UGX"] },
	{ code: "UYU", name: "Uruguayan Peso", symbols: ["$U", "UYU"] },
	{ code: "UZS", name: "Uzbekistani Som", symbols: ["so'm", "UZS"] },
	{ code: "VND", name: "Vietnamese Dong", symbols: ["₫", "VND"] },
	{ code: "XAF", name: "Central African CFA Franc", symbols: ["FCFA", "XAF"] },
	{ code: "XCD", name: "East Caribbean Dollar", symbols: ["EC$", "XCD"] },
	{ code: "XOF", name: "West African CFA Franc", symbols: ["CFA", "XOF"] },
	{ code: "XPF", name: "CFP Franc", symbols: ["₣", "XPF"] },
	{ code: "ZAR", name: "South African Rand", symbols: ["R", "ZAR"] },
	{ code: "ZMW", name: "Zambian Kwacha", symbols: ["ZK", "ZMW"] },
];

export const POPULAR_CURRENCY_OPTIONS = POPULAR_CURRENCY_CODES.map((code) =>
	CURRENCY_OPTIONS.find((currency) => currency.code === code)
).filter((currency): currency is CurrencyOption => currency != null);

export const ALPHABETICAL_CURRENCY_OPTIONS = CURRENCY_OPTIONS.filter(
	(currency) =>
		!POPULAR_CURRENCY_CODES.includes(
			// SAFETY: `POPULAR_CURRENCY_CODES` is a const tuple of valid ISO 4217 codes.
			currency.code as (typeof POPULAR_CURRENCY_CODES)[number]
		)
).toSorted((a, b) => a.name.localeCompare(b.name));

export function getCurrencyOption(code: string): CurrencyOption {
	return (
		CURRENCY_OPTIONS.find((currency) => currency.code === code.toUpperCase()) ??
		CURRENCY_OPTIONS.find(
			(currency) => currency.code === DEFAULT_CURRENCY_CODE
		)!
	);
}
