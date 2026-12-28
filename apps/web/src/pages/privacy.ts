import { REPO_URL, renderPage } from '../layout.ts'

export function renderPrivacyPage(): string {
  const bodyHtml = `<article class="prose" aria-labelledby="policy-heading">
<span class="eyebrow">Extension Privacy Policy</span>
<h1 id="policy-heading">Cashmere Privacy Policy</h1>
<div class="summary-box">
<strong>Short version:</strong> Cashmere collects no personal data, makes zero network requests, and runs 100% offline inside your browser. Your <strong>Effective Wage</strong> and preferences never leave your browser's own storage.
</div>

<h2>1. Data We Collect</h2>
<p><strong>None.</strong> Cashmere does not collect, transmit, sell, or share any personal information, browsing history, webpage contents, or usage analytics. There are no servers operated by Cashmere, no telemetry, no crash reporters, and no third-party SDKs.</p>

<h2>2. Local Browser Storage</h2>
<p>To function across tabs and browser restarts, Cashmere stores only the settings you choose inside your browser's built-in <code>storage.sync</code> (falling back to <code>storage.local</code> when sync is unavailable):</p>
<ul>
<li>Your configured <strong>Effective Wage</strong> and home currency.</li>
<li>Display preferences (annotation style, format, workday toggle, enabled state).</li>
<li>Per-domain <strong>Site Overrides</strong> that you explicitly toggle.</li>
</ul>
<p>If you are signed into Chrome or Firefox sync, your browser vendor syncs these settings across your own devices under your browser account settings. Cashmere never has access to them.</p>

<h2>3. Network Requests &amp; Remote Code</h2>
<p>Cashmere makes <strong>zero network requests</strong> and loads <strong>no remote code</strong>. Currency conversion uses a bundled offline exchange-rate table, and all JavaScript and CSS run locally from the extension package.</p>

<h2>4. Browser Permissions</h2>
<ul>
<li><code>storage</code> — Saves your Effective Wage, display settings, and Site Overrides in browser storage.</li>
<li><code>activeTab</code> — Reads the current tab's hostname only when you open the popup so you can toggle a 1-click Site Override for that domain.</li>
<li>Webpage access (<code>http://*/*</code>, <code>https://*/*</code>) — Inspects visible text locally on shopping and pricing pages to display <strong>Time Cost</strong> annotations beside <strong>Purchase Prices</strong>. Cashmere stays asleep until you enter an Effective Wage, stays asleep on non-shopping categories (such as banks, brokerages, email, docs, and news), and never sends page content anywhere.</li>
</ul>

<h2>5. This Website</h2>
<p>This website is a static site hosted on GitHub Pages. It sets no cookies, runs no analytics or tracking scripts, and makes no third-party requests. Any numbers you type into the live demo on the <a href="../">home page</a> are calculated locally in your browser.</p>

<h2>6. Open Source &amp; Contact</h2>
<p>Cashmere is free and open-source under the MIT License. You can inspect the complete source code or ask questions via GitHub Issues at <a href="${REPO_URL}" rel="noopener noreferrer">github.com/slovakian/cashmere</a>.</p>
</article>`

  return renderPage({
    title: 'Privacy Policy — Cashmere',
    description:
      'Cashmere browser extension privacy policy: zero data collection, zero network requests, 100% offline local storage only.',
    rootPrefix: '../',
    currentPage: 'privacy',
    bodyHtml,
  })
}
