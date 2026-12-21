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

  test('annotates shopping prices pre-paint with CLS === 0, skips was/per-unit/zero, and falls back to floating in cramped containers', async () => {
    const { client, dispose } = await runPageScenario('/shop/product', {
      effectiveWage: 30,
      homeCurrency: 'USD',
      enabled: true,
      displayMode: 'inline',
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
      // Cramped container fell back to out-of-flow floating pill (not inline!)
      expect(report.crampedInlineCost).toBeNull()
      expect(report.floatingPills).toContain('40m')
    } finally {
      await dispose()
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

  test('falls back to out-of-flow floating pill for post-paint SPA insertions with CLS === 0', async () => {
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
      expect(report.lateInline).toBeNull()
      expect(report.floatingPills).toContain('2h')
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
})
