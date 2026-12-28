import {
  CURRENCY_TABLE,
  DEFAULT_SETTINGS,
  SUPPORTED_CURRENCIES,
  WAGE_PROMPT,
  calculateTimeCost,
  formatCostAnnotation,
  type BillingPeriod,
  type CashmereSettings,
  type CurrencyCode,
} from '@cashmere/shared'
import { REPO_URL, escapeHtml, renderPage } from '../layout.ts'

interface DemoItem {
  readonly id: string
  readonly tag: string
  readonly title: string
  readonly note: string
  readonly wasAmount?: number
  readonly amount: number
  readonly maxAmount?: number
  readonly billingPeriod?: BillingPeriod
}

const DEMO_ITEMS: readonly DemoItem[] = [
  {
    id: 'sweater',
    tag: 'Sale price',
    title: 'Merino Crewneck Sweater',
    note: 'Annotates the payable price and skips the crossed-out original.',
    wasAmount: 125,
    amount: 89,
  },
  {
    id: 'subscription',
    tag: 'Subscription',
    title: 'Cloud Notes Pro',
    note: 'Preserves monthly or yearly billing cadence.',
    amount: 15,
    billingPeriod: 'month',
  },
  {
    id: 'range',
    tag: 'Price range',
    title: 'Ceramic Pour-Over Set',
    note: 'Renders one clean Time Cost range at the end.',
    amount: 20,
    maxAmount: 50,
  },
  {
    id: 'laptop',
    tag: 'Large purchase',
    title: 'Refurbished Ultrabook',
    note: 'Toggle workdays above to view major purchases in 8h workdays.',
    amount: 1200,
  },
]

const DEFAULT_DEMO_SETTINGS: CashmereSettings = {
  ...DEFAULT_SETTINGS,
  effectiveWage: 25,
  homeCurrency: 'USD',
  enabled: true,
}

const POPULAR_CODES: readonly CurrencyCode[] = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'JPY',
  'CHF',
  'INR',
  'KRW',
  'BRL',
  'MXN',
  'SEK',
]

const ORDERED_CURRENCIES = [
  ...POPULAR_CODES.map((code) => CURRENCY_TABLE[code]),
  ...SUPPORTED_CURRENCIES.filter((c) => !POPULAR_CODES.includes(c.code)).sort((a, b) =>
    a.code.localeCompare(b.code)
  ),
]

function formatDemoPrice(item: DemoItem, symbol: string): string {
  const fmt = (n: number) => `${symbol}${n.toLocaleString('en-US')}`
  const base =
    item.maxAmount !== undefined ? `${fmt(item.amount)} – ${fmt(item.maxAmount)}` : fmt(item.amount)
  if (item.billingPeriod === 'month') return `${base}/mo`
  if (item.billingPeriod === 'year') return `${base}/yr`
  return base
}

export function renderHomePage(): string {
  const sym = CURRENCY_TABLE.USD.symbol
  const heroExample = calculateTimeCost(
    { amount: 29.99, currency: 'USD' },
    { ...DEFAULT_DEMO_SETTINGS, effectiveWage: 19.56 }
  )
  const heroCost = heroExample ? formatCostAnnotation(heroExample, 'inline', 'subtle') : '(1h 32m)'

  const currencyOptions = ORDERED_CURRENCIES.map(
    (c) =>
      `<option value="${c.code}"${c.code === 'USD' ? ' selected' : ''}>${c.code} (${escapeHtml(c.symbol)})</option>`
  ).join('')

  const demoCards = DEMO_ITEMS.map((item) => {
    const tc = calculateTimeCost(
      {
        amount: item.amount,
        maxAmount: item.maxAmount,
        currency: 'USD',
        billingPeriod: item.billingPeriod,
      },
      DEFAULT_DEMO_SETTINGS
    )
    const formattedCost = tc ? formatCostAnnotation(tc, 'inline', 'subtle') : ''
    const wasHtml =
      item.wasAmount !== undefined
        ? `<del class="was-price" data-demo-was="${item.wasAmount}">${escapeHtml(sym)}${item.wasAmount}</del>`
        : ''

    return `<article class="card">
<span class="product-tag">${escapeHtml(item.tag)}</span>
<h3>${escapeHtml(item.title)}</h3>
<p>${escapeHtml(item.note)}</p>
<div class="price-line">${wasHtml}<span class="price-val" data-demo-price="${item.id}" data-amount="${item.amount}" data-max-amount="${item.maxAmount ?? ''}" data-period="${item.billingPeriod ?? ''}">${escapeHtml(formatDemoPrice(item, sym))}</span><span class="cm-demo-cost" data-demo-cost="${item.id}" data-style="subtle">${escapeHtml(formattedCost)}</span></div>
</article>`
  }).join('\n')

  const bodyHtml = `<section class="hero" aria-labelledby="hero-heading">
<span class="eyebrow">Free · Open-Source (MIT) · 100% Offline</span>
<h1 id="hero-heading">See what online prices really cost in your time.</h1>
<p class="hero-sub">Cashmere adds the <strong>Time Cost</strong> beside online <strong>Purchase Prices</strong> — like <span class="inline-example">$29.99 <span class="inline-example-cost">${escapeHtml(heroCost)}</span></span> — calculated from your after-tax <strong>Effective Wage</strong>.</p>
<div class="cta-row">
<a class="btn btn-primary" href="${REPO_URL}/releases" rel="noopener noreferrer">Install for Chrome</a>
<a class="btn" href="${REPO_URL}/releases" rel="noopener noreferrer">Install for Firefox</a>
<a class="btn" href="#wage-prompt">Calculate Effective Wage</a>
</div>
<p class="cta-note">Built for Chrome and Firefox today. Support for <strong>Ladybird</strong> and <strong>Safari</strong> is planned.</p>
</section>

<section class="section" id="demo" aria-labelledby="demo-heading">
<h2 id="demo-heading">Try Cashmere live</h2>
<p class="section-desc">Enter your hourly Effective Wage to see how Purchase Prices convert into Time Costs.</p>
<div class="demo-controls" role="region" aria-label="Live demo controls">
<div class="control-group">
<label for="demo-wage">Effective Wage (hourly)</label>
<input class="input" id="demo-wage" type="number" inputmode="decimal" min="0.5" step="0.5" value="25">
</div>
<div class="control-group">
<label for="demo-currency">Home currency</label>
<select class="select" id="demo-currency">${currencyOptions}</select>
</div>
<div class="control-group">
<label for="demo-style">Visual style</label>
<select class="select" id="demo-style">
<option value="subtle" selected>Subtle text (Default)</option>
<option value="pill">Soft neutral pill</option>
</select>
</div>
<div class="control-group">
<label for="demo-format">Time Cost format</label>
<select class="select" id="demo-format">
<option value="hours_minutes" selected>Hours &amp; minutes</option>
<option value="decimal_hours">Decimal hours</option>
</select>
</div>
<label class="check-row" for="demo-workdays">
<input id="demo-workdays" type="checkbox">
<span>Show workdays (8h)</span>
</label>
</div>
<div class="demo-grid">
${demoCards}
</div>
</section>

<section class="section" id="wage-prompt" aria-labelledby="prompt-heading">
<h2 id="prompt-heading">Find your real Effective Wage in 60 seconds</h2>
<p class="section-desc">Copy the Wage Prompt into any AI chat — it asks 1–2 quick questions at a time to factor in taxes, real hours, and PTO.</p>
<div class="prompt-card">
<div class="prompt-header">
<strong>Canonical Wage Prompt</strong>
<div class="cta-row">
<span class="copy-status" id="copy-status" role="status" aria-live="polite"></span>
<button class="btn btn-primary" type="button" id="copy-wage-prompt">Copy Wage Prompt</button>
</div>
</div>
<pre class="prompt-text" id="wage-prompt-text">${escapeHtml(WAGE_PROMPT)}</pre>
</div>
</section>

<section class="section" id="privacy" aria-labelledby="privacy-heading">
<h2 id="privacy-heading">Private, offline, and zero layout shift</h2>
<p class="section-desc">Cashmere makes zero network requests and collects no data. Read the full <a href="./privacy/">Privacy Policy</a>.</p>
<div class="facts">
<article class="card">
<h3>Free &amp; MIT Open Source</h3>
<p>No subscriptions, no paywalls, and no account required.</p>
</article>
<article class="card">
<h3>100% Offline</h3>
<p>40 bundled offline currencies and zero network calls from your browser.</p>
</article>
<article class="card">
<h3>Zero Tracking</h3>
<p>No analytics, cookies, or telemetry in the extension or on this site.</p>
</article>
<article class="card">
<h3>Zero Layout Shift</h3>
<p>Pre-paint Cost Annotations with automatic out-of-flow fallback keep pages steady.</p>
</article>
</div>
</section>`

  return renderPage({
    title: 'Cashmere — See the Time Cost of Online Prices',
    description:
      'Cashmere is a free, open-source, 100% offline browser extension that translates online Purchase Prices into Time Cost using your Effective Wage — with zero layout shift.',
    rootPrefix: './',
    currentPage: 'home',
    scriptSrc: './app.js',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Cashmere',
      applicationCategory: 'BrowserApplication',
      operatingSystem: 'Chrome, Firefox',
      isAccessibleForFree: true,
      license: 'https://opensource.org/licenses/MIT',
      description:
        'Free, open-source, 100% offline browser extension that displays the Time Cost of online Purchase Prices based on your Effective Wage with zero layout shift.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
    bodyHtml,
  })
}
