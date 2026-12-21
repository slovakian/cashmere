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
import { Schema } from 'effect'
import { Head } from 'effect/ui'
import { Html, HtmlHead } from 'effect/ui/html'

export interface DemoItem {
  readonly id: string
  readonly tag: string
  readonly title: string
  readonly note: string
  readonly wasAmount?: number
  readonly amount: number
  readonly maxAmount?: number
  readonly billingPeriod?: BillingPeriod
}

export const DEMO_ITEMS: readonly DemoItem[] = [
  {
    id: 'sweater',
    tag: 'Crossed-out price skipped',
    title: 'Merino Crewneck Sweater',
    note: 'Annotates the payable sale price and skips the crossed-out original price.',
    wasAmount: 125,
    amount: 89,
  },
  {
    id: 'subscription',
    tag: 'Recurring subscription',
    title: 'Cloud Notes Pro',
    note: 'Preserves billing cadence automatically on pricing pages.',
    amount: 15,
    billingPeriod: 'month',
  },
  {
    id: 'range',
    tag: 'Price range',
    title: 'Ceramic Pour-Over Set',
    note: 'Renders one clean Time Cost range at the end instead of splitting mid-range.',
    amount: 20,
    maxAmount: 50,
  },
  {
    id: 'laptop',
    tag: 'Large purchase',
    title: 'Refurbished Ultrabook',
    note: 'Toggle workdays above to see major purchases in workdays instead of hours.',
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

const JSON_LD = JSON.stringify({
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
})

export const CashmerePage = Html.component({
  name: 'CashmerePage',
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    HtmlHead.lang('en'),
    Head.title('Cashmere — See the Time Cost of Online Prices'),
    HtmlHead.meta({
      name: 'description',
      content:
        'Cashmere is a free, open-source, 100% offline browser extension that translates online Purchase Prices into Time Cost using your Effective Wage — with zero layout shift.',
    }),
    HtmlHead.meta({ name: 'viewport', content: 'width=device-width, initial-scale=1' }),
    HtmlHead.meta({ name: 'theme-color', content: '#faf7f2' }),
    HtmlHead.meta({ property: 'og:type', content: 'website' }),
    HtmlHead.meta({
      property: 'og:title',
      content: 'Cashmere — See the Time Cost of Online Prices',
    }),
    HtmlHead.meta({
      property: 'og:description',
      content:
        'Translate online Purchase Prices into Time Cost using your after-tax Effective Wage. Free, MIT open-source, 100% offline, zero layout shift.',
    }),
    HtmlHead.meta({ name: 'twitter:card', content: 'summary' }),
    HtmlHead.meta({
      name: 'twitter:title',
      content: 'Cashmere — See the Time Cost of Online Prices',
    }),
    HtmlHead.meta({
      name: 'twitter:description',
      content:
        'See online prices in work time. Free, open-source, 100% offline browser extension.',
    }),
    HtmlHead.link({ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }),
    HtmlHead.jsonLd(JSON.parse(JSON_LD)),
  ],
  view: (h) => {
    const sym = CURRENCY_TABLE.USD.symbol
    const heroExample = calculateTimeCost(
      { amount: 29.99, currency: 'USD' },
      { ...DEFAULT_DEMO_SETTINGS, effectiveWage: 19.56 }
    )

    return h.div.class('wrap').children(
      // Header
      h.header.class('topbar').children(
        h.a.class('brand').attr('href', '#top').children(
          h.span.class('brand-mark').attr('aria-hidden', 'true').children('C'),
          h.span.children('Cashmere')
        ),
        h.nav.class('nav-links').attr('aria-label', 'Page sections').children(
          h.a.attr('href', '#demo').children('Live Demo'),
          h.a.attr('href', '#wage-prompt').children('Wage Prompt'),
          h.a.attr('href', '#privacy').children('Privacy'),
          h.a
            .attr('href', 'https://github.com/slovakian/cashmere')
            .attr('rel', 'noopener noreferrer')
            .children('GitHub')
        )
      ),

      // Main landmark
      h.main.attr('id', 'top').children(
        // 1. Hero + Install CTAs
        h.section.class('hero').attr('aria-labelledby', 'hero-heading').children(
          h.span.class('eyebrow').children('Free · Open-Source (MIT) · 100% Offline'),
          h.h1.attr('id', 'hero-heading').children('See what online prices really cost in your time.'),
          h.p.class('hero-sub').children(
            'Cashmere quietly adds the ',
            h.strong.children('Time Cost'),
            ' beside online ',
            h.strong.children('Purchase Prices'),
            ' — like ',
            h.span.class('inline-example').children(
              '$29.99 ',
              h.span.class('inline-example-cost').children(
                heroExample ? formatCostAnnotation(heroExample, 'inline', 'subtle') : '(1h 32m)'
              )
            ),
            ' — calculated from your true after-tax ',
            h.strong.children('Effective Wage'),
            '.'
          ),
          h.div.class('cta-row').children(
            h.a
              .class('btn btn-primary')
              .attr('href', 'https://github.com/slovakian/cashmere/releases')
              .attr('rel', 'noopener noreferrer')
              .children('Install for Chrome'),
            h.a
              .class('btn')
              .attr('href', 'https://github.com/slovakian/cashmere/releases')
              .attr('rel', 'noopener noreferrer')
              .children('Install for Firefox'),
            h.a.class('btn').attr('href', '#wage-prompt').children('Calculate Effective Wage')
          ),
          h.p.class('cta-note').children(
            'Built for Chrome and Firefox today. Support for ',
            h.strong.children('Ladybird'),
            ' and ',
            h.strong.children('Safari'),
            ' is planned.'
          )
        ),

        // 2. Interactive Live Mini-Demo
        h.section.class('section').attr('id', 'demo').attr('aria-labelledby', 'demo-heading').children(
          h.div.class('section-head').children(
            h.div.children(
              h.h2.attr('id', 'demo-heading').children('Try Cashmere live'),
              h.p.class('section-desc').children(
                'Enter an Effective Wage below to feel how Purchase Prices translate into Time Costs across sales, subscriptions, and ranges.'
              )
            )
          ),

          h.div.class('demo-controls').attr('role', 'region').attr('aria-label', 'Live demo controls').children(
            h.div.class('control-group').children(
              h.label.attr('for', 'demo-wage').children('Effective Wage (hourly)'),
              h.input
                .class('input')
                .attr('id', 'demo-wage')
                .attr('type', 'number')
                .attr('inputmode', 'decimal')
                .attr('min', '0.5')
                .attr('step', '0.5')
                .attr('value', '25')
            ),
            h.div.class('control-group').children(
              h.label.attr('for', 'demo-currency').children('Home currency'),
              h.select
                .class('select')
                .attr('id', 'demo-currency')
                .children(
                  ...ORDERED_CURRENCIES.map((c) => {
                    const opt = h.option
                      .attr('value', c.code)
                      .children(`${c.code} (${c.symbol})`)
                    return c.code === 'USD' ? opt.attr('selected', 'selected') : opt
                  })
                )
            ),
            h.div.class('control-group').children(
              h.label.attr('for', 'demo-style').children('Visual style'),
              h.select.class('select').attr('id', 'demo-style').children(
                h.option.attr('value', 'subtle').attr('selected', 'selected').children('Subtle text (Default)'),
                h.option.attr('value', 'pill').children('Soft neutral pill')
              )
            ),
            h.div.class('control-group').children(
              h.label.attr('for', 'demo-format').children('Time Cost format'),
              h.select.class('select').attr('id', 'demo-format').children(
                h.option.attr('value', 'hours_minutes').attr('selected', 'selected').children('Hours & minutes'),
                h.option.attr('value', 'decimal_hours').children('Decimal hours')
              )
            ),
            h.label.class('check-row').attr('for', 'demo-workdays').children(
              h.input.attr('id', 'demo-workdays').attr('type', 'checkbox'),
              h.span.children('Show workdays (8h)')
            )
          ),

          h.div.class('demo-grid').children(
            ...DEMO_ITEMS.map((item) => {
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

              return h.article.class('product-card').children(
                h.span.class('product-tag').children(item.tag),
                h.h3.class('product-title').children(item.title),
                h.p.class('product-note').children(item.note),
                h.div.class('price-line').children(
                  ...(item.wasAmount !== undefined
                    ? [
                        h.del
                          .class('was-price')
                          .attr('data-demo-was', String(item.wasAmount))
                          .children(`${sym}${item.wasAmount}`),
                      ]
                    : []),
                  h.span
                    .class('price-val')
                    .attr('data-demo-price', item.id)
                    .attr('data-amount', String(item.amount))
                    .attr('data-max-amount', item.maxAmount !== undefined ? String(item.maxAmount) : '')
                    .attr('data-period', item.billingPeriod ?? '')
                    .children(formatDemoPrice(item, sym)),
                  h.span
                    .class('cm-demo-cost')
                    .attr('data-demo-cost', item.id)
                    .attr('data-style', 'subtle')
                    .children(formattedCost)
                )
              )
            })
          )
        ),

        // 3. Copyable Wage Prompt Card
        h.section
          .class('section')
          .attr('id', 'wage-prompt')
          .attr('aria-labelledby', 'prompt-heading')
          .children(
            h.div.class('section-head').children(
              h.div.children(
                h.h2.attr('id', 'prompt-heading').children('Find your real Effective Wage in 60 seconds'),
                h.p.class('section-desc').children(
                  'Your headline salary is never what hits your pocket per hour worked. Copy our Wage Prompt into any AI chat — it asks 1–2 easy questions at a time to factor in taxes, real hours, PTO, and optional work costs.'
                )
              )
            ),

            h.div.class('prompt-card').children(
              h.div.class('prompt-header').children(
                h.strong.children('Canonical Wage Prompt'),
                h.div.class('cta-row').children(
                  h.span
                    .class('copy-status')
                    .attr('id', 'copy-status')
                    .attr('role', 'status')
                    .attr('aria-live', 'polite')
                    .children(''),
                  h.button
                    .class('btn btn-primary')
                    .attr('type', 'button')
                    .attr('id', 'copy-wage-prompt')
                    .children('Copy Wage Prompt')
                )
              ),
              h.pre.class('prompt-text').attr('id', 'wage-prompt-text').children(WAGE_PROMPT)
            )
          ),

        // 4. Trust & Privacy Strip
        h.section.class('section').attr('id', 'privacy').attr('aria-labelledby', 'trust-heading').children(
          h.div.class('section-head').children(
            h.h2.attr('id', 'trust-heading').children('Private, fast, and built to disappear')
          ),
          h.div.class('trust-grid').children(
            h.article.class('trust-card').children(
              h.h3.children('Free & MIT Open Source'),
              h.p.children(
                'No subscriptions, no freemium paywalls, and no account required. Inspect every line on GitHub.'
              )
            ),
            h.article.class('trust-card').children(
              h.h3.children('100% Offline Extension'),
              h.p.children(
                'Bundled offline exchange rates for 40 currencies. Cashmere makes zero network requests from your browser.'
              )
            ),
            h.article.class('trust-card').children(
              h.h3.children('Zero Tracking'),
              h.p.children(
                'No analytics, no cookies, no telemetry — neither in the extension nor on this page.'
              )
            ),
            h.article.class('trust-card').children(
              h.h3.children('Zero Layout Shift (CLS = 0)'),
              h.p.children(
                'Pre-paint Cost Annotations with automatic out-of-flow fallback keep shopping pages and SPAs rock solid.'
              )
            )
          )
        )
      ),

      // Footer
      h.footer.class('footer').children(
        h.span.children('Cashmere · MIT License · 100% offline & open-source'),
        h.a
          .attr('href', 'https://github.com/slovakian/cashmere')
          .attr('rel', 'noopener noreferrer')
          .children('Source on GitHub')
      )
    )
  },
})
