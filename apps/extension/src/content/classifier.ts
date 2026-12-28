import {
  inferDollarCurrencyFromHostname,
  isSupportedCurrency,
  normalizeHostname,
  resolvePageCurrencyHints,
  type CurrencyCode,
  type PriceParseOptions,
} from '@cashmere/shared'

/**
 * Obvious non-shopping domains where Cashmere stays completely asleep
 * in O(1) without touching the DOM (unless overridden by a Site Override).
 */
const NON_SHOPPING_DOMAINS: ReadonlySet<string> = new Set([
  // Banking, payments & personal finance
  'chase.com',
  'bankofamerica.com',
  'wellsfargo.com',
  'citi.com',
  'citibank.com',
  'capitalone.com',
  'americanexpress.com',
  'usbank.com',
  'pnc.com',
  'tdbank.com',
  'ally.com',
  'discover.com',
  'sofi.com',
  'hsbc.com',
  'barclays.co.uk',
  'monzo.com',
  'revolut.com',
  'wise.com',
  'mercury.com',
  'brex.com',
  'ramp.com',
  'paypal.com',
  'venmo.com',
  'cash.app',
  'zellepay.com',
  'mint.intuit.com',
  'turbotax.intuit.com',
  'quickbooks.intuit.com',
  'creditkarma.com',
  'nerdwallet.com',
  'bankrate.com',
  'dashboard.stripe.com',
  // Brokerages, stocks & crypto
  'schwab.com',
  'fidelity.com',
  'vanguard.com',
  'etrade.com',
  'robinhood.com',
  'interactivebrokers.com',
  'webull.com',
  'coinbase.com',
  'binance.com',
  'kraken.com',
  'finance.yahoo.com',
  'bloomberg.com',
  'marketwatch.com',
  'tradingview.com',
  'seekingalpha.com',
  'morningstar.com',
  'coingecko.com',
  'coinmarketcap.com',
  // Email, docs, spreadsheets, AI chat & work apps
  'mail.google.com',
  'docs.google.com',
  'sheets.google.com',
  'slides.google.com',
  'drive.google.com',
  'calendar.google.com',
  'meet.google.com',
  'gemini.google.com',
  'analytics.google.com',
  'console.cloud.google.com',
  'console.aws.amazon.com',
  'portal.azure.com',
  'dash.cloudflare.com',
  'app.datadoghq.com',
  'sentry.io',
  'chatgpt.com',
  'chat.openai.com',
  'claude.ai',
  'perplexity.ai',
  'outlook.live.com',
  'outlook.office.com',
  'outlook.office365.com',
  'mail.yahoo.com',
  'mail.proton.me',
  'notion.so',
  'airtable.com',
  'coda.io',
  'figma.com',
  'linear.app',
  'slack.com',
  'discord.com',
  'teams.microsoft.com',
  'zoom.us',
  'web.whatsapp.com',
  'web.telegram.org',
  'messenger.com',
  // Code hosts & developer docs
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'stackoverflow.com',
  'npmjs.com',
  'crates.io',
  'pypi.org',
  'developer.mozilla.org',
  'docs.rs',
  'pkg.go.dev',
  // News, reference, streaming & social prose
  'wikipedia.org',
  'nytimes.com',
  'wsj.com',
  'ft.com',
  'reuters.com',
  'apnews.com',
  'bbc.com',
  'bbc.co.uk',
  'theguardian.com',
  'washingtonpost.com',
  'economist.com',
  'news.ycombinator.com',
  'reddit.com',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'instagram.com',
  'facebook.com',
  'tiktok.com',
  'medium.com',
  'substack.com',
  'youtube.com',
  'twitch.tv',
  'netflix.com',
  'spotify.com',
])

const COMMERCE_PATH_RE =
  /\/(?:products?|dp|gp\/product|item|items|itm|sch|shop|store|cart|basket|checkout|pricing|plans|subscribe|billing|upgrade|buy|p|pd|listing|collections?|catalog|category|merch|bag|deals|sale|offers?|browse|marketplace)\b/i

const COMMERCE_CTA_RE =
  /\b(?:add to cart|add to bag|add to basket|buy now|buy it now|buy with|shop now|checkout|proceed to checkout|subscribe now|start free trial|choose plan|select plan|upgrade to|get pro|order now|pre-?order|place order|in den warenkorb|ajouter au panier|añadir al carrito)\b|カートに入れる|今すぐ購入|장바구니/i

const FINANCIAL_TITLE_RE =
  /\b(?:portfolio|account balance|checking account|savings account|routing number|wire transfer|market cap|stock quote|stock price|net worth|pay stub|payroll|income statement|balance sheet|tax return|brokerage|bank statement)\b/i

const FINANCIAL_PATH_RE =
  /\/(?:portfolio|accounts?|statements?|transactions?|transfers?|wires?|stocks?|quotes?|payroll|paystubs?|invoices?|banking|brokerage|holdings|tax-?returns?)\b/i

const JSON_LD_COMMERCE_RE =
  /"@type"\s*:\s*(?:\[[^\]]*)?"(?:Product|Offer|AggregateOffer|ProductGroup|CheckoutPage|ItemList)"/i

const ECOMMERCE_PLATFORM_SELECTOR = [
  'meta[name="shopify-checkout-api-token"]',
  'link[href*="cdn.shopify.com"]',
  'meta[name="generator"][content*="WooCommerce"]',
  'meta[name="generator"][content*="PrestaShop"]',
  'meta[name="generator"][content*="Magento"]',
  '.woocommerce',
  '.a-price',
  '#add-to-cart-button',
  'stripe-pricing-table',
  '[data-shopify]',
  '[data-bc-page-type]',
  '.s-item__price',
  '.x-price-primary',
  '[data-testid="x-price-primary"]',
  '.game_purchase_price',
  '[data-automation-id="product-price"]',
  '[data-test="product-price"]',
  '.priceView-customer-price',
  '[data-paddle-product]',
  '.lemonsqueezy-button',
].join(',')

export interface PageSignals {
  readonly hostname: string
  readonly pathname: string
  readonly title: string
  readonly hasProductSchema: boolean
  readonly hasOpenGraphProduct: boolean
  readonly hasEcommercePlatform: boolean
  readonly hasCommerceCta: boolean
  readonly hasFinancialContext: boolean
}

export function isNonShoppingHost(hostname: string): boolean {
  const host = normalizeHostname(hostname)
  if (!host) return true
  if (NON_SHOPPING_DOMAINS.has(host)) return true

  // Check parent domains (e.g. en.wikipedia.org -> wikipedia.org)
  let dotIdx = host.indexOf('.')
  while (dotIdx !== -1) {
    const parent = host.slice(dotIdx + 1)
    if (NON_SHOPPING_DOMAINS.has(parent)) return true
    dotIdx = host.indexOf('.', dotIdx + 1)
  }
  return false
}

/**
 * Conservative commerce classifier ("Only Things People Buy").
 * Returns true only when strong purchase signals outweigh any financial/non-shopping context.
 */
export function classifyPageSignals(signals: PageSignals): boolean {
  if (isNonShoppingHost(signals.hostname)) return false

  let score = 0
  if (signals.hasProductSchema) score += 4
  if (signals.hasOpenGraphProduct) score += 4
  if (signals.hasEcommercePlatform) score += 3
  if (COMMERCE_PATH_RE.test(signals.pathname)) score += 2
  if (signals.hasCommerceCta) score += 2
  if (
    signals.hasFinancialContext ||
    FINANCIAL_TITLE_RE.test(signals.title) ||
    FINANCIAL_PATH_RE.test(signals.pathname)
  ) {
    score -= 4
  }

  return score >= 3
}

/**
 * Extracts lightweight commerce signals from the live Document in sub-millisecond time.
 */
export function extractDocumentSignals(doc: Document, loc: Location): PageSignals {
  const hostname = loc.hostname
  const pathname = loc.pathname
  const title = doc.title ?? ''

  if (isNonShoppingHost(hostname)) {
    return {
      hostname,
      pathname,
      title,
      hasProductSchema: false,
      hasOpenGraphProduct: false,
      hasEcommercePlatform: false,
      hasCommerceCta: false,
      hasFinancialContext: false,
    }
  }

  let hasProductSchema = false
  const ldScripts = doc.querySelectorAll('script[type="application/ld+json"]')
  for (let i = 0; i < ldScripts.length && i < 8; i++) {
    const txt = ldScripts[i]!.textContent
    if (txt && JSON_LD_COMMERCE_RE.test(txt)) {
      hasProductSchema = true
      break
    }
  }
  if (!hasProductSchema) {
    hasProductSchema = Boolean(
      doc.querySelector(
        '[itemtype*="schema.org/Product"],[itemtype*="schema.org/Offer"],[itemprop="price"]'
      )
    )
  }

  let hasOpenGraphProduct = false
  const ogType = doc.querySelector('meta[property="og:type"]')?.getAttribute('content')
  if (ogType && /product|og:product/i.test(ogType)) {
    hasOpenGraphProduct = true
  } else if (
    doc.querySelector(
      'meta[property="product:price:amount"],meta[property="og:price:amount"]'
    )
  ) {
    hasOpenGraphProduct = true
  }

  const hasEcommercePlatform = Boolean(doc.querySelector(ECOMMERCE_PLATFORM_SELECTOR))

  let hasCommerceCta = false
  if (!hasProductSchema && !hasOpenGraphProduct && !hasEcommercePlatform) {
    const ctas = doc.querySelectorAll(
      'button, a[role="button"], input[type="submit"], a[href*="cart"], a[href*="checkout"], a[href*="pricing"], a[href*="subscribe"]'
    )
    const limit = Math.min(ctas.length, 60)
    for (let i = 0; i < limit; i++) {
      const el = ctas[i]!
      const label =
        (el instanceof HTMLInputElement ? el.value : el.textContent)?.trim() ??
        el.getAttribute('aria-label') ??
        ''
      if (label.length > 0 && label.length <= 48 && COMMERCE_CTA_RE.test(label)) {
        hasCommerceCta = true
        break
      }
    }
  }

  const h1Text = doc.querySelector('h1')?.textContent ?? ''
  const hasFinancialContext =
    FINANCIAL_TITLE_RE.test(h1Text) || FINANCIAL_PATH_RE.test(pathname)

  return {
    hostname,
    pathname,
    title,
    hasProductSchema,
    hasOpenGraphProduct,
    hasEcommercePlatform,
    hasCommerceCta,
    hasFinancialContext,
  }
}

function readDeclaredPageCurrency(doc: Document): CurrencyCode | null {
  const metaCurr =
    doc.querySelector('meta[property="product:price:currency"]')?.getAttribute('content') ??
    doc.querySelector('meta[property="og:price:currency"]')?.getAttribute('content') ??
    doc.querySelector('[itemprop="priceCurrency"]')?.getAttribute('content') ??
    doc.querySelector('[itemprop="priceCurrency"]')?.textContent

  if (metaCurr) {
    const upper = metaCurr.trim().toUpperCase()
    if (isSupportedCurrency(upper)) return upper
  }

  const ldScripts = doc.querySelectorAll('script[type="application/ld+json"]')
  for (let i = 0; i < ldScripts.length && i < 6; i++) {
    const txt = ldScripts[i]!.textContent
    if (!txt) continue
    const match = /"priceCurrency"\s*:\s*"([A-Z]{3})"/.exec(txt)
    if (match?.[1] && isSupportedCurrency(match[1])) {
      return match[1]
    }
  }

  return null
}

export function detectPageCurrencyHint(doc: Document, hostname: string): CurrencyCode {
  return readDeclaredPageCurrency(doc) ?? inferDollarCurrencyFromHostname(hostname)
}

/**
 * Resolves symbol-family-safe PriceParseOptions from page metadata + hostname.
 * Prevents non-dollar page currencies (e.g. eBay serving JPY in Japan) from
 * ever poisoning bare "$" symbols.
 */
export function detectPageCurrencyOptions(doc: Document, hostname: string): PriceParseOptions {
  return resolvePageCurrencyHints(readDeclaredPageCurrency(doc), hostname)
}
