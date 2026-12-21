import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Effect } from 'effect'
import { HtmlServer } from 'effect/ui/html'
import { CashmerePage } from './Page.ts'
import { PAGE_CSS } from './styles.ts'

const DIST_DIR = resolve(import.meta.dir, '../dist')

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#1c1917"/>
  <text x="32" y="44" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,sans-serif" font-size="36" font-weight="700" fill="#faf7f2">C</text>
</svg>
`

const ROBOTS_TXT = `User-agent: *
Allow: /
`

const HEADERS_FILE = `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: interest-cohort=(), camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; style-src 'unsafe-inline' 'self'; script-src 'self'; img-src 'self' data:; base-uri 'self'; form-action 'none'; frame-ancestors 'none'

/app.js
  Cache-Control: public, max-age=31536000, immutable

/favicon.svg
  Cache-Control: public, max-age=604800
`

const buildProgram = Effect.gen(function* () {
  mkdirSync(DIST_DIR, { recursive: true })

  // 1. Render static HTML using effect/ui HtmlServer (SSG)
  const rendered = yield* HtmlServer.renderToHtml(CashmerePage, {}, { static: true })

  const compactCss = PAGE_CSS.replace(/\s+/g, ' ').replace(/\s*([{}:;,])\s*/g, '$1').trim()

  const html = `<!doctype html>
<html ${rendered.htmlAttributes || 'lang="en"'}>
<head>
<meta charset="utf-8">
${rendered.head}
<style>${compactCss}</style>
</head>
<body${rendered.bodyAttributes ? ` ${rendered.bodyAttributes}` : ''}>
${rendered.html}
<script type="module" src="/app.js" defer></script>
</body>
</html>
`

  // 2. Bundle tiny progressive-enhancement script using Bun.build (reuses @cashmere/shared)
  const jsBuild = yield* Effect.promise(() =>
    Bun.build({
      entrypoints: [resolve(import.meta.dir, './client.ts')],
      outdir: DIST_DIR,
      naming: 'app.js',
      target: 'browser',
      format: 'esm',
      minify: true,
    })
  )

  if (!jsBuild.success) {
    const msgs = jsBuild.logs.map((l) => l.message).join('\n')
    return yield* Effect.fail(new Error(`Failed to bundle apps/web client.ts:\n${msgs}`))
  }

  writeFileSync(resolve(DIST_DIR, 'index.html'), html, 'utf8')
  writeFileSync(resolve(DIST_DIR, 'favicon.svg'), FAVICON_SVG, 'utf8')
  writeFileSync(resolve(DIST_DIR, 'robots.txt'), ROBOTS_TXT, 'utf8')
  writeFileSync(resolve(DIST_DIR, '_headers'), HEADERS_FILE, 'utf8')

  const jsSize = jsBuild.outputs[0]?.size ?? 0
  console.log(
    `[cashmere/web] Built SSG site to ${DIST_DIR} (index.html: ${(Buffer.byteLength(html) / 1024).toFixed(2)} KB, app.js: ${(jsSize / 1024).toFixed(2)} KB)`
  )
})

Effect.runPromise(buildProgram).catch((err) => {
  console.error(err)
  process.exit(1)
})
