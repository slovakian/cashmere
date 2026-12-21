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
  --radius: 14px;
  --max-w: 980px;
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
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}

body { margin: 0; }

a { color: inherit; }

.wrap {
  max-width: var(--max-w);
  margin: 0 auto;
  padding: 0 20px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 0;
  border-bottom: 1px solid var(--border);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-weight: 650;
  font-size: 17px;
  letter-spacing: -0.02em;
  text-decoration: none;
}

.brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
  font-size: 14px;
  font-weight: 700;
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 18px;
  font-size: 14px;
  color: var(--ink-muted);
}

.nav-links a {
  text-decoration: none;
}

.nav-links a:hover {
  color: var(--ink);
}

.hero {
  padding: 64px 0 48px;
  max-width: 720px;
}

.eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
  margin-bottom: 14px;
}

.hero h1 {
  font-size: clamp(2.1rem, 4.6vw, 3.25rem);
  line-height: 1.1;
  letter-spacing: -0.035em;
  margin: 0 0 18px;
  font-weight: 700;
}

.hero-sub {
  font-size: 18px;
  color: var(--ink-muted);
  margin: 0 0 28px;
  max-width: 600px;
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
  gap: 12px;
  align-items: center;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.btn:hover {
  background: var(--surface-soft);
}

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
  margin: 14px 0 0;
  font-size: 13px;
  color: var(--ink-muted);
}

.section {
  padding: 40px 0;
  border-top: 1px solid var(--border);
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}

.section h2 {
  font-size: 24px;
  letter-spacing: -0.025em;
  margin: 0;
}

.section-desc {
  color: var(--ink-muted);
  margin: 6px 0 0;
  font-size: 15px;
  max-width: 640px;
}

.demo-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  margin-bottom: 18px;
  align-items: flex-end;
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 140px;
}

.control-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-muted);
}

.input, .select {
  height: 40px;
  padding: 0 12px;
  border-radius: 9px;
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
  height: 40px;
  font-size: 14px;
  cursor: pointer;
}

.demo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 14px;
}

.product-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.product-tag {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.product-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.product-note {
  margin: 0;
  font-size: 13px;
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
  font-size: 18px;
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
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  padding: 16px;
  background: var(--surface-soft);
  border-radius: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-x: auto;
  color: var(--ink);
}

.copy-status {
  font-size: 13px;
  font-weight: 600;
  color: var(--ok);
}

.trust-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px;
}

.trust-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
}

.trust-card h3 {
  margin: 0 0 6px;
  font-size: 15px;
}

.trust-card p {
  margin: 0;
  font-size: 13.5px;
  color: var(--ink-muted);
}

.footer {
  padding: 28px 0 44px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--ink-muted);
}

@media (max-width: 600px) {
  .hero { padding: 40px 0 32px; }
  .demo-controls { flex-direction: column; align-items: stretch; }
}
`
