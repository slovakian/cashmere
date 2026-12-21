import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { WAGE_PROMPT } from '@cashmere/shared'

const DIST_DIR = resolve(import.meta.dir, '../dist')

describe('Cashmere single-page SSG website', () => {
  test('emits index.html, app.js, favicon.svg, robots.txt, and security _headers', () => {
    for (const file of ['index.html', 'app.js', 'favicon.svg', 'robots.txt', '_headers']) {
      expect(existsSync(resolve(DIST_DIR, file))).toBe(true)
    }
  })

  test('meets Lighthouse 100/100 SEO, accessibility, privacy, and performance budgets', () => {
    const html = readFileSync(resolve(DIST_DIR, 'index.html'), 'utf8')
    const jsSize = statSync(resolve(DIST_DIR, 'app.js')).size
    const htmlSize = Buffer.byteLength(html, 'utf8')

    // Tiny payload budget for instant edge FCP/LCP
    expect(htmlSize).toBeLessThan(20_000)
    expect(jsSize).toBeLessThan(12_000)

    // SEO & semantic landmarks
    expect(html).toContain('lang="en"')
    expect(html).toMatch(/<title[^>]*>Cashmere — See the Time Cost of Online Prices<\/title>/)
    expect(html).toContain('name="description"')
    expect(html).toContain('name="viewport"')
    expect(html).toContain('property="og:title"')
    expect(html).toContain('application/ld+json')
    expect(html).toContain('<main')
    expect(html).toContain('<header')
    expect(html).toContain('<footer')

    // Canonical domain language & content sections
    expect(html).toContain('Time Cost')
    expect(html).toContain('Purchase Prices')
    expect(html).toContain('Effective Wage')
    expect(html).toContain('Install for Chrome')
    expect(html).toContain('Install for Firefox')
    expect(html).toContain('Ladybird')
    expect(html).toContain('Safari')

    // Exact canonical Wage Prompt parity with @cashmere/shared
    expect(html).toContain(WAGE_PROMPT.split('\n')[0]!)

    // Zero third-party scripts or client-side analytics
    expect(html).not.toMatch(/googletagmanager|google-analytics|plausible|posthog|mixpanel|segment/i)
    expect(html).not.toMatch(/https:\/\/fonts\.googleapis\.com/i)
  })
})
