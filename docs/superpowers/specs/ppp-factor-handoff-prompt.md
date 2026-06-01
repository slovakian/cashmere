# Handoff Prompt: Determine PPP Factors for WageSlav3

## Context

WageSlav3 is a web application that helps users contextualize their earnings across different countries using Purchasing Power Parity (PPP) conversions. We need to populate (or refresh) two numeric values per country: a **PPP factor** and a **market foreign-exchange rate**.

Your task is to determine plausible, approximate values for **both numbers for every country in the supported list below**. Do not look at or use any existing values in the codebase — derive these independently.

---

## Mathematical Model

### 1. Pure PPP Conversion (pivot through international dollars)

We express all conversions through an intermediate "international dollar" (a hypothetical currency with constant purchasing power across countries).

Given:

- `amountHome`: a monetary amount in the home country's local currency.
- `home.pppFactor`: local currency units per international dollar for the home country.
- `target.pppFactor`: local currency units per international dollar for the target country.

The conversion is:

```
intlDollars      = amountHome / home.pppFactor
amountTarget     = intlDollars * target.pppFactor
```

**Example intuition:** If $40 earned in the US has a `pppFactor` of 1.0, and Thailand has a `pppFactor` of 13.5, then $40 buys the same goods/services as ~฿540 would in Thailand. This is the _raw purchasing-power_ conversion into the target's local currency.

### 2. The "Feels-Like" Multiplier (Big Mac index effect)

The headline user-facing framing is not the target-currency amount — it is a _feels-like_ expressed back in the home currency: _"$40 here feels like **$107** in Thailand."_

This multiplier arises from the gap between a country's **PPP factor** and its **market exchange rate** (the "Big Mac index" effect). We compute a **price level** for each country:

```
priceLevel(C) = pppFactor(C) / marketFxRate(C)
```

Then the feels-like multiplier from home → target is:

```
multiplier                = priceLevel(home) / priceLevel(target)
equivalentInHomeCurrency  = amountHome * multiplier
```

**Directional sanity checks:**

- If the target country is _cheaper_ than home (lower price level), the multiplier is **> 1** — your money goes further. `$40 feels like $107.`
- If the target country is _pricier_ than home, the multiplier is **< 1** — your money buys less. `$40 feels like $25.`
- Same country: multiplier is exactly **1.0**.

### 3. Semantics of the two numbers

| Field          | Definition                                                                 | Source guidance                                                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pppFactor`    | **Local currency units per international dollar.** US = 1.0 by definition. | World Bank indicator `PA.NUS.PPP` ("PPP conversion factor, GDP (LCU per international $)"). Use the latest available vintage (target ~2023). Round to a sensible precision; values are intentionally approximate.                         |
| `marketFxRate` | **Local currency units per USD at the market exchange rate.** US = 1.0.    | Hand-curated approximate market rate matching the same ~2023/2024 vintage as `pppFactor`. Any reputable market-FX source is fine; precision is not the point. The gap between this and `pppFactor` is what creates the feels-like effect. |

---

## Supported Countries

The following 20 countries are the current supported set. For each, provide `pppFactor` and `marketFxRate`. The currency and locale are fixed; the two numeric fields are what you must determine.

| Code | Name                 | Currency | Locale |
| ---- | -------------------- | -------- | ------ |
| US   | United States        | USD      | en-US  |
| CA   | Canada               | CAD      | en-CA  |
| MX   | Mexico               | MXN      | es-MX  |
| GB   | United Kingdom       | GBP      | en-GB  |
| DE   | Germany              | EUR      | de-DE  |
| FR   | France               | EUR      | fr-FR  |
| IT   | Italy                | EUR      | it-IT  |
| ES   | Spain                | EUR      | es-ES  |
| JP   | Japan                | JPY      | ja-JP  |
| KR   | South Korea          | KRW      | ko-KR  |
| CN   | China                | CNY      | zh-CN  |
| IN   | India                | INR      | en-IN  |
| TH   | Thailand             | THB      | th-TH  |
| VN   | Vietnam              | VND      | vi-VN  |
| BR   | Brazil               | BRL      | pt-BR  |
| AU   | Australia            | AUD      | en-AU  |
| ZA   | South Africa         | ZAR      | en-ZA  |
| AE   | United Arab Emirates | AED      | ar-AE  |
| TR   | Turkey               | TRY      | tr-TR  |
| PL   | Poland               | PLN      | pl-PL  |

---

## Output Format

Return the data as a single structured object (or code block) keyed by ISO country code, with each entry containing:

```ts
{
	code: string; // ISO 3166-1 alpha-2 code
	name: string; // Display name
	currency: string; // ISO 4217 currency code
	locale: string; // BCP 47 locale tag
	pppFactor: number; // > 0, local currency per international $
	marketFxRate: number; // > 0, local currency per USD
	dataYear: number; // e.g. 2023
	source: "world-bank" | "oecd" | "imf" | "manual";
}
```

---

## Validation Checks

Before finalizing, verify these sanity constraints:

1. **US anchor:** `US.pppFactor === 1.0` and `US.marketFxRate === 1.0`.
2. **All positive:** Every `pppFactor` and `marketFxRate` must be `> 0`.
3. **EUR consistency:** All Eurozone countries (DE, FR, IT, ES) should share the **same** `marketFxRate` because they use the same currency.
4. **Directional plausibility:** Pick a few pairs and compute the feels-like multiplier. It should pass common-sense checks (e.g., India/Thailand/Vietnam should feel _cheaper_ than US/UK/Germany; Japan/Switzerland should feel _pricier_ or roughly on par).
5. **Approximate by design:** Do not chase sub-percent precision. Round to 2–3 significant figures. The app is a contextualization tool, not a financial trading system.

---

## Important

- **Do not look at existing values in the codebase.** Derive these independently from reputable external sources (World Bank, IMF, OECD, or established financial data providers).
- If data for a specific country is genuinely unavailable or unreliable, flag it explicitly rather than guessing.
- The values will be bundled into the application at build time and used for live "feels-like" earnings comparisons on the timer page.
