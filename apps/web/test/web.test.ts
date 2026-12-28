import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { WAGE_PROMPT } from '@cashmere/shared'

const DIST_DIR = resolve(import.meta.dir, '../dist')

describe('Cashmere static GitHub Pages website', () => {
  test('emits index.html, privacy/index.html, app.js, favicon.svg, robots.txt, and .nojekyll', () => {
    for (const file of [
      'index.html',
      'privacy/index.html',
      'app.js',
      'favicon.svg',
      'robots.txt',
      '.nojekyll',
    ]) {
      expect(existsSync(resolve(DIST_DIR, file))).toBe(true)
    }
  })

  test('home page meets SEO, accessibility, privacy, subpath, and size budgets', () => {
    const html = readFileSync(resolve(DIST_DIR, 'index.html'), 'utf8')
    const jsSize = statSync(resolve(DIST_DIR, 'app.js')).size
    const htmlSize = Buffer.byteLength(html, 'utf8')

    expect(htmlSize).toBeLessThan(20_000)
    expect(jsSize).toBeLessThan(12_000)

    // SEO, CSP & semantic landmarks
    expect(html).toContain('lang="en"')
    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(html).toMatch(/<title>Cashmere — See the Time Cost of Online Prices<\/title>/)
    expect(html).toContain('name="description"')
    expect(html).toContain('name="viewport"')
    expect(html).toContain('property="og:title"')
    expect(html).toContain('application/ld+json')
    expect(html).toContain('<main')
    expect(html).toContain('<header')
    expect(html).toContain('<footer')

    // Relative paths for GitHub Pages subpath compatibility
    expect(html).toContain('src="./app.js"')
    expect(html).toContain('href="./favicon.svg"')
    expect(html).toContain('href="./privacy/"')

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

  test('privacy policy page is standalone, zero-JS, and covers extension permissions', () => {
    const html = readFileSync(resolve(DIST_DIR, 'privacy/index.html'), 'utf8')

    expect(Buffer.byteLength(html, 'utf8')).toBeLessThan(15_000)
    expect(html).toContain('<title>Privacy Policy — Cashmere</title>')
    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(html).toContain('href="../favicon.svg"')
    expect(html).toContain('href="../"')
    expect(html).not.toContain('<script')

    expect(html).toContain('storage.sync')
    expect(html).toContain('activeTab')
    expect(html).toContain('zero network requests')
    expect(html).toContain('GitHub Pages')
  })
})
