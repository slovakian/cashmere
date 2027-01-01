import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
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
const DIST_DIR = resolve(import.meta.dir, '../dist')

const describeBrowser =
  CHROMIUM_BIN && existsSync(resolve(DIST_DIR, 'index.html')) ? describe : describe.skip

describeBrowser('Cashmere website live Chromium E2E (including GitHub Pages subpath)', () => {
  let server: ReturnType<typeof Bun.serve>
  let browserProc: ReturnType<typeof Bun.spawn>
  let profileDir: string
  let cdpPort: number
  const notFoundPaths: string[] = []
  const requestedPaths: string[] = []

  beforeAll(async () => {
    // Serve under /cashmere/ to mirror GitHub Pages project subpath hosting
    server = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      fetch(req) {
        const pathname = new URL(req.url).pathname
        requestedPaths.push(pathname)
        const stripped = pathname.replace(/^\/cashmere\/?/, '').replace(/^\/+/, '')
        let filePath = resolve(DIST_DIR, stripped || 'index.html')
        if (existsSync(filePath) && statSync(filePath).isDirectory()) {
          filePath = resolve(filePath, 'index.html')
        }
        if (!existsSync(filePath)) {
          notFoundPaths.push(pathname)
          return new Response('Not found', { status: 404 })
        }
        return new Response(Bun.file(filePath))
      },
    })

    profileDir = mkdtempSync(join(tmpdir(), 'cashmere-web-cdp-'))
    cdpPort = 19555 + Math.floor(Math.random() * 500)

    browserProc = Bun.spawn(
      [
        CHROMIUM_BIN!,
        '--headless=new',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        `--user-data-dir=${profileDir}`,
        `--remote-debugging-port=${cdpPort}`,
        'about:blank',
      ],
      { stdout: 'ignore', stderr: 'ignore' }
    )

    let ready = false
    for (let i = 0; i < 40; i++) {
      try {
        if ((await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).ok) {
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

  test('renders home and privacy pages under /cashmere/ with CLS === 0, zero errors, and working interactive demo', async () => {
    const target = (await (
      await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: 'PUT' })
    ).json()) as { id: string; webSocketDebuggerUrl: string }

    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise<void>((res, rej) => {
      ws.onopen = () => res()
      ws.onerror = () => rej(new Error('WS failed'))
    })

    let nextId = 1
    const pending = new Map<number, (v: unknown) => void>()
    const errors: string[] = []

    ws.onmessage = (e) => {
      const msg = JSON.parse(String(e.data)) as {
        id?: number
        method?: string
        params?: { exceptionDetails?: { text?: string } }
        result?: unknown
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params?.exceptionDetails?.text ?? 'Unknown runtime exception')
      }
      if (msg.id !== undefined) {
        const resolveFn = pending.get(msg.id)
        if (resolveFn) {
          pending.delete(msg.id)
          resolveFn(msg.result)
        }
      }
    }

    const send = <T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}) =>
      new Promise<T>((res) => {
        const id = nextId++
        pending.set(id, res as (v: unknown) => void)
        ws.send(JSON.stringify({ id, method, params }))
      })

    try {
      await send('Page.enable')
      await send('Runtime.enable')
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          globalThis.__webCls = 0;
          try {
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                if (!entry.hadRecentInput) globalThis.__webCls += entry.value;
              }
            }).observe({ type: 'layout-shift', buffered: true });
          } catch {}
        `,
      })

      const navigate = async (url: string) => {
        for (let attempt = 0; attempt < 5; attempt++) {
          const nav = await send<{ errorText?: string }>('Page.navigate', { url })
          if (!nav.errorText) return
          await Bun.sleep(100)
        }
        throw new Error(`Failed to navigate to ${url}`)
      }

      await navigate(`${server.url.origin}/cashmere/`)

      for (let i = 0; i < 40; i++) {
        const res = await send<{ result?: { value?: boolean } }>('Runtime.evaluate', {
          expression: `document.readyState === 'complete' && Boolean(document.getElementById('demo-wage'))`,
          returnByValue: true,
        })
        if (res.result?.value) break
        await Bun.sleep(50)
      }
      await Bun.sleep(150)

      const audit = await send<{
        result?: {
          value?: {
            cls: number
            initialLaptop: string
            updatedLaptop: string
            workdaysLaptop: string
            pillStyle: string
            unlabeledInputs: number
            h1Count: number
          }
        }
      }>('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => {
          const initialLaptop = document.querySelector('[data-demo-cost="laptop"]').textContent;

          const wage = document.getElementById('demo-wage');
          wage.value = '50';
          wage.dispatchEvent(new Event('input', { bubbles: true }));
          const updatedLaptop = document.querySelector('[data-demo-cost="laptop"]').textContent;

          const workdays = document.getElementById('demo-workdays');
          workdays.checked = true;
          workdays.dispatchEvent(new Event('change', { bubbles: true }));
          const workdaysLaptop = document.querySelector('[data-demo-cost="laptop"]').textContent;

          const styleSel = document.getElementById('demo-style');
          styleSel.value = 'pill';
          styleSel.dispatchEvent(new Event('change', { bubbles: true }));
          const pillStyle = document.querySelector('[data-demo-cost="laptop"]').dataset.style;

          const controls = Array.from(document.querySelectorAll('input, select'));
          const unlabeledInputs = controls.filter(el => {
            if (el.getAttribute('aria-label')) return false;
            if (el.id && document.querySelector('label[for="' + el.id + '"]')) return false;
            return !el.closest('label');
          }).length;

          return {
            cls: globalThis.__webCls,
            initialLaptop,
            updatedLaptop,
            workdaysLaptop,
            pillStyle,
            unlabeledInputs,
            h1Count: document.querySelectorAll('h1').length,
          };
        })()`,
      })

      const val = audit.result!.value!
      expect(errors).toEqual([])
      expect(val.cls).toBe(0)
      expect(val.initialLaptop).toBe('(48h)')
      expect(val.updatedLaptop).toBe('(24h)')
      expect(val.workdaysLaptop).toBe('(3 workdays)')
      expect(val.pillStyle).toBe('pill')
      expect(val.unlabeledInputs).toBe(0)
      expect(val.h1Count).toBe(1)

      // Verify the relative Privacy Policy link resolves under /cashmere/privacy/ and navigate to it
      const privacyHrefRes = await send<{ result?: { value?: string } }>('Runtime.evaluate', {
        returnByValue: true,
        expression: `document.querySelector('a[href="./privacy/"]')?.href ?? ''`,
      })
      const privacyUrl = privacyHrefRes.result?.value ?? ''
      expect(privacyUrl).toBe(`${server.url.origin}/cashmere/privacy/`)

      await navigate(privacyUrl)
      for (let i = 0; i < 60; i++) {
        const res = await send<{ result?: { value?: boolean } }>('Runtime.evaluate', {
          expression: `document.readyState === 'complete' && Boolean(document.getElementById('policy-heading'))`,
          returnByValue: true,
        })
        if (res.result?.value) break
        await Bun.sleep(50)
      }
      await Bun.sleep(100)

      const privacyAudit = await send<{
        result?: { value?: { href: string; title: string; h1: string; cls: number } }
      }>('Runtime.evaluate', {
        returnByValue: true,
        expression: `({
          href: location.href,
          title: document.title,
          h1: document.getElementById('policy-heading')?.textContent ?? '',
          cls: globalThis.__webCls,
        })`,
      })

      expect(errors).toEqual([])
      expect(notFoundPaths).toEqual([])
      expect(requestedPaths).toContain('/cashmere/privacy/')
      expect(privacyAudit.result!.value!.href).toEndWith('/cashmere/privacy/')
      expect(privacyAudit.result!.value!.title).toBe('Privacy Policy — Cashmere')
      expect(privacyAudit.result!.value!.h1).toBe('Cashmere Privacy Policy')
      expect(privacyAudit.result!.value!.cls).toBe(0)

      // Full keyboard-only accessibility verification across both Home and Privacy pages
      const pressKey = async (key: string, code: string, keyCode: number) => {
        await send('Input.dispatchKeyEvent', {
          type: 'rawKeyDown',
          key,
          code,
          windowsVirtualKeyCode: keyCode,
          nativeVirtualKeyCode: keyCode,
        })
        if (key === 'Enter') {
          await send('Input.dispatchKeyEvent', {
            type: 'char',
            text: '\r',
            unmodifiedText: '\r',
            key,
            code,
            windowsVirtualKeyCode: keyCode,
          })
        }
        await send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key,
          code,
          windowsVirtualKeyCode: keyCode,
          nativeVirtualKeyCode: keyCode,
        })
      }

      const inspectActive = async () => {
        const res = await send<{
          result?: {
            value?: {
              tag: string
              id: string
              text: string
              focusVisible: boolean
              outlineStyle: string
              outlineWidth: string
              inViewport: boolean
              href: string
            }
          }
        }>('Runtime.evaluate', {
          returnByValue: true,
          expression: `(() => {
            const el = document.activeElement;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return {
              tag: el.tagName,
              id: el.id || '',
              text: (el.textContent || '').trim(),
              focusVisible: el.matches(':focus-visible'),
              outlineStyle: st.outlineStyle,
              outlineWidth: st.outlineWidth,
              inViewport: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight,
              href: el.getAttribute('href') || '',
            };
          })()`,
        })
        return res.result!.value!
      }

      // Privacy page: first Tab stop is visible Skip to main content link with 2px solid focus ring
      await pressKey('Tab', 'Tab', 9)
      const privacySkip = await inspectActive()
      expect(privacySkip.text).toBe('Skip to main content')
      expect(privacySkip.href).toBe('#main-content')
      expect(privacySkip.focusVisible).toBe(true)
      expect(privacySkip.outlineStyle).toBe('solid')
      expect(privacySkip.outlineWidth).toBe('2px')
      expect(privacySkip.inViewport).toBe(true)

      // Navigate back to Home and verify skip link, full Tab walk, demo toggles, and Copy button via keyboard only
      await navigate(`${server.url.origin}/cashmere/`)
      for (let i = 0; i < 40; i++) {
        const res = await send<{ result?: { value?: boolean } }>('Runtime.evaluate', {
          expression: `document.readyState === 'complete' && Boolean(document.getElementById('demo-wage'))`,
          returnByValue: true,
        })
        if (res.result?.value) break
        await Bun.sleep(50)
      }

      await pressKey('Tab', 'Tab', 9)
      const homeSkip = await inspectActive()
      expect(homeSkip.text).toBe('Skip to main content')
      expect(homeSkip.focusVisible).toBe(true)
      expect(homeSkip.outlineStyle).toBe('solid')
      expect(homeSkip.outlineWidth).toBe('2px')
      expect(homeSkip.inViewport).toBe(true)

      // Activate skip link via Enter -> next Tab skips header nav directly to "Install for Chrome"
      await pressKey('Enter', 'Enter', 13)
      await Bun.sleep(40)
      await pressKey('Tab', 'Tab', 9)
      const afterSkip = await inspectActive()
      expect(afterSkip.text).toBe('Install for Chrome')
      expect(afterSkip.focusVisible).toBe(true)
      expect(afterSkip.outlineWidth).toBe('2px')

      // Tab through hero CTAs, all 5 demo controls, Copy Wage Prompt, and verify every stop has 2px solid focus ring
      const visitedIds: string[] = []
      for (let i = 0; i < 8; i++) {
        await pressKey('Tab', 'Tab', 9)
        const cur = await inspectActive()
        expect(cur.focusVisible).toBe(true)
        expect(cur.outlineStyle).toBe('solid')
        expect(cur.outlineWidth).toBe('2px')
        expect(cur.inViewport).toBe(true)
        if (cur.id) visitedIds.push(cur.id)
      }
      expect(visitedIds).toEqual([
        'demo-wage',
        'demo-currency',
        'demo-style',
        'demo-format',
        'demo-workdays',
        'copy-wage-prompt',
      ])

      // Press Enter on Copy Wage Prompt -> focus preserved & polite status updates
      await pressKey('Enter', 'Enter', 13)
      await Bun.sleep(60)
      const afterCopy = await send<{
        result?: { value?: { activeId: string; status: string; label: string } }
      }>('Runtime.evaluate', {
        returnByValue: true,
        expression: `({
          activeId: document.activeElement?.id ?? '',
          status: document.getElementById('copy-status')?.textContent ?? '',
          label: document.getElementById('copy-wage-prompt')?.textContent ?? '',
        })`,
      })
      expect(afterCopy.result!.value).toEqual({
        activeId: 'copy-wage-prompt',
        status: 'Copied to clipboard',
        label: 'Copied!',
      })

      // Toggle #demo-workdays via Space -> updates laptop Time Cost to (6 workdays) while keeping focus
      await send('Runtime.evaluate', { expression: `document.getElementById('demo-workdays').focus()` })
      await pressKey(' ', 'Space', 32)
      await Bun.sleep(40)
      const afterWorkdays = await send<{
        result?: { value?: { activeId: string; checked: boolean; laptop: string } }
      }>('Runtime.evaluate', {
        returnByValue: true,
        expression: `({
          activeId: document.activeElement?.id ?? '',
          checked: document.getElementById('demo-workdays').checked,
          laptop: document.querySelector('[data-demo-cost="laptop"]')?.textContent ?? '',
        })`,
      })
      expect(afterWorkdays.result!.value).toEqual({
        activeId: 'demo-workdays',
        checked: true,
        laptop: '(6 workdays)',
      })
    } finally {
      ws.close()
      await fetch(`http://127.0.0.1:${cdpPort}/json/close/${target.id}`).catch(() => {})
    }
  })
})
