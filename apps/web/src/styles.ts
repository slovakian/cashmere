export const PAGE_CSS = `
:root {
  color-scheme: light dark;
  --bg: #faf7f2;
  --surface: #ffffff;
  --surface-soft: #f2ede5;
  --ink: #1c1917;
  --ink-muted: #57534e;
  --border: rgba(28, 25, 23, 0.12);
  --border-strong: rgba(28, 25, 23, 0.24);
  --accent: #1c1917;
  --accent-ink: #faf7f2;
  --pill-bg: rgba(28, 25, 23, 0.07);
  --pill-border: rgba(28, 25, 23, 0.16);
  --ok: #1f5c3e;
  --radius: 12px;
  --max-w: 880px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #151412;
    --surface: #1e1c19;
    --surface-soft: #272420;
    --ink: #f4efe8;
    --ink-muted: #b0a89f;
    --border: rgba(244, 239, 232, 0.12);
    --border-strong: rgba(244, 239, 232, 0.24);
    --accent: #f4efe8;
    --accent-ink: #151412;
    --pill-bg: rgba(244, 239, 232, 0.1);
    --pill-border: rgba(244, 239, 232, 0.2);
    --ok: #6cc292;
  }
}

*, *::before, *::after { box-sizing: border-box; }

html {
  background: var(--bg);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

body { margin: 0; }
a { color: inherit; }

.skip-link {
  position: absolute;
  left: 12px;
  top: 12px;
  z-index: 100;
  padding: 8px 14px;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transform: translateY(-200%);
}

.skip-link:focus-visible {
  transform: translateY(0);
}

:is(a, button, input, select):focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.nav-links a:focus-visible,
.footer a:focus-visible,
.brand:focus-visible {
  border-radius: 4px;
}

.wrap {
  max-width: var(--max-w);
  margin: 0 auto;
  padding: 0 20px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 0;
  border-bottom: 1px solid var(--border);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-weight: 650;
  font-size: 16px;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.brand-mark {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--accent);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
}

.nav-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  font-size: 14px;
  color: var(--ink-muted);
}

.nav-links a { text-decoration: none; }
.nav-links a:hover, .nav-links a[aria-current="page"] { color: var(--ink); }

.hero {
  padding: 56px 0 40px;
  max-width: 680px;
}

.eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ink-muted);
  margin-bottom: 12px;
}

.hero h1, .prose h1 {
  font-size: clamp(2rem, 4.4vw, 3rem);
  line-height: 1.12;
  letter-spacing: -0.03em;
  margin: 0 0 16px;
  font-weight: 700;
}

.hero-sub {
  font-size: 17px;
  color: var(--ink-muted);
  margin: 0 0 24px;
  max-width: 580px;
}

.inline-example {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

.inline-example-cost {
  font-size: 0.86em;
  font-weight: 400;
  opacity: 0.65;
}

.cta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  padding: 0 16px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.btn:hover { background: var(--surface-soft); }

.btn-primary {
  background: var(--accent);
  color: var(--accent-ink);
  border-color: transparent;
}

.btn-primary:hover {
  background: var(--accent);
  opacity: 0.9;
}

.cta-note {
  margin: 12px 0 0;
  font-size: 13px;
  color: var(--ink-muted);
}

.section {
  padding: 36px 0;
  border-top: 1px solid var(--border);
}

.section h2 {
  font-size: 22px;
  letter-spacing: -0.02em;
  margin: 0;
}

.section-desc {
  color: var(--ink-muted);
  margin: 6px 0 18px;
  font-size: 15px;
  max-width: 620px;
}

.demo-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  margin-bottom: 16px;
  align-items: flex-end;
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 135px;
}

.control-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
}

.input, .select {
  height: 38px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--bg);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

.check-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  font-size: 14px;
  cursor: pointer;
}

.demo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.product-tag {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.card h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.card p {
  margin: 0;
  font-size: 13.5px;
  color: var(--ink-muted);
}

.price-line {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}

.was-price {
  color: var(--ink-muted);
  font-size: 14px;
  opacity: 0.7;
}

.price-val {
  font-size: 17px;
  font-weight: 650;
}

.cm-demo-cost {
  font-size: 14px;
  color: var(--ink-muted);
  white-space: nowrap;
}

.cm-demo-cost[data-style="pill"] {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  background: var(--pill-bg);
  border: 1px solid var(--pill-border);
  color: var(--ink);
}

.prompt-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.prompt-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.prompt-text {
  margin: 0;
  padding: 14px;
  background: var(--surface-soft);
  border-radius: 9px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-x: auto;
  color: var(--ink);
}

.copy-status {
  font-size: 13px;
  font-weight: 600;
  color: var(--ok);
}

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
  margin-top: 16px;
}

.prose {
  padding: 48px 0 40px;
  max-width: 680px;
}

.prose h2 {
  font-size: 19px;
  letter-spacing: -0.015em;
  margin: 28px 0 8px;
}

.prose p, .prose li {
  color: var(--ink-muted);
  font-size: 15px;
}

.prose strong, .prose code {
  color: var(--ink);
}

.prose code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.9em;
  background: var(--surface-soft);
  padding: 1px 5px;
  border-radius: 5px;
}

.prose ul {
  padding-left: 20px;
  margin: 8px 0 16px;
}

.prose li { margin-bottom: 6px; }

.summary-box {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 18px;
  margin: 20px 0 24px;
  color: var(--ink);
  font-size: 15px;
}

.footer {
  padding: 24px 0 40px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--ink-muted);
}

.footer-links {
  display: flex;
  gap: 16px;
}

.footer a { text-decoration: none; }
.footer a:hover { color: var(--ink); }

@media (max-width: 600px) {
  .hero, .prose { padding: 36px 0 28px; }
  .demo-controls { flex-direction: column; align-items: stretch; }
}
`
