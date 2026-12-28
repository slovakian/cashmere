import { describe, expect, test } from 'bun:test'
import { classifyPageSignals, isNonShoppingHost } from '../src/content/classifier.ts'

describe('page classifier ("Only Things People Buy")', () => {
  test('identifies obvious non-shopping domains immediately', () => {
    for (const host of [
      'www.chase.com',
      'fidelity.com',
      'finance.yahoo.com',
      'mail.google.com',
      'docs.google.com',
      'sheets.google.com',
      'github.com',
      'stackoverflow.com',
      'en.wikipedia.org',
      'www.nytimes.com',
      'news.ycombinator.com',
    ]) {
      expect(isNonShoppingHost(host)).toBe(true)
    }
  })

  test('does not hard-block commerce or local test hosts', () => {
    for (const host of ['amazon.com', 'shop.example.com', 'stripe.com', '127.0.0.1', 'localhost']) {
      expect(isNonShoppingHost(host)).toBe(false)
    }
  })

  test('activates on structured product/offer metadata', () => {
    expect(
      classifyPageSignals({
        hostname: 'boutique.example.com',
        pathname: '/items/cashmere-sweater',
        title: 'Merino Sweater — Boutique',
        hasProductSchema: true,
        hasOpenGraphProduct: false,
        hasEcommercePlatform: false,
        hasCommerceCta: false,
        hasFinancialContext: false,
      })
    ).toBe(true)

    expect(
      classifyPageSignals({
        hostname: 'store.example.com',
        pathname: '/sweater',
        title: 'Cashmere Sweater',
        hasProductSchema: false,
        hasOpenGraphProduct: true,
        hasEcommercePlatform: false,
        hasCommerceCta: false,
        hasFinancialContext: false,
      })
    ).toBe(true)
  })

  test('activates on SaaS pricing pages with path + subscribe/plan CTA', () => {
    expect(
      classifyPageSignals({
        hostname: 'acme-saas.io',
        pathname: '/pricing',
        title: 'Pricing — Acme SaaS',
        hasProductSchema: false,
        hasOpenGraphProduct: false,
        hasEcommercePlatform: false,
        hasCommerceCta: true,
        hasFinancialContext: false,
      })
    ).toBe(true)
  })

  test('stays conservatively asleep on blog/news/ambiguous pages without commerce signals', () => {
    expect(
      classifyPageSignals({
        hostname: 'personalblog.dev',
        pathname: '/posts/how-i-spent-1000',
        title: 'How I spent $1,000 learning woodworking',
        hasProductSchema: false,
        hasOpenGraphProduct: false,
        hasEcommercePlatform: false,
        hasCommerceCta: false,
        hasFinancialContext: false,
      })
    ).toBe(false)
  })

  test('stays asleep on financial/brokerage pages even if a Buy button exists', () => {
    expect(
      classifyPageSignals({
        hostname: 'brokerage-app.example.com',
        pathname: '/portfolio/AAPL',
        title: 'AAPL Stock Quote & Portfolio Balance',
        hasProductSchema: false,
        hasOpenGraphProduct: false,
        hasEcommercePlatform: false,
        hasCommerceCta: true,
        hasFinancialContext: true,
      })
    ).toBe(false)
  })

  test('stays asleep on blocked non-shopping hosts regardless of incidental metadata', () => {
    expect(
      classifyPageSignals({
        hostname: 'github.com',
        pathname: '/owner/repo',
        title: 'repo',
        hasProductSchema: true,
        hasOpenGraphProduct: true,
        hasEcommercePlatform: false,
        hasCommerceCta: true,
        hasFinancialContext: false,
      })
    ).toBe(false)
  })

  test('stays asleep on AI assistants, cloud consoles, and unknown financial paths without blocking amazon.com', () => {
    for (const host of [
      'chatgpt.com',
      'claude.ai',
      'gemini.google.com',
      'console.aws.amazon.com',
      'portal.azure.com',
    ]) {
      expect(isNonShoppingHost(host)).toBe(true)
    }
    expect(isNonShoppingHost('www.amazon.com')).toBe(false)

    // Unknown financial app detected via financial path even with a CTA
    expect(
      classifyPageSignals({
        hostname: 'mybank-portal.example.com',
        pathname: '/accounts/checking/transactions',
        title: 'Checking Overview',
        hasProductSchema: false,
        hasOpenGraphProduct: false,
        hasEcommercePlatform: false,
        hasCommerceCta: true,
        hasFinancialContext: false,
      })
    ).toBe(false)
  })
})
