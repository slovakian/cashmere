import { PAGE_CSS } from './styles.ts'

export const REPO_URL = 'https://github.com/slovakian/cashmere'

const COMPACT_CSS = PAGE_CSS.replace(/\s+/g, ' ')
  .replace(/\s*([{}:;,])\s*/g, '$1')
  .trim()

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export interface PageOptions {
  readonly title: string
  readonly description: string
  /** Relative prefix to site root: './' on index.html, '../' on privacy/index.html */
  readonly rootPrefix: './' | '../'
  readonly currentPage: 'home' | 'privacy'
  readonly scriptSrc?: string
  readonly jsonLd?: Record<string, unknown>
  readonly bodyHtml: string
}

export function renderPage(opts: PageOptions): string {
  const { title, description, rootPrefix, currentPage, scriptSrc, jsonLd, bodyHtml } = opts
  const csp = scriptSrc
    ? "default-src 'self'; style-src 'unsafe-inline'; script-src 'self'; img-src 'self' data:; base-uri 'self'; form-action 'none'"
    : "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'self'; form-action 'none'"

  const homeHref = currentPage === 'home' ? '#top' : rootPrefix
  const demoHref = currentPage === 'home' ? '#demo' : `${rootPrefix}#demo`
  const promptHref = currentPage === 'home' ? '#wage-prompt' : `${rootPrefix}#wage-prompt`
  const privacyHref = currentPage === 'privacy' ? './' : `${rootPrefix}privacy/`

  const jsonLdTag = jsonLd
    ? `\n<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
    : ''
  const scriptTag = scriptSrc ? `\n<script type="module" src="${scriptSrc}" defer></script>` : ''

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#faf7f2">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<link rel="icon" type="image/svg+xml" href="${rootPrefix}favicon.svg">${jsonLdTag}
<style>${COMPACT_CSS}</style>
</head>
<body>
<a class="skip-link" href="#main-content">Skip to main content</a>
<div class="wrap" id="top">
<header class="topbar">
<a class="brand" href="${homeHref}"><span class="brand-mark" aria-hidden="true">C</span><span>Cashmere</span></a>
<nav class="nav-links" aria-label="Site navigation">
<a href="${demoHref}">Demo</a>
<a href="${promptHref}">Wage Prompt</a>
<a href="${privacyHref}"${currentPage === 'privacy' ? ' aria-current="page"' : ''}>Privacy</a>
<a href="${REPO_URL}" rel="noopener noreferrer">GitHub</a>
</nav>
</header>
<main id="main-content">
${bodyHtml}
</main>
<footer class="footer">
<span>Cashmere · MIT License · 100% offline &amp; open-source</span>
<div class="footer-links">
<a href="${privacyHref}">Privacy Policy</a>
<a href="${REPO_URL}" rel="noopener noreferrer">Source on GitHub</a>
</div>
</footer>
</div>${scriptTag}
</body>
</html>
`
}
