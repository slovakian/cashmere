# Handoff Prompt: Determine PPP Factors for WageSlav3 (with Feels-Like Validation)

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

- If the target country is _cheaper_ than home (lower price level), the multiplier is **> 1** — your money goes further. `$40 feels like $105.`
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

## Step 1: Propose Raw Values

For each country, derive:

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

## Step 2: Validate Raw Constraints

Before moving on, verify:

1. **US anchor:** `US.pppFactor === 1.0` and `US.marketFxRate === 1.0`.
2. **All positive:** Every `pppFactor` and `marketFxRate` must be `> 0`.
3. **EUR consistency:** All Eurozone countries (DE, FR, IT, ES) must share the **same** `marketFxRate` because they use the same currency.
4. **Source plausibility:** `marketFxRate` should roughly match 2023 average market FX. `pppFactor` should be in the same ballpark as World Bank `PA.NUS.PPP`.

---

## Step 3: Validate via Feels-Like Outcomes (CRITICAL)

This is the most important step. The raw numbers are worthless if they produce nonsensical user-facing copy. Compute `priceLevel = pppFactor / marketFxRate` for every country, then run these cross-country checks and adjust any values that feel off:

### Required sanity pairs

Compute the feels-like multiplier for each pair below. The result must pass the "common sense" test described.

| Home → Target    | Expected intuition                                                                           | Your computed multiplier | Pass? |
| ---------------- | -------------------------------------------------------------------------------------------- | ------------------------ | ----- |
| US → Thailand    | Thailand is much cheaper than the US. Multiplier should be **> 2**.                          |                          |       |
| US → India       | India is very cheap. Multiplier should be **> 2.5**.                                         |                          |       |
| US → Vietnam     | Vietnam is extremely cheap. Multiplier should be **> 3**.                                    |                          |       |
| US → Japan       | Japan is somewhat cheaper than the US (weak yen era). Multiplier should be **> 1, but < 2**. |                          |       |
| US → Germany     | Germany is close to the US in cost. Multiplier should be **~0.8–1.1**.                       |                          |       |
| US → Australia   | Australia is roughly on par with the US. Multiplier should be **~0.9–1.1**.                  |                          |       |
| US → UK          | UK is close to the US. Multiplier should be **~0.8–1.0**.                                    |                          |       |
| Thailand → US    | The reverse: US is pricier. Multiplier should be **< 0.5**.                                  |                          |       |
| India → US       | US is much pricier. Multiplier should be **< 0.4**.                                          |                          |       |
| Germany → France | Both Eurozone, very similar costs. Multiplier should be **~0.9–1.1**.                        |                          |       |
| Germany → Poland | Poland is cheaper than Germany. Multiplier should be **> 1.2**.                              |                          |       |
| Mexico → US      | US is pricier. Multiplier should be **< 0.7**.                                               |                          |       |

### Adjustment rule

If any pair fails its expected range by a **meaningful margin** (e.g., US → Thailand comes out as 1.5× instead of 2.5×), **go back and adjust `pppFactor` or `marketFxRate` for the offending countries** until the feels-like copy becomes realistic. Do not treat the raw World Bank number as sacred if it breaks the user experience.

**Remember:** The app is a contextualization tool, not a forex trading desk. A slightly imprecise number that produces _intuitively correct_ copy is better than a technically precise number that feels wrong to users.

---

## Step 4: Final Output

Return the validated dataset as a single structured object keyed by ISO country code. Include a brief commentary on any adjustments you made during Step 3 and why.

---

## Important Reminders

- **Do not look at existing values in the codebase.** Derive independently from reputable external sources (World Bank, IMF, OECD, or established financial data providers).
- **Consult the OECD and The Economist Big Mac Index** as secondary checks. If World Bank, OECD, and Big Mac all diverge significantly for a country, flag it and explain your resolution.
- If data for a specific country is genuinely unavailable or unreliable, flag it explicitly rather than guessing.
- The values will be bundled into the application at build time and used for live "feels-like" earnings comparisons on the timer page.
