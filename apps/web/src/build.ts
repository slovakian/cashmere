import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderHomePage } from './pages/home.ts'
import { renderPrivacyPage } from './pages/privacy.ts'

export const DIST_DIR = resolve(import.meta.dir, '../dist')

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#1c1917"/>
  <text x="32" y="44" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,sans-serif" font-size="36" font-weight="700" fill="#faf7f2">C</text>
</svg>
`

const ROBOTS_TXT = `User-agent: *
Allow: /
`

export async function buildSite(): Promise<void> {
  rmSync(DIST_DIR, { recursive: true, force: true })
  mkdirSync(resolve(DIST_DIR, 'privacy'), { recursive: true })

  const homeHtml = renderHomePage()
  const privacyHtml = renderPrivacyPage()

  const jsBuild = await Bun.build({
    entrypoints: [resolve(import.meta.dir, './client.ts')],
    outdir: DIST_DIR,
    naming: 'app.js',
    target: 'browser',
    format: 'esm',
    minify: true,
  })

  if (!jsBuild.success) {
    const msgs = jsBuild.logs.map((l) => l.message).join('\n')
    throw new Error(`Failed to bundle apps/web client.ts:\n${msgs}`)
  }

  writeFileSync(resolve(DIST_DIR, 'index.html'), homeHtml, 'utf8')
  writeFileSync(resolve(DIST_DIR, 'privacy/index.html'), privacyHtml, 'utf8')
  writeFileSync(resolve(DIST_DIR, 'favicon.svg'), FAVICON_SVG, 'utf8')
  writeFileSync(resolve(DIST_DIR, 'robots.txt'), ROBOTS_TXT, 'utf8')
  writeFileSync(resolve(DIST_DIR, '.nojekyll'), '', 'utf8')

  const jsSize = jsBuild.outputs[0]?.size ?? 0
  console.log(
    `[cashmere/web] Built static site to ${DIST_DIR} (index.html: ${(Buffer.byteLength(homeHtml) / 1024).toFixed(2)} KB, privacy/index.html: ${(Buffer.byteLength(privacyHtml) / 1024).toFixed(2)} KB, app.js: ${(jsSize / 1024).toFixed(2)} KB)`
  )
}

if (import.meta.main) {
  buildSite().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
