import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const CHROMIUM_CANDIDATES = [
  process.env.CASHMERE_CHROMIUM_BIN,
  '/Applications/Helium.app/Contents/MacOS/Helium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
].filter((p): p is string => Boolean(p && existsSync(p)))

const CHROMIUM_BIN = CHROMIUM_CANDIDATES[0]
const CONTENT_BUNDLE_PATH = resolve(import.meta.dir, '../dist/chrome/content_scripts/content-0.js')
const POPUP_HTML_PATH = resolve(import.meta.dir, '../dist/chrome/action/index.html')
const POPUP_JS_PATH = resolve(import.meta.dir, '../dist/chrome/action/index.js')
const POPUP_CSS_PATH = resolve(import.meta.dir, '../dist/chrome/action/index.css')
const WORKER_BUNDLE_PATH = resolve(import.meta.dir, '../dist/chrome/background/service_worker.js')

interface CdpPending {
  resolve: (value: unknown) => void
  reject: (err: Error) => void
}

class CdpClient {
  private nextId = 1
  private pending = new Map<number, CdpPending>()
  private eventWaiters = new Map<string, Array<() => void>>()
  private ws: WebSocket

  private constructor(ws: WebSocket) {
    this.ws = ws
    ws.onmessage = (event) => {
      const msg = JSON.parse(String(event.data)) as {
        id?: number
        method?: string
        result?: unknown
        error?: { message: string }
      }
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id)
        if (entry) {
          this.pending.delete(msg.id)
          if (msg.error) entry.reject(new Error(msg.error.message))
          else entry.resolve(msg.result)
        }
      } else if (msg.method) {
        const waiters = this.eventWaiters.get(msg.method)
        if (waiters && waiters.length > 0) {
          this.eventWaiters.delete(msg.method)
          for (const resolve of waiters) resolve()
        }
      }
    }
  }

  waitForEvent(method: string, timeoutMs = 5000): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for CDP event ${method}`))
      }, timeoutMs)
      const list = this.eventWaiters.get(method) ?? []
      list.push(() => {
        clearTimeout(timer)
        resolve()
      })
      this.eventWaiters.set(method, list)
    })
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl)
    await new Promise<void>((res, rej) => {
      ws.onopen = () => res()
      ws.onerror = () => rej(new Error(`Failed to connect CDP WebSocket: ${wsUrl}`))
    })
    return new CdpClient(ws)
  }

  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId++
    return new Promise<T>((res, rej) => {
      this.pending.set(id, { resolve: res as (v: unknown) => void, reject: rej })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate<T>(expression: string): Promise<T> {
    const res = await this.send<{
      result?: { value?: T }
      exceptionDetails?: { text?: string; exception?: { description?: string } }
    }>('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ??
          res.exceptionDetails.text ??
          'CDP evaluation error'
      )
    }
    return res.result?.value as T
  }

  close(): void {
    this.ws.close()
  }
}

const SHOP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Nordic Loom — Cashmere Sweater</title>
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"Product","name":"Cashmere Sweater","offers":{"@type":"Offer","price":"29.99","priceCurrency":"USD"}}
  </script>
  <style>
    body { font-family: system-ui, sans-serif; margin: 24px; line-height: 1.5; }
    .grid { display: grid; grid-template-columns: repeat(3, 240px); gap: 16px; }
    .card { border: 1px solid #ddd; padding: 12px; border-radius: 8px; }
    .cramped { width: 72px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; border: 1px solid #ccc; }
    .a-offscreen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .strike { text-decoration: line-through; color: #888; }
  </style>
</head>
<body>
  <h1>Cashmere Collection</h1>
  <button type="button">Add to Cart</button>
  <div class="grid">
    <div class="card">
      <h2>Classic Scarf</h2>
      <div id="std-price">$29.99</div>
      <div id="unit-price">$0.14/oz</div>
      <div id="zero-price">$0.00</div>
      <div id="free-price">Free</div>
    </div>
    <div class="card">
      <h2>Sale Sweater</h2>
      <del id="del-price">$100.00</del>
      <span id="css-strike" class="strike">$90.00</span>
      <span id="sale-price">$75.00</span>
    </div>
    <div class="card">
      <h2>Amazon Split Span</h2>
      <span id="amazon-price" class="a-price">
        <span class="a-offscreen">$45.00</span>
        <span aria-hidden="true"><span>$</span><span>45</span><span>.</span><span>00</span></span>
      </span>
    </div>
    <div class="card">
      <h2>Range Bundle</h2>
      <div id="range-price">$20 – $50</div>
    </div>
    <div class="card">
      <h2>Cramped Badge</h2>
      <div class="cramped"><span id="cramped-price">$19.99</span></div>
    </div>
  </div>
</body>
</html>`

const PRICING_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Pricing — Acme Cloud</title>
  <style>body { font-family: system-ui, sans-serif; margin: 24px; }</style>
</head>
<body>
  <h1>Simple Pricing</h1>
  <div class="tier">
    <h2>Starter</h2>
    <div id="mo-price">$15/mo</div>
    <button type="button">Subscribe now</button>
  </div>
  <div class="tier">
    <h2>Annual Pro</h2>
    <div id="split-sub" class="split-sub"><span id="yr-amount">$120</span><span id="yr-period">/yr</span></div>
    <button type="button">Choose plan</button>
  </div>
</body>
</html>`

const SPA_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SPA Storefront</title>
  <meta property="og:type" content="product" />
  <style>
    body { font-family: system-ui, sans-serif; margin: 24px; }
    .row { display: flex; gap: 12px; align-items: center; }
  </style>
</head>
<body>
  <h1>Dynamic Catalog</h1>
  <div class="row"><span id="initial-price">$30.00</span><span id="neighbor">In stock</span></div>
  <div id="mount"></div>
  <script>
    setTimeout(() => {
      const wrap = document.createElement('div');
      wrap.className = 'row';
      wrap.innerHTML = '<span id="late-price">$60.00</span><span>Ships today</span>';
      document.getElementById('mount').appendChild(wrap);
    }, 180);
  </script>
</body>
</html>`

const BANK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Portfolio &amp; Account Balance</title>
</head>
<body>
  <h1>Account Balance &amp; Stock Quote</h1>
  <div id="balance">$12,450.00</div>
  <button type="button">Buy now</button>
</body>
</html>`

const EBAY_DUAL_CURRENCY_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>New Men's Malbon Rain Golf Jacket | eBay</title>
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"Product","name":"Malbon Rain Golf Jacket","offers":{"@type":"Offer","price":"12459","priceCurrency":"JPY"}}
  </script>
  <style>
    body { font-family: system-ui, sans-serif; margin: 24px; line-height: 1.5; }
    .strike { text-decoration: line-through; color: #767676; }
    .clipped { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(1px, 1px, 1px, 1px); }
  </style>
</head>
<body>
  <h1>New Men's Malbon Rain Golf Jacket</h1>
  <div class="x-bin-price">
    <div class="x-bin-price__content">
      <div class="x-price-primary" data-testid="x-price-primary">
        <span id="ebay-primary" class="ux-textspans">US $77.01</span>
      </div>
      <div class="x-price-approx" data-testid="x-price-approx">
        <span class="ux-textspans">Approximately</span>
        <span class="x-price-approx__price">
          <span id="ebay-approx" class="ux-textspans">JPY 12,459</span>
          <span class="clipped">Approximately JPY 12,459</span>
        </span>
      </div>
    </div>
    <div class="x-additional-info">
      <div>List price <span id="ebay-list" class="strike">US $300.00</span></div>
      <div id="ebay-save"><span>Save </span><span id="ebay-save-val">US $222.99</span><span> (74% off)</span></div>
    </div>
  </div>
  <div id="ebay-coupon">JPY 1,004 off shipping with code SHIPDEAL30Q4</div>
  <section class="related">
    <h2>Similar items</h2>
    <div class="card">
      <a href="/itm/2"><span id="usd-only-related">US $50.00</span></a>
    </div>
    <div class="card">
      <a href="/itm/3"><span id="inline-dual">€49.99 (≈ $54.30)</span></a>
    </div>
  </section>
  <button type="button">Buy It Now</button>
</body>
</html>`

const FLOATING_STRESS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Floating Pill Stress Storefront</title>
  <meta property="og:type" content="product" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; margin: 0; padding: 0; min-height: 2400px; }
    .sticky-header {
      position: sticky;
      top: 0;
      height: 64px;
      background: #ffffff;
      border-bottom: 1px solid #ddd;
      z-index: 50;
      display: flex;
      align-items: center;
      padding: 0 20px;
    }
    .content { padding: 24px; display: flex; flex-direction: column; gap: 24px; }
    #spacer-banner { height: 20px; background: #eee; }
    .price-row { display: inline-block; padding: 4px 8px; }
    .carousel {
      width: 320px;
      height: 70px;
      overflow-x: auto;
      overflow-y: hidden;
      border: 1px solid #ccc;
      position: relative;
    }
    .carousel-track {
      display: flex;
      width: 900px;
      height: 100%;
      align-items: center;
    }
    .carousel-item {
      flex: 0 0 300px;
      padding: 0 16px;
    }
    .accordion-closed {
      max-height: 0;
      overflow: hidden;
    }
    .vis-hidden { visibility: hidden; }
    .opacity-zero { opacity: 0; }
    .card-with-link {
      position: relative;
      width: 240px;
      padding: 16px;
      border: 1px solid #ccc;
    }
    .stretched-link {
      position: absolute;
      inset: 0;
      background: transparent;
      z-index: 2;
    }
    .fixed-bar {
      position: fixed;
      bottom: 12px;
      right: 24px;
      padding: 10px 16px;
      background: #fafafa;
      border: 1px solid #ccc;
      z-index: 40;
    }
    .modal-backdrop {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      z-index: 100;
      align-items: center;
      justify-content: center;
    }
    .modal-backdrop.open { display: flex; }
    .modal-card {
      background: #ffffff;
      padding: 24px;
      border-radius: 12px;
      min-width: 260px;
    }
    .author-after::after {
      content: " ★";
      color: #d97706;
    }
  </style>
</head>
<body>
  <header class="sticky-header">Sticky Store Header</header>
  <main class="content">
    <div id="spacer-banner"></div>
    <div><span id="normal-scroll-price" class="price-row">$30.00</span></div>

    <div id="carousel" class="carousel">
      <div class="carousel-track">
        <div class="carousel-item"><span id="carousel-in">$45.00</span></div>
        <div class="carousel-item"><span>Spacer</span></div>
        <div class="carousel-item"><span id="carousel-out">$60.00</span></div>
      </div>
    </div>

    <div class="accordion-closed">
      <span id="accordion-price">$75.00</span>
    </div>

    <div class="vis-hidden">
      <span id="hidden-vis-price">$90.00</span>
    </div>

    <div class="opacity-zero">
      <span id="zero-opacity-price">$105.00</span>
    </div>

    <div class="card-with-link">
      <a class="stretched-link" href="#item" aria-label="View item"></a>
      <span id="stretched-link-price">$120.00</span>
    </div>

    <div>
      <span id="author-after-price" class="author-after">$165.00</span>
    </div>

    <div style="height: 1500px;"></div>
  </main>

  <div class="fixed-bar">
    <span id="fixed-bar-price">$150.00</span>
    <button type="button">Checkout</button>
  </div>

  <div id="modal" class="modal-backdrop" role="dialog" aria-modal="true">
    <div class="modal-card">
      <span id="modal-price">$135.00</span>
    </div>
  </div>
</body>
</html>`

const EDGE_CASES_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Real-World Price Edge Cases &amp; Stress Store</title>
  <meta property="og:type" content="product" />
  <style>
    body { font-family: system-ui, sans-serif; margin: 24px; }
  </style>
</head>
<body>
  <h1>Edge Cases Catalog</h1>
  <div id="sup-price"><span>$</span><span>29</span><sup>99</sup></div>
  <div id="eu-sup-price"><span>1.299</span><sup>99</sup><span> €</span></div>
  <div id="spaced-decimal"><span>$</span> <span>45</span> <span>.</span> <span>00</span></div>
  <div id="macro-skip">Raised $10M Series A</div>
  <div id="salary-skip">$150k/yr</div>
  <div id="promo-skip">Free shipping on orders over $35</div>
  <div id="perk-keep">$30.00 · Free delivery</div>
  <div id="editable-false" contenteditable="false">$60.00</div>
  <div id="editable-true" contenteditable="true">$90.00</div>
  <details id="closed-details"><summary>Details</summary><span id="details-hidden-price">$120.00</span></details>
  <div id="shadow-host"></div>
  <div id="large-catalog"></div>
  <script>
    // Mount an open Shadow DOM web component price card
    const host = document.getElementById('shadow-host');
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<div style="padding:8px;"><span id="shadow-price">$75.00</span></div>';

    // Generate 3,000 non-price DOM nodes to verify fast O(N) text-node scanning
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 600; i++) {
      const card = document.createElement('div');
      card.innerHTML = '<h3>Item ' + i + '</h3><p>Soft organic cotton knitwear crafted for everyday comfort.</p><ul><li>In stock</li><li>Free returns</li></ul>';
      frag.appendChild(card);
    }
    document.getElementById('large-catalog').appendChild(frag);
  </script>
</body>
</html>`

const SPA_ROUTES_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Acme Blog</title>
  <style>body { font-family: system-ui, sans-serif; margin: 24px; } p, div { margin: 0; }</style>
</head>
<body>
  <h1 id="heading">Engineering Notes</h1>
  <div id="clock">12:00:00</div>
  <div id="content"><p>We wrote about budgets like $45.00 in passing.</p></div>
</body>
</html>`

const BNPL_INLINE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Cashmere Coat — Product</title>
  <meta property="og:type" content="product" />
  <style>
    body { font-family: system-ui, sans-serif; margin: 32px; font-size: 16px; line-height: 1.5; }
    .buybox { width: 480px; overflow-x: hidden; }
    .cta-row { display: flex; gap: 10px; align-items: center; margin-bottom: 34px; }
    .cta-btn { height: 48px; padding: 0 28px; border-radius: 999px; border: 0; background: #888; color: #fff; font-size: 16px; }
    .bnpl-line { margin: 0 0 28px 0; }
    .info-btn { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; border: 1px solid #111; background: #fff; font-size: 11px; padding: 0; }
    .dense-para { width: 320px; line-height: 1.35; margin: 0 0 24px 0; }
  </style>
</head>
<body>
  <div class="buybox">
    <div class="cta-row">
      <button id="add-to-bag" class="cta-btn" type="button">Add to Bag</button>
      <button id="apple-pay" class="cta-btn" type="button">Apple Pay</button>
    </div>
    <p id="bnpl-static-p" class="bnpl-line">
      Pay in 4 interest-free payments of
      <span id="bnpl-static-price">$72.25</span>
      with
      <svg id="klarna-logo" width="52" height="14" viewBox="0 0 52 14"><rect width="52" height="14" fill="#111"/></svg>
      <button id="klarna-info" class="info-btn" type="button">i</button>
      or
      <svg id="afterpay-logo" width="60" height="14" viewBox="0 0 60 14"><rect width="60" height="14" fill="#111"/></svg>
      <button class="info-btn" type="button">i</button> .
    </p>
    <p id="dense-para" class="dense-para">
      Top text line filling across the exact width directly above the inline price right here
      mid text before <span id="dense-price">$72.25</span> with more words right beside it
      bottom text line filling across the exact width directly beneath the inline price right here.
    </p>
    <p id="unwrapped-prose">Pay in 4 interest-free payments of $72.25 with Klarna or Afterpay.</p>
    <div id="bnpl-async-slot"></div>
    <div id="bnpl-shadow-host"></div>
  </div>
  <script>
    const shadowHost = document.getElementById('bnpl-shadow-host');
    const sr = shadowHost.attachShadow({ mode: 'open' });
    setTimeout(() => {
      const p = document.createElement('p');
      p.className = 'bnpl-line';
      p.innerHTML = 'Pay in 4 interest-free payments of <span id="bnpl-async-price">$72.25</span> with Klarna.';
      document.getElementById('bnpl-async-slot').appendChild(p);

      sr.innerHTML = '<p style="margin:0 0 24px 0">Pay in 4 interest-free payments of <span id="bnpl-shadow-price">$72.25</span> with Afterpay.</p>';
    }, 140);
  </script>
</body>
</html>`

function buildStorageBootstrapScript(settingsObj: Record<string, unknown> | null): string {
  const initialMap = settingsObj ? { cashmere_settings_v1: settingsObj } : {}
  return `
    (() => {
      const store = ${JSON.stringify(initialMap)};
      const listeners = [];
      const area = {
        get(key, cb) {
          const out = typeof key === 'string'
            ? (key in store ? { [key]: store[key] } : {})
            : { ...store };
          if (cb) cb(out);
          return Promise.resolve(out);
        },
        set(items, cb) {
          const changes = {};
          for (const [k, v] of Object.entries(items)) {
            changes[k] = { oldValue: store[k], newValue: v };
            store[k] = v;
          }
          if (cb) cb();
          for (const fn of listeners) fn(changes, 'sync');
          return Promise.resolve();
        }
      };
      globalThis.chrome = {
        storage: {
          sync: area,
          local: area,
          onChanged: {
            addListener(fn) { listeners.push(fn); },
            removeListener(fn) {
              const i = listeners.indexOf(fn);
              if (i >= 0) listeners.splice(i, 1);
            }
          }
        },
        runtime: {
          onMessage: { addListener() {}, removeListener() {} }
        }
      };
      globalThis.__cashmereCls = 0;
      globalThis.__cashmereShifts = [];
      try {
        const po = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) {
              globalThis.__cashmereCls += entry.value;
              globalThis.__cashmereShifts.push(entry.value);
            }
          }
        });
        po.observe({ type: 'layout-shift', buffered: true });
      } catch {}
    })();
  `
}

const describeBrowser = CHROMIUM_BIN && existsSync(CONTENT_BUNDLE_PATH) ? describe : describe.skip

describeBrowser('headless Chromium E2E & zero-CLS verification', () => {
  let server: ReturnType<typeof Bun.serve>
  let browserProc: ReturnType<typeof Bun.spawn>
  let profileDir: string
  let cdpBaseUrl: string
  let contentBundleSource: string

  beforeAll(async () => {
    contentBundleSource = await Bun.file(CONTENT_BUNDLE_PATH).text()

    server = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch(req) {
        const path = new URL(req.url).pathname
        if (path === '/shop/product') {
          return new Response(SHOP_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } })
        }
        if (path === '/pricing') {
          return new Response(PRICING_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } })
        }
        if (path === '/spa') {
          return new Response(SPA_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } })
        }
        if (path === '/bank') {
          return new Response(BANK_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } })
        }
        if (path === '/itm/ebay-japan') {
          return new Response(EBAY_DUAL_CURRENCY_HTML, {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        }
        if (path === '/floating-stress') {
          return new Response(FLOATING_STRESS_HTML, {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        }
        if (path === '/edge-cases') {
          return new Response(EDGE_CASES_HTML, {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        }
        if (path === '/blog') {
          return new Response(SPA_ROUTES_HTML, {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        }
        if (path === '/bnpl-inline') {
          return new Response(BNPL_INLINE_HTML, {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        }
        if (path === '/action/index.html') {
          return new Response(Bun.file(POPUP_HTML_PATH), {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        }
        if (path === '/action/index.js') {
          return new Response(Bun.file(POPUP_JS_PATH), {
            headers: { 'content-type': 'text/javascript; charset=utf-8' },
          })
        }
        if (path === '/action/index.css') {
          return new Response(Bun.file(POPUP_CSS_PATH), {
            headers: { 'content-type': 'text/css; charset=utf-8' },
          })
        }
        return new Response('not found', { status: 404 })
      },
    })

    profileDir = mkdtempSync(join(tmpdir(), 'cashmere-cdp-'))
    const debugPort = 19222 + Math.floor(Math.random() * 1000)
    cdpBaseUrl = `http://127.0.0.1:${debugPort}`

    browserProc = Bun.spawn(
      [
        CHROMIUM_BIN!,
        '--headless=new',
        '--window-size=1280,900',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        `--user-data-dir=${profileDir}`,
        `--remote-debugging-port=${debugPort}`,
        'about:blank',
      ],
      { stdout: 'ignore', stderr: 'ignore' }
    )

    // Wait for CDP endpoint
    let ready = false
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${cdpBaseUrl}/json/version`)
        if (res.ok) {
          ready = true
          break
        }
      } catch {
        // retry
      }
      await Bun.sleep(100)
    }
    if (!ready) throw new Error('Timed out waiting for headless Chromium CDP')
  })

  afterAll(() => {
    browserProc?.kill()
    server?.stop(true)
    if (profileDir) rmSync(profileDir, { recursive: true, force: true })
  })

  async function runPageScenario(
    path: string,
    settingsObj: Record<string, unknown> | null,
    waitMs = 300
  ): Promise<{ client: CdpClient; dispose: () => Promise<void> }> {
    const targetRes = await fetch(`${cdpBaseUrl}/json/new?about:blank`, { method: 'PUT' })
    const target = (await targetRes.json()) as { id: string; webSocketDebuggerUrl: string }
    const client = await CdpClient.connect(target.webSocketDebuggerUrl)
    await client.send('Page.enable')
    await client.send('Runtime.enable')
    await client.send('Page.addScriptToEvaluateOnNewDocument', {
      source: buildStorageBootstrapScript(settingsObj),
    })
    await client.send('Page.addScriptToEvaluateOnNewDocument', {
      source: contentBundleSource,
    })
    let nav: { errorText?: string } = {}
    for (let attempt = 0; attempt < 3; attempt++) {
      nav = await client.send<{ errorText?: string }>('Page.navigate', {
        url: `${server.url.origin}${path}`,
      })
      if (!nav.errorText) break
      await Bun.sleep(60)
    }
    let ready = false
    for (let i = 0; i < 50; i++) {
      ready = await client.evaluate<boolean>(
        `location.pathname === ${JSON.stringify(path)} && document.readyState === 'complete'`
      )
      if (ready) break
      await Bun.sleep(40)
    }
    if (!ready) {
      const href = await client.evaluate<string>('location.href')
      throw new Error(`Navigation failed for ${path}: nav=${JSON.stringify(nav)}, href=${href}`)
    }
    await Bun.sleep(waitMs)
    return {
      client,
      dispose: async () => {
        client.close()
        await fetch(`${cdpBaseUrl}/json/close/${target.id}`).catch(() => {})
      },
    }
  }

  test('annotates shopping prices pre-paint with CLS === 0, skips was/per-unit/zero, and respects tightSpaceBehavior in cramped containers', async () => {
    const { client, dispose } = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      tightSpaceBehavior: 'hover',
      visualStyle: 'subtle',
      timeFormat: 'hours_minutes',
      useWorkdays: false,
      hoursPerWorkday: 8,
      showUnderOneMinute: false,
      minMinutesThreshold: 1,
      convertForeignCurrencies: true,
      siteOverrides: {},
      revision: 1,
    })

    try {
      const report = await client.evaluate<{
        cls: number
        stdCost: string | null
        saleCost: string | null
        delCost: string | null
        cssStrikeCost: string | null
        unitCost: string | null
        zeroCost: string | null
        freeCost: string | null
        amazonCost: string | null
        rangeCost: string | null
        crampedInlineCost: string | null
        crampedHover: string | null
        crampedHoverCue: string | null
        floatingPills: string[]
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).map(el => el.textContent)
          : [];
        return {
          cls: globalThis.__cashmereCls,
          stdCost: document.getElementById('std-price')?.getAttribute('data-cashmere-cost') ?? null,
          saleCost: document.getElementById('sale-price')?.getAttribute('data-cashmere-cost') ?? null,
          delCost: document.getElementById('del-price')?.getAttribute('data-cashmere-cost') ?? null,
          cssStrikeCost: document.getElementById('css-strike')?.getAttribute('data-cashmere-cost') ?? null,
          unitCost: document.getElementById('unit-price')?.getAttribute('data-cashmere-cost') ?? null,
          zeroCost: document.getElementById('zero-price')?.getAttribute('data-cashmere-cost') ?? null,
          freeCost: document.getElementById('free-price')?.getAttribute('data-cashmere-cost') ?? null,
          amazonCost: document.getElementById('amazon-price')?.getAttribute('data-cashmere-cost') ?? null,
          rangeCost: document.getElementById('range-price')?.getAttribute('data-cashmere-cost') ?? null,
          crampedInlineCost: document.getElementById('cramped-price')?.getAttribute('data-cashmere-cost') ?? null,
          crampedHover: document.getElementById('cramped-price')?.getAttribute('data-cashmere-hover') ?? null,
          crampedHoverCue: document.getElementById('cramped-price')?.getAttribute('data-cashmere-hover-cue') ?? null,
          floatingPills: pills,
        };
      })()`)

      expect(report.cls).toBe(0)
      expect(report.stdCost).toBe('(1h)')
      expect(report.saleCost).toBe('(2h 30m)')
      expect(report.amazonCost).toBe('(1h 30m)')
      expect(report.rangeCost).toBe('(40m–1h 40m)')
      // Skipped special cases
      expect(report.delCost).toBeNull()
      expect(report.cssStrikeCost).toBeNull()
      expect(report.unitCost).toBeNull()
      expect(report.zeroCost).toBeNull()
      expect(report.freeCost).toBeNull()
      // Default tightSpaceBehavior: 'hover' -> cramped container gets subtle hover cue (never inline or jarring pill!)
      expect(report.crampedInlineCost).toBeNull()
      expect(report.crampedHover).toBe('40m')
      expect(report.crampedHoverCue).toBe('true')
      expect(report.floatingPills).toEqual([])
    } finally {
      await dispose()
    }

    // Verify tightSpaceBehavior: 'floating' floats cleanly in open space beside cramped box
    const floatFallback = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      tightSpaceBehavior: 'floating',
      visualStyle: 'subtle',
      revision: 1,
    })
    try {
      const r = await floatFallback.client.evaluate<{
        cls: number
        crampedInlineCost: string | null
        floatingPills: string[]
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).map(el => el.textContent)
          : [];
        return {
          cls: globalThis.__cashmereCls,
          crampedInlineCost: document.getElementById('cramped-price')?.getAttribute('data-cashmere-cost') ?? null,
          floatingPills: pills,
        };
      })()`)
      expect(r.cls).toBe(0)
      expect(r.crampedInlineCost).toBeNull()
      expect(r.floatingPills).toContain('40m')
    } finally {
      await floatFallback.dispose()
    }

    // Verify tightSpaceBehavior: 'hide' shows nothing for cramped containers
    const hideFallback = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      tightSpaceBehavior: 'hide',
      visualStyle: 'subtle',
      revision: 1,
    })
    try {
      const r = await hideFallback.client.evaluate<{
        cls: number
        crampedInlineCost: string | null
        crampedHover: string | null
        floatingPills: string[]
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).map(el => el.textContent)
          : [];
        return {
          cls: globalThis.__cashmereCls,
          crampedInlineCost: document.getElementById('cramped-price')?.getAttribute('data-cashmere-cost') ?? null,
          crampedHover: document.getElementById('cramped-price')?.getAttribute('data-cashmere-hover') ?? null,
          floatingPills: pills,
        };
      })()`)
      expect(r.cls).toBe(0)
      expect(r.crampedInlineCost).toBeNull()
      expect(r.crampedHover).toBeNull()
      expect(r.floatingPills).toEqual([])
    } finally {
      await hideFallback.dispose()
    }
  })

  test('preserves recurring subscription periods including split-element periods with CLS === 0', async () => {
    const { client, dispose } = await runPageScenario('/pricing', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      visualStyle: 'subtle',
      revision: 1,
    })

    try {
      const report = await client.evaluate<{
        cls: number
        moCost: string | null
        yrSplitCost: string | null
      }>(`({
        cls: globalThis.__cashmereCls,
        moCost: document.getElementById('mo-price')?.getAttribute('data-cashmere-cost') ?? null,
        yrSplitCost: document.getElementById('split-sub')?.getAttribute('data-cashmere-cost') ?? null,
      })`)

      expect(report.cls).toBe(0)
      expect(report.moCost).toBe('(30m/mo)')
      expect(report.yrSplitCost).toBe('(4h/yr)')
    } finally {
      await dispose()
    }
  })

  test('supports replace, hover-only, and soft neutral pill modes with CLS === 0', async () => {
    const replaceRun = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'replace',
      visualStyle: 'subtle',
      revision: 1,
    })
    try {
      const r = await replaceRun.client.evaluate<{ cls: number; mode: string | null; cost: string | null }>(`({
        cls: globalThis.__cashmereCls,
        mode: document.getElementById('std-price')?.getAttribute('data-cashmere-mode') ?? null,
        cost: document.getElementById('std-price')?.getAttribute('data-cashmere-cost') ?? null,
      })`)
      expect(r.cls).toBe(0)
      expect(r.mode).toBe('replace')
      expect(r.cost).toBe('1h')
    } finally {
      await replaceRun.dispose()
    }

    const hoverRun = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'hover',
      visualStyle: 'pill',
      revision: 1,
    })
    try {
      const r = await hoverRun.client.evaluate<{ cls: number; hover: string | null; inlineCost: string | null }>(`({
        cls: globalThis.__cashmereCls,
        hover: document.getElementById('std-price')?.getAttribute('data-cashmere-hover') ?? null,
        inlineCost: document.getElementById('std-price')?.getAttribute('data-cashmere-cost') ?? null,
      })`)
      expect(r.cls).toBe(0)
      expect(r.hover).toBe('1h')
      expect(r.inlineCost).toBeNull()
    } finally {
      await hoverRun.dispose()
    }
  })

  test('inlines freshly inserted post-paint SPA nodes in a pre-paint microtask with CLS === 0 (never covering adjacent text)', async () => {
    const { client, dispose } = await runPageScenario(
      '/spa',
      {
        effectiveWage: 30,
        homeCurrency: 'USD',
        enabled: true,
        displayMode: 'inline',
        visualStyle: 'subtle',
        revision: 1,
      },
      450
    )

    try {
      const report = await client.evaluate<{
        cls: number
        initialInline: string | null
        lateInline: string | null
        floatingPills: string[]
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).map(el => el.textContent)
          : [];
        return {
          cls: globalThis.__cashmereCls,
          initialInline: document.getElementById('initial-price')?.getAttribute('data-cashmere-cost') ?? null,
          lateInline: document.getElementById('late-price')?.getAttribute('data-cashmere-cost') ?? null,
          floatingPills: pills,
        };
      })()`)

      expect(report.cls).toBe(0)
      expect(report.initialInline).toBe('(1h)')
      // Newly inserted element is annotated before its first paint -> inlined with 0 CLS!
      expect(report.lateInline).toBe('(2h)')
      expect(report.floatingPills).toEqual([])
    } finally {
      await dispose()
    }
  })

  test('stays completely asleep on banking/financial pages and when Effective Wage is unset', async () => {
    const bank = await runPageScenario('/bank', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      revision: 1,
    })
    try {
      const count = await bank.client.evaluate<number>(
        `document.querySelectorAll('[data-cashmere-cost],[data-cashmere-hover]').length`
      )
      expect(count).toBe(0)
    } finally {
      await bank.dispose()
    }

    const unsetWage = await runPageScenario('/shop/product', null)
    try {
      const count = await unsetWage.client.evaluate<number>(
        `document.querySelectorAll('[data-cashmere-cost],[data-cashmere-hover]').length`
      )
      expect(count).toBe(0)
    } finally {
      await unsetWage.dispose()
    }
  })

  test('handles dual-currency eBay Japan listing cleanly for both USD and JPY earners with live FX calibration and CLS === 0', async () => {
    // Scenario 1: USD earner ($30/hr) located in Japan viewing eBay (priceCurrency: JPY)
    const usdRun = await runPageScenario('/itm/ebay-japan', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      visualStyle: 'subtle',
      convertForeignCurrencies: true,
      revision: 1,
    })

    try {
      const r = await usdRun.client.evaluate<{
        cls: number
        primaryCost: string | null
        approxCost: string | null
        listCost: string | null
        saveCost: string | null
        saveValCost: string | null
        couponCost: string | null
        relatedCost: string | null
        inlineDualCost: string | null
      }>(`({
        cls: globalThis.__cashmereCls,
        primaryCost: document.getElementById('ebay-primary')?.getAttribute('data-cashmere-cost') ?? null,
        approxCost: document.getElementById('ebay-approx')?.getAttribute('data-cashmere-cost') ?? null,
        listCost: document.getElementById('ebay-list')?.getAttribute('data-cashmere-cost') ?? null,
        saveCost: document.getElementById('ebay-save')?.getAttribute('data-cashmere-cost') ?? null,
        saveValCost: document.getElementById('ebay-save-val')?.getAttribute('data-cashmere-cost') ?? null,
        couponCost: document.getElementById('ebay-coupon')?.getAttribute('data-cashmere-cost') ?? null,
        relatedCost: document.getElementById('usd-only-related')?.getAttribute('data-cashmere-cost') ?? null,
        inlineDualCost: document.getElementById('inline-dual')?.getAttribute('data-cashmere-cost') ?? null,
      })`)

      expect(r.cls).toBe(0)
      // US $77.01 at $30/hr = 154m = (2h 34m), NOT poisoned by JPY into 1m!
      expect(r.primaryCost).toBe('(2h 34m)')
      // Redundant "Approximately JPY 12,459" is folded & suppressed
      expect(r.approxCost).toBeNull()
      // Strikethrough list price, split-span savings, and shipping coupon are skipped
      expect(r.listCost).toBeNull()
      expect(r.saveCost).toBeNull()
      expect(r.saveValCost).toBeNull()
      expect(r.couponCost).toBeNull()
      // Secondary USD-only item: $50 / $30 = 1h 40m
      expect(r.relatedCost).toBe('(1h 40m)')
      // Inline dual currency "€49.99 (≈ $54.30)" uses exact USD $54.30 -> 1h 49m
      expect(r.inlineDualCost).toBe('(1h 49m)')
    } finally {
      await usdRun.dispose()
    }

    // Scenario 2: JPY earner (¥4,500/hr) viewing the exact same eBay listing
    const jpyRun = await runPageScenario('/itm/ebay-japan', {
      effectiveWage: 4500,
      homeCurrency: 'JPY',
      enabled: true,
      displayMode: 'inline',
      visualStyle: 'subtle',
      convertForeignCurrencies: true,
      revision: 1,
    })

    try {
      const r = await jpyRun.client.evaluate<{
        cls: number
        primaryCost: string | null
        approxCost: string | null
        relatedCost: string | null
      }>(`({
        cls: globalThis.__cashmereCls,
        primaryCost: document.getElementById('ebay-primary')?.getAttribute('data-cashmere-cost') ?? null,
        approxCost: document.getElementById('ebay-approx')?.getAttribute('data-cashmere-cost') ?? null,
        relatedCost: document.getElementById('usd-only-related')?.getAttribute('data-cashmere-cost') ?? null,
      })`)

      expect(r.cls).toBe(0)
      // Uses eBay's exact live JPY 12,459 (12459 / 4500 * 60 = 166.1m -> 2h 46m), anchored on primary US $77.01!
      expect(r.primaryCost).toBe('(2h 46m)')
      expect(r.approxCost).toBeNull()
      // Secondary USD-only item ($50) uses page-calibrated live FX rate (12459/77.01 = 161.78 JPY/USD -> ¥8,089 -> 1h 48m, vs stale 152 -> 1h 41m)!
      expect(r.relatedCost).toBe('(1h 48m)')
    } finally {
      await jpyRun.dispose()
    }
  })

  test('hides floating pills on overflow clipping, viewport edges, sticky/modal occlusion, tracks root/carousel scroll and ResizeObserver with zero lag, and preserves transparent card links', async () => {
    const { client, dispose } = await runPageScenario('/floating-stress', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'floating',
      visualStyle: 'subtle',
      revision: 1,
    })

    const readPills = () =>
      client.evaluate<
        Record<
          string,
          { visible: boolean; left: number; top: number; right: number; bottom: number; fixed: boolean }
        >
      >(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const out = {};
        if (!host || !host.shadowRoot) return out;
        for (const pill of host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')) {
          const text = pill.textContent || '';
          const visible = getComputedStyle(pill).display !== 'none';
          const r = pill.getBoundingClientRect();
          out[text] = {
            visible,
            left: Math.round(r.left),
            top: Math.round(r.top),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
            fixed: pill.classList.contains('cm-pill--fixed'),
          };
        }
        return out;
      })()`)

    try {
      // 1. Initial state: visible prices shown; collapsed accordion, visibility:hidden, opacity:0,
      //    off-container carousel item, and closed modal are ALL hidden!
      //    Transparent stretched <a> card overlay MUST keep its pill visible!
      const initial = await readPills()
      expect(initial['1h']?.visible).toBe(true) // #normal-scroll-price
      expect(initial['1h']?.fixed).toBe(false) // document-layer (hardware scroll lockstep!)
      expect(initial['1h 30m']?.visible).toBe(true) // #carousel-in
      expect(initial['2h']?.visible).toBe(false) // #carousel-out (clipped outside 320px overflow container!)
      expect(initial['2h 30m']?.visible).toBe(false) // #accordion-price (max-height: 0; overflow: hidden)
      expect(initial['3h']?.visible).toBe(false) // #hidden-vis-price (visibility: hidden)
      expect(initial['3h 30m']?.visible).toBe(false) // #zero-opacity-price (opacity: 0)
      expect(initial['4h']?.visible).toBe(true) // #stretched-link-price (transparent <a> must NOT hide!)
      expect(initial['4h 30m']?.visible).toBe(false) // #modal-price (modal closed)
      expect(initial['5h']?.visible).toBe(true) // #fixed-bar-price
      expect(initial['5h']?.fixed).toBe(true) // fixed-layer!
      // Verify #fixed-bar-price pill moved away from the adjacent Checkout button (zero overlap!)
      const checkoutOverlap = await client.evaluate<boolean>(`(() => {
        const btn = document.querySelector('.fixed-bar button').getBoundingClientRect();
        const host = document.querySelector('[data-cashmere-overlay]');
        const pill = Array.from(host.shadowRoot.querySelectorAll('.cm-pill')).find(p => p.textContent === '5h').getBoundingClientRect();
        return pill.left < btn.right && pill.right > btn.left && pill.top < btn.bottom && pill.bottom > btn.top;
      })()`)
      expect(checkoutOverlap).toBe(false)

      // 2. Horizontal carousel scroll: #carousel-in clips out -> hides; #carousel-out scrolls in -> shows!
      await client.evaluate(`(() => {
        const c = document.getElementById('carousel');
        c.scrollLeft = 600;
      })()`)
      await Bun.sleep(60)
      const afterCarousel = await readPills()
      expect(afterCarousel['1h 30m']?.visible).toBe(false)
      expect(afterCarousel['2h']?.visible).toBe(true)

      // 3. ResizeObserver: expanding banner above #normal-scroll-price moves its pill cleanly with anchor!
      const beforeShift = await client.evaluate<{ anchorTop: number; pillTop: number }>(`(() => {
        const a = document.getElementById('normal-scroll-price').getBoundingClientRect();
        const host = document.querySelector('[data-cashmere-overlay]');
        const pill = Array.from(host.shadowRoot.querySelectorAll('.cm-pill')).find(p => p.textContent === '1h');
        return { anchorTop: Math.round(a.top), pillTop: Math.round(pill.getBoundingClientRect().top) };
      })()`)
      await client.evaluate(`document.getElementById('spacer-banner').style.height = '120px'`)
      await Bun.sleep(80)
      const afterShift = await client.evaluate<{ anchorTop: number; pillTop: number }>(`(() => {
        const a = document.getElementById('normal-scroll-price').getBoundingClientRect();
        const host = document.querySelector('[data-cashmere-overlay]');
        const pill = Array.from(host.shadowRoot.querySelectorAll('.cm-pill')).find(p => p.textContent === '1h');
        return { anchorTop: Math.round(a.top), pillTop: Math.round(pill.getBoundingClientRect().top) };
      })()`)
      expect(afterShift.anchorTop - beforeShift.anchorTop).toBe(100)
      expect(afterShift.pillTop - beforeShift.pillTop).toBe(100)

      // 4. Scroll #normal-scroll-price partway (still visible) -> pill tracks anchor with 0px drift!
      await client.evaluate(`window.scrollTo(0, 40)`)
      await Bun.sleep(50)
      const midScroll = await client.evaluate<{ anchorRight: number; pillLeft: number; anchorTop: number; pillTop: number }>(`(() => {
        const a = document.getElementById('normal-scroll-price').getBoundingClientRect();
        const host = document.querySelector('[data-cashmere-overlay]');
        const pill = Array.from(host.shadowRoot.querySelectorAll('.cm-pill')).find(p => p.textContent === '1h');
        const p = pill.getBoundingClientRect();
        return {
          anchorRight: Math.round(a.right),
          pillLeft: Math.round(p.left),
          anchorTop: Math.round(a.top),
          pillTop: Math.round(p.top),
        };
      })()`)
      expect(Math.abs(midScroll.pillLeft - (midScroll.anchorRight + 6))).toBeLessThanOrEqual(2)
      expect(Math.abs(midScroll.pillTop - midScroll.anchorTop)).toBeLessThanOrEqual(8)

      // 5. Scroll #normal-scroll-price UNDERNEATH the 64px opaque sticky header -> pill HIDES!
      await client.evaluate(`(() => {
        const a = document.getElementById('normal-scroll-price');
        const targetScroll = window.scrollY + a.getBoundingClientRect().top - 24;
        window.scrollTo(0, targetScroll);
      })()`)
      await Bun.sleep(60)
      const underHeader = await readPills()
      expect(underHeader['1h']?.visible).toBe(false)
      // Fixed bottom bar pill stays visible and pinned!
      expect(underHeader['5h']?.visible).toBe(true)

      // 6. Scroll far down so #normal-scroll-price is completely off top of viewport -> stays hidden (no edge sticking!)
      await client.evaluate(`window.scrollTo(0, 900)`)
      await Bun.sleep(60)
      const offTop = await readPills()
      expect(offTop['1h']?.visible).toBe(false)
      expect(offTop['4h']?.visible).toBe(false)

      // 7. Scroll back to top -> #normal-scroll-price reappears; then open opaque modal -> background pills hide, modal pill shows!
      await client.evaluate(`window.scrollTo(0, 0)`)
      await Bun.sleep(60)
      const backAtTop = await readPills()
      expect(backAtTop['1h']?.visible).toBe(true)

      await client.evaluate(`document.getElementById('modal').classList.add('open')`)
      await Bun.sleep(100)
      const modalOpen = await readPills()
      expect(modalOpen['4h 30m']?.visible).toBe(true) // inside modal
      expect(modalOpen['1h']?.visible).toBe(false) // occluded behind opaque modal backdrop!
    } finally {
      await dispose()
    }
  })

  test('automatically falls back cleanly when price element already has an author ::after pseudo-element', async () => {
    const { client, dispose } = await runPageScenario('/floating-stress', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      tightSpaceBehavior: 'hover',
      visualStyle: 'subtle',
      revision: 1,
    })

    try {
      const r = await client.evaluate<{
        cls: number
        authorAfterInlineAttr: string | null
        authorAfterHoverAttr: string | null
        authorAfterHoverCue: string | null
        authorAfterComputed: string
        floatingPills: string[]
      }>(`(() => {
        const el = document.getElementById('author-after-price');
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).map(p => p.textContent)
          : [];
        return {
          cls: globalThis.__cashmereCls,
          authorAfterInlineAttr: el?.getAttribute('data-cashmere-cost') ?? null,
          authorAfterHoverAttr: el?.getAttribute('data-cashmere-hover') ?? null,
          authorAfterHoverCue: el?.getAttribute('data-cashmere-hover-cue') ?? null,
          authorAfterComputed: getComputedStyle(el, '::after').content,
          floatingPills: pills,
        };
      })()`)

      expect(r.cls).toBe(0)
      // Must NOT set inline data-cashmere-cost (which would clobber site's ::after " ★")!
      expect(r.authorAfterInlineAttr).toBeNull()
      expect(r.authorAfterComputed).toContain('★')
      expect(r.authorAfterHoverAttr).toBe('5h 30m')
      expect(r.authorAfterHoverCue).toBe('true')
      expect(r.floatingPills).toEqual([])
    } finally {
      await dispose()
    }
  })

  test('inlines async & Shadow DOM BNPL sentence prices and guarantees floating badges never cover text across hover/floating/hide policies', async () => {
    // 1. Default Inline mode: static, post-paint async, AND open Shadow DOM BNPL prices ALL inline with CLS === 0!
    //    Unwrapped mid-sentence prose is cleanly skipped.
    const inlineRun = await runPageScenario(
      '/bnpl-inline',
      {
        effectiveWage: 25,
        homeCurrency: 'USD',
        enabled: true,
        displayMode: 'inline',
        tightSpaceBehavior: 'hover',
        visualStyle: 'subtle',
        revision: 1,
      },
      380
    )
    try {
      const r = await inlineRun.client.evaluate<{
        cls: number
        staticCost: string | null
        asyncCost: string | null
        shadowCost: string | null
        shadowAfterContent: string
        unwrappedCost: string | null
        unwrappedHover: string | null
        floatingPillCount: number
      }>(`(() => {
        const sr = document.getElementById('bnpl-shadow-host')?.shadowRoot;
        const shadowEl = sr?.getElementById('bnpl-shadow-price') ?? null;
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)').length
          : 0;
        return {
          cls: globalThis.__cashmereCls,
          staticCost: document.getElementById('bnpl-static-price')?.getAttribute('data-cashmere-cost') ?? null,
          asyncCost: document.getElementById('bnpl-async-price')?.getAttribute('data-cashmere-cost') ?? null,
          shadowCost: shadowEl?.getAttribute('data-cashmere-cost') ?? null,
          shadowAfterContent: shadowEl ? getComputedStyle(shadowEl, '::after').content : '',
          unwrappedCost: document.getElementById('unwrapped-prose')?.getAttribute('data-cashmere-cost') ?? null,
          unwrappedHover: document.getElementById('unwrapped-prose')?.getAttribute('data-cashmere-hover') ?? null,
          floatingPillCount: pills,
        };
      })()`)

      expect(r.cls).toBe(0)
      // $72.25 / $25/hr = 2.89h = 2h 53m — all three wrapped BNPL prices render inline!
      expect(r.staticCost).toBe('(2h 53m)')
      expect(r.asyncCost).toBe('(2h 53m)')
      expect(r.shadowCost).toBe('(2h 53m)')
      expect(r.shadowAfterContent).toContain('2h 53m')
      expect(r.floatingPillCount).toBe(0)
      // Unwrapped mid-sentence prose is cleanly skipped
      expect(r.unwrappedCost).toBeNull()
      expect(r.unwrappedHover).toBeNull()
    } finally {
      await inlineRun.dispose()
    }

    // 2. Floating mode + default tightSpaceBehavior: 'hover'
    //    Inline sentence price & dense paragraph NEVER cover "with Klarna"; they degrade to hover cue + tooltip!
    const floatHoverRun = await runPageScenario(
      '/bnpl-inline',
      {
        effectiveWage: 25,
        homeCurrency: 'USD',
        enabled: true,
        displayMode: 'floating',
        tightSpaceBehavior: 'hover',
        revision: 1,
      },
      380
    )
    try {
      const r = await floatHoverRun.client.evaluate<{
        visibleFloatingCount: number
        staticHover: string | null
        staticHoverCue: string | null
        denseHover: string | null
        denseHoverCue: string | null
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const visiblePills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).filter(p => getComputedStyle(p).display !== 'none').length
          : 0;
        return {
          visibleFloatingCount: visiblePills,
          staticHover: document.getElementById('bnpl-static-price')?.getAttribute('data-cashmere-hover') ?? null,
          staticHoverCue: document.getElementById('bnpl-static-price')?.getAttribute('data-cashmere-hover-cue') ?? null,
          denseHover: document.getElementById('dense-price')?.getAttribute('data-cashmere-hover') ?? null,
          denseHoverCue: document.getElementById('dense-price')?.getAttribute('data-cashmere-hover-cue') ?? null,
        };
      })()`)

      expect(r.visibleFloatingCount).toBe(0)
      expect(r.staticHover).toBe('2h 53m')
      expect(r.staticHoverCue).toBe('true')
      expect(r.denseHover).toBe('2h 53m')
      expect(r.denseHoverCue).toBe('true')

      // Hovering #bnpl-static-price reveals tooltip cleanly without covering Klarna logo or Apple Pay button
      const hoverReport = await floatHoverRun.client.evaluate<{
        tooltipVisible: boolean
        tooltipText: string
        overlapsKlarna: boolean
        overlapsApplePay: boolean
      }>(`(() => {
        const el = document.getElementById('bnpl-static-price');
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, composed: true }));
        const host = document.querySelector('[data-cashmere-overlay]');
        const tip = host.shadowRoot.querySelector('.cm-pill--hover');
        const tr = tip.getBoundingClientRect();
        const kr = document.getElementById('klarna-logo').getBoundingClientRect();
        const ar = document.getElementById('apple-pay').getBoundingClientRect();
        const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        return {
          tooltipVisible: tip.getAttribute('data-visible') === 'true' && getComputedStyle(tip).display !== 'none',
          tooltipText: tip.textContent || '',
          overlapsKlarna: overlap(tr, kr),
          overlapsApplePay: overlap(tr, ar),
        };
      })()`)
      expect(hoverReport.tooltipVisible).toBe(true)
      expect(hoverReport.tooltipText).toBe('2h 53m')
      expect(hoverReport.overlapsKlarna).toBe(false)
      expect(hoverReport.overlapsApplePay).toBe(false)
    } finally {
      await floatHoverRun.dispose()
    }

    // 3. Floating mode + tightSpaceBehavior: 'floating' ("Float in open space")
    //    Moves #bnpl-static-price badge into clear space above/below without touching Klarna or Apple Pay,
    //    while #dense-price (surrounded on all 4 sides) still never covers text and degrades to hover!
    const floatOpenRun = await runPageScenario(
      '/bnpl-inline',
      {
        effectiveWage: 25,
        homeCurrency: 'USD',
        enabled: true,
        displayMode: 'floating',
        tightSpaceBehavior: 'floating',
        revision: 1,
      },
      380
    )
    try {
      const r = await floatOpenRun.client.evaluate<{
        staticHasFloatingPill: boolean
        anyPillOverlapsKlarna: boolean
        anyPillOverlapsApplePay: boolean
        denseHover: string | null
        denseHoverCue: string | null
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const visiblePills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).filter(p => getComputedStyle(p).display !== 'none')
          : [];
        const kr = document.getElementById('klarna-logo').getBoundingClientRect();
        const ar = document.getElementById('apple-pay').getBoundingClientRect();
        const sr = document.getElementById('bnpl-static-price').getBoundingClientRect();
        const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const nearStatic = visiblePills.some((p) => {
          const r = p.getBoundingClientRect();
          return Math.abs((r.left + r.right) / 2 - (sr.left + sr.right) / 2) < 40 && Math.abs(r.top - sr.top) < 40;
        });
        return {
          staticHasFloatingPill: nearStatic,
          anyPillOverlapsKlarna: visiblePills.some((p) => overlap(p.getBoundingClientRect(), kr)),
          anyPillOverlapsApplePay: visiblePills.some((p) => overlap(p.getBoundingClientRect(), ar)),
          denseHover: document.getElementById('dense-price')?.getAttribute('data-cashmere-hover') ?? null,
          denseHoverCue: document.getElementById('dense-price')?.getAttribute('data-cashmere-hover-cue') ?? null,
        };
      })()`)

      expect(r.staticHasFloatingPill).toBe(true)
      expect(r.anyPillOverlapsKlarna).toBe(false)
      expect(r.anyPillOverlapsApplePay).toBe(false)
      expect(r.denseHover).toBe('2h 53m')
      expect(r.denseHoverCue).toBe('true')
    } finally {
      await floatOpenRun.dispose()
    }

    // 4. Floating mode + tightSpaceBehavior: 'hide' ("Show nothing")
    //    Crowded inline sentence & dense paragraph show nothing at all (no floating pill, no hover cue)!
    const floatHideRun = await runPageScenario(
      '/bnpl-inline',
      {
        effectiveWage: 25,
        homeCurrency: 'USD',
        enabled: true,
        displayMode: 'floating',
        tightSpaceBehavior: 'hide',
        revision: 1,
      },
      380
    )
    try {
      const r = await floatHideRun.client.evaluate<{
        visibleFloatingCount: number
        staticHover: string | null
        denseHover: string | null
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const visiblePills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).filter(p => getComputedStyle(p).display !== 'none').length
          : 0;
        return {
          visibleFloatingCount: visiblePills,
          staticHover: document.getElementById('bnpl-static-price')?.getAttribute('data-cashmere-hover') ?? null,
          denseHover: document.getElementById('dense-price')?.getAttribute('data-cashmere-hover') ?? null,
        };
      })()`)

      expect(r.visibleFloatingCount).toBe(0)
      expect(r.staticHover).toBeNull()
      expect(r.denseHover).toBeNull()
    } finally {
      await floatHideRun.dispose()
    }
  })

  test('handles superscript cents, spaced decimals, open Shadow DOM prices, contenteditable=false, closed <details>, and skips $10M / shipping-threshold promos on large DOMs with CLS === 0', async () => {
    const { client, dispose } = await runPageScenario(
      '/edge-cases',
      {
        effectiveWage: 30,
        homeCurrency: 'USD',
        enabled: true,
        displayMode: 'inline',
        visualStyle: 'subtle',
        convertForeignCurrencies: true,
        revision: 1,
      },
      350
    )

    try {
      const r = await client.evaluate<{
        cls: number
        supCost: string | null
        euSupCost: string | null
        spacedCost: string | null
        macroCost: string | null
        salaryCost: string | null
        promoCost: string | null
        perkCost: string | null
        editableFalseCost: string | null
        editableTrueCost: string | null
        detailsHiddenCost: string | null
        shadowInlineCost: string | null
        shadowAfterContent: string
      }>(`(() => {
        const sr = document.getElementById('shadow-host')?.shadowRoot;
        const shadowEl = sr?.getElementById('shadow-price') ?? null;
        return {
          cls: globalThis.__cashmereCls,
          supCost: document.getElementById('sup-price')?.getAttribute('data-cashmere-cost') ?? null,
          euSupCost: document.getElementById('eu-sup-price')?.getAttribute('data-cashmere-cost') ?? null,
          spacedCost: document.getElementById('spaced-decimal')?.getAttribute('data-cashmere-cost') ?? null,
          macroCost: document.getElementById('macro-skip')?.getAttribute('data-cashmere-cost') ?? null,
          salaryCost: document.getElementById('salary-skip')?.getAttribute('data-cashmere-cost') ?? null,
          promoCost: document.getElementById('promo-skip')?.getAttribute('data-cashmere-cost') ?? null,
          perkCost: document.getElementById('perk-keep')?.getAttribute('data-cashmere-cost') ?? null,
          editableFalseCost: document.getElementById('editable-false')?.getAttribute('data-cashmere-cost') ?? null,
          editableTrueCost: document.getElementById('editable-true')?.getAttribute('data-cashmere-cost') ?? null,
          detailsHiddenCost: document.getElementById('details-hidden-price')?.getAttribute('data-cashmere-cost') ?? null,
          shadowInlineCost: shadowEl?.getAttribute('data-cashmere-cost') ?? null,
          shadowAfterContent: shadowEl ? getComputedStyle(shadowEl, '::after').content : '',
        };
      })()`)

      expect(r.cls).toBe(0)
      // $29.99 at $30/hr = 60m = (1h), NOT $2,999 (100h)!
      expect(r.supCost).toBe('(1h)')
      // €1,299.99 / 0.92 = $1,413.03 / $30 = 47.1h -> (47h), NOT €129,999!
      expect(r.euSupCost).toBe('(47h)')
      // Spaced decimal "$ 45 . 00" = (1h 30m)
      expect(r.spacedCost).toBe('(1h 30m)')
      // Macro/salary/shipping promos skipped
      expect(r.macroCost).toBeNull()
      expect(r.salaryCost).toBeNull()
      expect(r.promoCost).toBeNull()
      // Real price with "Free delivery" perk preserved
      expect(r.perkCost).toBe('(1h)')
      // contenteditable="false" annotated, contenteditable="true" skipped, closed <details> skipped
      expect(r.editableFalseCost).toBe('(2h)')
      expect(r.editableTrueCost).toBeNull()
      expect(r.detailsHiddenCost).toBeNull()
      // Open Shadow DOM price ($75.00 = 2h 30m) now renders natively INLINE via adoptedStyleSheets!
      expect(r.shadowInlineCost).toBe('(2h 30m)')
      expect(r.shadowAfterContent).toContain('2h 30m')
    } finally {
      await dispose()
    }
  })

  test('adapts across SPA pushState route transitions and live settings storage updates cleanly', async () => {
    const { client, dispose } = await runPageScenario('/blog', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
      visualStyle: 'subtle',
      revision: 1,
    })

    try {
      // 1. Starts on /blog (non-shopping) -> completely asleep!
      const blogCount = await client.evaluate<number>(
        `document.querySelectorAll('[data-cashmere-cost],[data-cashmere-hover]').length`
      )
      expect(blogCount).toBe(0)

      // 2. SPA navigates via pushState to /pricing and swaps DOM with pricing card + CTA
      await client.evaluate(`(() => {
        history.pushState({}, '', '/pricing');
        document.title = 'Pricing — Acme';
        document.getElementById('heading').textContent = 'Plans & Pricing';
        document.getElementById('content').innerHTML = '<div><span id="spa-plan">$60/mo</span><button>Subscribe now</button></div>';
      })()`)
      await Bun.sleep(220)

      // Freshly inserted SPA route price lands inline pre-paint (CLS === 0!)
      const afterNav = await client.evaluate<{
        cls: number
        inlineCost: string | null
        floatingPills: string[]
      }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? Array.from(host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)')).map(p => p.textContent)
          : [];
        return {
          cls: globalThis.__cashmereCls,
          inlineCost: document.getElementById('spa-plan')?.getAttribute('data-cashmere-cost') ?? null,
          floatingPills: pills,
        };
      })()`)
      expect(afterNav.cls).toBe(0)
      expect(afterNav.inlineCost).toBe('(2h/mo)')
      expect(afterNav.floatingPills).toEqual([])

      // 3. Live Effective Wage update via chrome.storage.sync ($30 -> $60/hr, revision 2)
      //    User-initiated change updates the annotation live cleanly (2h/mo -> 1h/mo)!
      await client.evaluate(`chrome.storage.sync.set({
        cashmere_settings_v1: {
          effectiveWage: 60,
          homeCurrency: 'USD',
          enabled: true,
          displayMode: 'inline',
          visualStyle: 'subtle',
          revision: 2
        }
      })`)
      await Bun.sleep(150)

      const afterWageChange = await client.evaluate<{ inlineCost: string | null; pillCount: number }>(`(() => {
        const host = document.querySelector('[data-cashmere-overlay]');
        const pills = host && host.shadowRoot
          ? host.shadowRoot.querySelectorAll('.cm-pill:not(.cm-pill--hover)').length
          : 0;
        return {
          inlineCost: document.getElementById('spa-plan')?.getAttribute('data-cashmere-cost') ?? null,
          pillCount: pills,
        };
      })()`)
      expect(afterWageChange.inlineCost).toBe('(1h/mo)')
      expect(afterWageChange.pillCount).toBe(0)
    } finally {
      await dispose()
    }
  })

  test('verifies extension source/bundles make zero network calls and compiled popup completes onboarding, live wage editing without focus loss, and site status display', async () => {
    // 1. Offline audit across background worker, popup bundle, and zero remote HTTP URLs in content bundle
    for (const bundlePath of [WORKER_BUNDLE_PATH, POPUP_JS_PATH]) {
      const code = await Bun.file(bundlePath).text()
      expect(code).not.toMatch(/\bfetch\s*\(/)
      expect(code).not.toMatch(/\bXMLHttpRequest\b/)
      expect(code).not.toMatch(/\bWebSocket\b/)
      expect(code).not.toMatch(/\bsendBeacon\b/)
    }
    const contentCode = await Bun.file(CONTENT_BUNDLE_PATH).text()
    expect(contentCode).not.toMatch(/\bXMLHttpRequest\b/)
    expect(contentCode).not.toMatch(/\bWebSocket\b/)
    expect(contentCode).not.toMatch(/\bsendBeacon\b/)
    expect(contentCode).not.toMatch(/https?:\/\/(?!www\.w3\.org|schema\.org)/i)

    // 2. Render the real compiled popup in headless Chromium
    const targetRes = await fetch(`${cdpBaseUrl}/json/new?about:blank`, { method: 'PUT' })
    const target = (await targetRes.json()) as { id: string; webSocketDebuggerUrl: string }
    const client = await CdpClient.connect(target.webSocketDebuggerUrl)
    try {
      await client.send('Page.enable')
      await client.send('Runtime.enable')
      await client.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          const store = {};
          const listeners = [];
          const area = {
            get(key, cb) {
              const out = typeof key === 'string' ? (key in store ? { [key]: store[key] } : {}) : { ...store };
              if (cb) cb(out);
              return Promise.resolve(out);
            },
            set(items, cb) {
              const changes = {};
              for (const [k, v] of Object.entries(items)) {
                changes[k] = { oldValue: store[k], newValue: v };
                store[k] = v;
              }
              if (cb) cb();
              for (const fn of listeners) fn(changes, 'sync');
              return Promise.resolve();
            }
          };
          globalThis.__popupErrors = [];
          window.addEventListener('error', (e) => globalThis.__popupErrors.push(String(e.message)));
          window.addEventListener('unhandledrejection', (e) => globalThis.__popupErrors.push(String(e.reason)));
          globalThis.chrome = {
            storage: {
              sync: area,
              local: area,
              onChanged: {
                addListener(fn) { listeners.push(fn); },
                removeListener(fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }
              }
            },
            action: {
              setBadgeText() { return Promise.resolve(); },
              setBadgeBackgroundColor() { return Promise.resolve(); },
              setBadgeTextColor() { return Promise.resolve(); },
              setTitle() { return Promise.resolve(); }
            },
            tabs: {
              query(_q, cb) {
                const res = [{ id: 1, url: 'https://www.amazon.com/dp/B001' }];
                if (cb) cb(res);
                return Promise.resolve(res);
              },
              sendMessage(_id, _msg, cb) {
                const res = { autoDetectedCommerce: true, annotatedCount: 7 };
                if (cb) cb(res);
                return Promise.resolve(res);
              }
            }
          };
        })();`,
      })

      await client.send('Page.navigate', { url: `${server.url.origin}/action/index.html` })
      for (let i = 0; i < 40; i++) {
        const ready = await client.evaluate<boolean>(`Boolean(document.getElementById('setup-form'))`)
        if (ready) break
        await Bun.sleep(40)
      }

      // Onboarding renders and accepts Effective Wage
      const onboardingState = await client.evaluate<{ hasForm: boolean; text: string }>(`({
        hasForm: Boolean(document.getElementById('setup-form')),
        text: document.body.textContent || ''
      })`)
      expect(onboardingState.hasForm).toBe(true)
      expect(onboardingState.text).toContain('Asleep until configured')

      await client.evaluate(`(() => {
        const input = document.getElementById('wage-input');
        input.value = '30';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('setup-form').requestSubmit();
      })()`)
      await Bun.sleep(120)

      // Transitions to Overview showing amazon.com + live price count!
      const overview = await client.evaluate<{ text: string; wageVal: string; previewText: string }>(`({
        text: document.body.textContent || '',
        wageVal: document.getElementById('quick-wage')?.value || '',
        previewText: document.getElementById('overview-preview')?.textContent || '',
      })`)
      expect(overview.text).toContain('amazon.com')
      expect(overview.text).toContain('Shopping page · 7 prices')
      expect(overview.wageVal).toBe('30')
      expect(overview.previewText).toContain('(1h)')

      // Live wage editing updates preview & persists after debounce WITHOUT stealing focus!
      await client.evaluate(`(() => {
        const input = document.getElementById('quick-wage');
        input.focus();
        input.value = '60';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`)
      await Bun.sleep(450)

      const afterEdit = await client.evaluate<{
        stillFocused: boolean
        previewText: string
        errors: string[]
      }>(`({
        stillFocused: document.activeElement?.id === 'quick-wage',
        previewText: document.getElementById('overview-preview')?.textContent || '',
        errors: globalThis.__popupErrors,
      })`)
      expect(afterEdit.stillFocused).toBe(true)
      expect(afterEdit.previewText).toContain('(30m)')
      expect(afterEdit.errors).toEqual([])

      // Settings tab exposes Tight or crowded spaces selector with sensible 'hover' default
      await client.evaluate(`document.getElementById('tab-settings').click()`)
      await Bun.sleep(60)
      const settingsReport = await client.evaluate<{
        tightVal: string | null
        labelText: string
      }>(`(() => ({
        tightVal: document.getElementById('tight-space-behavior')?.value ?? null,
        labelText: document.querySelector('label[for="tight-space-behavior"]')?.textContent ?? '',
      }))()`)
      expect(settingsReport.tightVal).toBe('hover')
      expect(settingsReport.labelText).toBe('Tight or crowded spaces')

      // Switching Display Mode to 'floating' updates context-aware label, and 'hover' hides it
      await client.evaluate(`(() => {
        const dm = document.getElementById('display-mode');
        dm.value = 'floating';
        dm.dispatchEvent(new Event('change', { bubbles: true }));
      })()`)
      await Bun.sleep(60)
      const floatingLabel = await client.evaluate<string>(
        `document.querySelector('label[for="tight-space-behavior"]')?.textContent ?? ''`
      )
      expect(floatingLabel).toBe('When a badge would cover text')

      await client.evaluate(`(() => {
        const dm = document.getElementById('display-mode');
        dm.value = 'hover';
        dm.dispatchEvent(new Event('change', { bubbles: true }));
      })()`)
      await Bun.sleep(60)
      const hiddenInHoverMode = await client.evaluate<boolean>(
        `document.getElementById('tight-space-behavior') === null`
      )
      expect(hiddenInHoverMode).toBe(true)
    } finally {
      client.close()
      await fetch(`${cdpBaseUrl}/json/close/${target.id}`).catch(() => {})
    }
  })

  test('supports full keyboard-only navigation, focus preservation, ARIA tablist/tabpanel, accessible labels, and :focus-visible rings across all popup screens', async () => {
    const targetRes = await fetch(`${cdpBaseUrl}/json/new?about:blank`, { method: 'PUT' })
    const target = (await targetRes.json()) as { id: string; webSocketDebuggerUrl: string }
    const client = await CdpClient.connect(target.webSocketDebuggerUrl)

    const pressKey = async (key: string, code: string, keyCode: number, shift = false) => {
      const modifiers = shift ? 8 : 0
      await client.send('Input.dispatchKeyEvent', {
        type: 'rawKeyDown',
        key,
        code,
        windowsVirtualKeyCode: keyCode,
        nativeVirtualKeyCode: keyCode,
        modifiers,
      })
      if (key === 'Enter') {
        await client.send('Input.dispatchKeyEvent', {
          type: 'char',
          text: '\r',
          unmodifiedText: '\r',
          key,
          code,
          windowsVirtualKeyCode: keyCode,
          modifiers,
        })
      }
      await client.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code,
        windowsVirtualKeyCode: keyCode,
        nativeVirtualKeyCode: keyCode,
        modifiers,
      })
    }

    const inspectFocused = () =>
      client.evaluate<{
        tag: string
        id: string
        role: string
        accessibleName: string
        focusVisible: boolean
        outlineStyle: string
        outlineWidth: string
        ariaSelected: string | null
        ariaControls: string | null
        ariaExpanded: string | null
        tabIndex: number
        override: string | null
      }>(`(() => {
        const el = document.activeElement;
        const st = getComputedStyle(el);
        let accessibleName = (el.getAttribute('aria-label') || '').trim();
        if (!accessibleName && el.id) {
          accessibleName = (document.querySelector('label[for="' + el.id + '"]')?.textContent || '').trim();
        }
        if (!accessibleName) {
          accessibleName = (el.closest('label')?.textContent || '').trim();
        }
        if (!accessibleName && (el.tagName === 'BUTTON' || el.tagName === 'A')) {
          accessibleName = (el.textContent || '').trim();
        }
        return {
          tag: el.tagName,
          id: el.id || '',
          role: el.getAttribute('role') || '',
          accessibleName,
          focusVisible: el.matches(':focus-visible'),
          outlineStyle: st.outlineStyle,
          outlineWidth: st.outlineWidth,
          ariaSelected: el.getAttribute('aria-selected'),
          ariaControls: el.getAttribute('aria-controls'),
          ariaExpanded: el.getAttribute('aria-expanded'),
          tabIndex: el.tabIndex,
          override: el.dataset?.override ?? null,
        };
      })()`)

    try {
      await client.send('Page.enable')
      await client.send('Runtime.enable')
      await client.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: 'light' }],
      })
      await client.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          const store = {};
          const listeners = [];
          const area = {
            get(key, cb) {
              const out = typeof key === 'string' ? (key in store ? { [key]: store[key] } : {}) : { ...store };
              if (cb) cb(out);
              return Promise.resolve(out);
            },
            set(items, cb) {
              const changes = {};
              for (const [k, v] of Object.entries(items)) {
                changes[k] = { oldValue: store[k], newValue: v };
                store[k] = v;
              }
              if (cb) cb();
              for (const fn of listeners) fn(changes, 'sync');
              return Promise.resolve();
            }
          };
          globalThis.chrome = {
            storage: {
              sync: area,
              local: area,
              onChanged: {
                addListener(fn) { listeners.push(fn); },
                removeListener(fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }
              }
            },
            action: {
              setBadgeText() { return Promise.resolve(); },
              setBadgeBackgroundColor() { return Promise.resolve(); },
              setBadgeTextColor() { return Promise.resolve(); },
              setTitle() { return Promise.resolve(); }
            },
            tabs: {
              query(_q, cb) {
                const res = [{ id: 1, url: 'https://www.amazon.com/dp/B001' }];
                if (cb) cb(res);
                return Promise.resolve(res);
              },
              sendMessage(_id, _msg, cb) {
                const res = { autoDetectedCommerce: true, annotatedCount: 5 };
                if (cb) cb(res);
                return Promise.resolve(res);
              }
            }
          };
        })();`,
      })

      await client.send('Page.navigate', { url: `${server.url.origin}/action/index.html` })
      for (let i = 0; i < 40; i++) {
        if (await client.evaluate<boolean>(`Boolean(document.getElementById('setup-form'))`)) break
        await Bun.sleep(40)
      }

      // 1. Onboarding: Tab through every control, toggle Preview without losing focus, submit via keyboard
      const onboardingIds: string[] = []
      for (let i = 0; i < 5; i++) {
        await pressKey('Tab', 'Tab', 9)
        const f = await inspectFocused()
        expect(f.accessibleName.length).toBeGreaterThan(0)
        expect(f.focusVisible).toBe(true)
        expect(f.outlineStyle).toBe('solid')
        expect(f.outlineWidth).toBe('2px')
        onboardingIds.push(f.id)
      }
      expect(onboardingIds).toEqual([
        'wage-input',
        'currency-select',
        'setup-submit-btn',
        'copy-prompt-btn',
        'toggle-prompt-btn',
      ])

      // Press Enter on Preview button -> expands preview AND preserves focus on #toggle-prompt-btn
      await pressKey('Enter', 'Enter', 13)
      await Bun.sleep(40)
      const afterPreview = await inspectFocused()
      expect(afterPreview.id).toBe('toggle-prompt-btn')
      expect(afterPreview.ariaExpanded).toBe('true')
      expect(afterPreview.focusVisible).toBe(true)

      // Shift+Tab back to wage-input, type 25, press Enter to submit onboarding form
      for (let i = 0; i < 4; i++) await pressKey('Tab', 'Tab', 9, true)
      expect((await inspectFocused()).id).toBe('wage-input')
      await client.send('Input.insertText', { text: '25' })
      await pressKey('Enter', 'Enter', 13)
      await Bun.sleep(100)

      // 2. Overview: focus lands cleanly on #tab-overview (never dropped to BODY!)
      const afterSubmit = await inspectFocused()
      expect(afterSubmit.id).toBe('tab-overview')
      expect(afterSubmit.role).toBe('tab')
      expect(afterSubmit.ariaSelected).toBe('true')
      expect(afterSubmit.ariaControls).toBe('panel-overview')

      // ArrowRight switches to Settings with roving tabindex and proper tabpanel ARIA
      await pressKey('ArrowRight', 'ArrowRight', 39)
      await Bun.sleep(40)
      const afterArrowRight = await inspectFocused()
      expect(afterArrowRight.id).toBe('tab-settings')
      expect(afterArrowRight.ariaSelected).toBe('true')
      expect(afterArrowRight.ariaControls).toBe('panel-settings')

      const tabA11y = await client.evaluate<{
        tablistLabel: string | null
        overviewTabIndex: number
        settingsTabIndex: number
        panelLabelledBy: string | null
        mainAriaLive: string | null
      }>(`({
        tablistLabel: document.querySelector('[role="tablist"]')?.getAttribute('aria-label') ?? null,
        overviewTabIndex: document.getElementById('tab-overview')?.tabIndex ?? -99,
        settingsTabIndex: document.getElementById('tab-settings')?.tabIndex ?? -99,
        panelLabelledBy: document.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby') ?? null,
        mainAriaLive: document.getElementById('app')?.getAttribute('aria-live') ?? null,
      })`)
      expect(tabA11y).toEqual({
        tablistLabel: 'Cashmere sections',
        overviewTabIndex: -1,
        settingsTabIndex: 0,
        panelLabelledBy: 'tab-settings',
        mainAriaLive: null,
      })

      // ArrowLeft returns to Overview with focus preserved
      await pressKey('ArrowLeft', 'ArrowLeft', 37)
      await Bun.sleep(40)
      expect((await inspectFocused()).id).toBe('tab-overview')

      // Shift+Tab to #global-enabled, toggle off & back on via Space -> focus stays even past 140ms refresh!
      await pressKey('Tab', 'Tab', 9, true)
      expect((await inspectFocused()).id).toBe('global-enabled')
      await pressKey(' ', 'Space', 32)
      await Bun.sleep(220)
      expect((await inspectFocused()).id).toBe('global-enabled')
      expect(await client.evaluate<boolean>(`document.getElementById('global-enabled').checked`)).toBe(false)
      await pressKey(' ', 'Space', 32)
      await Bun.sleep(220)
      expect((await inspectFocused()).id).toBe('global-enabled')
      expect(await client.evaluate<boolean>(`document.getElementById('global-enabled').checked`)).toBe(true)

      // Tab past tab-overview (tab-settings is skipped via roving tabindex!) into Site Override Always On
      await pressKey('Tab', 'Tab', 9) // tab-overview
      expect((await inspectFocused()).id).toBe('tab-overview')
      await pressKey('Tab', 'Tab', 9) // Off
      expect((await inspectFocused()).override).toBe('force_off')
      await pressKey('Tab', 'Tab', 9) // Auto
      expect((await inspectFocused()).override).toBe('auto')
      await pressKey('Tab', 'Tab', 9) // Always On
      expect((await inspectFocused()).override).toBe('force_on')
      await pressKey('Enter', 'Enter', 13)
      await Bun.sleep(220)
      expect((await inspectFocused()).override).toBe('force_on')

      // Switch to Settings via End key on tablist and verify every control has an accessible name + preserves focus
      await client.evaluate(`document.getElementById('tab-overview').focus()`)
      await pressKey('End', 'End', 35)
      await Bun.sleep(40)
      expect((await inspectFocused()).id).toBe('tab-settings')

      const settingsControls: Array<{ id: string; name: string }> = []
      for (let i = 0; i < 9; i++) {
        await pressKey('Tab', 'Tab', 9)
        const f = await inspectFocused()
        expect(f.accessibleName.length).toBeGreaterThan(0)
        expect(f.focusVisible).toBe(true)
        expect(f.outlineStyle).toBe('solid')
        expect(f.outlineWidth).toBe('2px')
        settingsControls.push({ id: f.id, name: f.accessibleName })
      }
      expect(settingsControls.map((c) => c.id)).toEqual([
        'display-mode',
        'tight-space-behavior',
        'visual-style',
        'time-format',
        'use-workdays',
        'show-sub-minute',
        'min-threshold',
        'convert-foreign',
        '',
      ])
      expect(settingsControls[8]?.name).toBe('Reset Site Override for amazon.com')

      // Press Enter on the last Saved Site Override Reset button -> moves focus cleanly to #convert-foreign
      await pressKey('Enter', 'Enter', 13)
      await Bun.sleep(100)
      expect((await inspectFocused()).id).toBe('convert-foreign')

      // Toggle #use-workdays with Space -> checkbox toggles AND focus stays on #use-workdays
      await client.evaluate(`document.getElementById('use-workdays').focus()`)
      await pressKey(' ', 'Space', 32)
      await Bun.sleep(60)
      expect((await inspectFocused()).id).toBe('use-workdays')
      expect(await client.evaluate<boolean>(`document.getElementById('use-workdays').checked`)).toBe(true)
      expect(await client.evaluate<boolean>(`Boolean(document.getElementById('hours-per-workday'))`)).toBe(true)
    } finally {
      client.close()
      await fetch(`${cdpBaseUrl}/json/close/${target.id}`).catch(() => {})
    }
  })

  test('updates open hover tooltip text on live wage change and closes tooltip when anchor leaves hover mode', async () => {
    const { client, dispose } = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'hover',
      tightSpaceBehavior: 'hover',
      visualStyle: 'subtle',
      revision: 1,
    })

    try {
      // Hover #std-price ($29.99 at $30/hr = 1h)
      const before = await client.evaluate<{ visible: boolean; text: string }>(`(() => {
        const el = document.getElementById('std-price');
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, composed: true }));
        const tip = document.querySelector('[data-cashmere-overlay]').shadowRoot.querySelector('.cm-pill--hover');
        return {
          visible: tip.getAttribute('data-visible') === 'true' && getComputedStyle(tip).display !== 'none',
          text: tip.textContent || '',
        };
      })()`)
      expect(before.visible).toBe(true)
      expect(before.text).toBe('1h')

      // Live wage update ($30 -> $60/hr): open hover tooltip MUST update live from 1h -> 30m!
      await client.evaluate(`chrome.storage.sync.set({
        cashmere_settings_v1: {
          effectiveWage: 60,
          homeCurrency: 'USD',
          enabled: true,
          displayMode: 'hover',
          tightSpaceBehavior: 'hover',
          visualStyle: 'subtle',
          revision: 2,
        }
      })`)
      await Bun.sleep(150)

      const afterWage = await client.evaluate<{ visible: boolean; text: string }>(`(() => {
        const tip = document.querySelector('[data-cashmere-overlay]').shadowRoot.querySelector('.cm-pill--hover');
        return {
          visible: tip.getAttribute('data-visible') === 'true' && getComputedStyle(tip).display !== 'none',
          text: tip.textContent || '',
        };
      })()`)
      expect(afterWage.visible).toBe(true)
      expect(afterWage.text).toBe('30m')

      // Switch to inline mode while #cramped-price STILL remains a hover target on the page:
      // #std-price transitions to inline, so its open hover tooltip MUST close cleanly!
      await client.evaluate(`chrome.storage.sync.set({
        cashmere_settings_v1: {
          effectiveWage: 60,
          homeCurrency: 'USD',
          enabled: true,
          displayMode: 'inline',
          tightSpaceBehavior: 'hover',
          visualStyle: 'subtle',
          revision: 3,
        }
      })`)
      await Bun.sleep(150)

      const afterSwitch = await client.evaluate<{
        tipVisible: boolean
        stdInline: string | null
        crampedStillHover: string | null
      }>(`(() => {
        const tip = document.querySelector('[data-cashmere-overlay]').shadowRoot.querySelector('.cm-pill--hover');
        return {
          tipVisible: tip.getAttribute('data-visible') === 'true' && getComputedStyle(tip).display !== 'none',
          stdInline: document.getElementById('std-price')?.getAttribute('data-cashmere-cost') ?? null,
          crampedStillHover: document.getElementById('cramped-price')?.getAttribute('data-cashmere-hover') ?? null,
        };
      })()`)
      expect(afterSwitch.stdInline).toBe('(30m)')
      expect(afterSwitch.crampedStillHover).toBe('20m')
      expect(afterSwitch.tipVisible).toBe(false)
    } finally {
      await dispose()
    }
  })
})
