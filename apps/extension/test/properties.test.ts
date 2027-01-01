import { describe, expect, test } from 'bun:test'
import {
  computePillPlacement,
  isCollapsedClipStyle,
  parseCssAlpha,
  rectsOverlap,
  type PlacementSide,
  type Rect,
} from '../src/content/floating-layout.ts'

function makeRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('property tests: floating-layout geometry, bounds, non-overlap, and color invariants', () => {
  test('computePillPlacement rejects non-finite / zero-size pill dimensions and keeps visible pills inside viewport & scrollClipRect without overlapping anchor or obstacles', () => {
    // Explicit regressions for counterexamples found during invariant audit:
    const fullVp: Rect = { left: 0, top: 0, right: 1000, bottom: 800 }
    expect(
      computePillPlacement({
        anchorRect: { left: 100, top: 100, right: 160, bottom: 120 },
        clipRect: fullVp,
        scrollClipRect: fullVp,
        viewportWidth: 1000,
        viewportHeight: 800,
        pillWidth: 0,
        pillHeight: 20,
      }).visible
    ).toBe(false)

    expect(
      computePillPlacement({
        anchorRect: { left: Number.NaN, top: 100, right: 160, bottom: 120 },
        clipRect: fullVp,
        scrollClipRect: fullVp,
        viewportWidth: 1000,
        viewportHeight: 800,
        pillWidth: 50,
        pillHeight: 20,
      }).visible
    ).toBe(false)

    const rng = makeRng(0x5eed4001)
    const sideOrders: readonly (readonly PlacementSide[])[] = [
      ['right', 'left', 'top', 'bottom'],
      ['top', 'bottom', 'right', 'left'],
    ]

    for (let i = 0; i < 600; i++) {
      const vw = 200 + Math.floor(rng() * 1400)
      const vh = 200 + Math.floor(rng() * 1000)
      const edgePad = Math.floor(rng() * 10)
      const gap = Math.floor(rng() * 12)
      const pillW = 30 + Math.floor(rng() * 90)
      const pillH = 14 + Math.floor(rng() * 20)

      // Random scroll clip inside viewport
      const scLeft = Math.floor(rng() * (vw * 0.3))
      const scTop = Math.floor(rng() * (vh * 0.3))
      const scRight = scLeft + Math.floor((vw - scLeft) * (0.3 + rng() * 0.7))
      const scBottom = scTop + Math.floor((vh - scTop) * (0.3 + rng() * 0.7))
      const scrollClipRect: Rect = { left: scLeft, top: scTop, right: scRight, bottom: scBottom }

      // Random clip rect (subset of scroll clip)
      const cLeft = scLeft + Math.floor(rng() * 20)
      const cTop = scTop + Math.floor(rng() * 20)
      const cRight = Math.max(cLeft, scRight - Math.floor(rng() * 20))
      const cBottom = Math.max(cTop, scBottom - Math.floor(rng() * 20))
      const clipRect: Rect = { left: cLeft, top: cTop, right: cRight, bottom: cBottom }

      // Random anchor rect (can be offscreen, clipped, or inside)
      const aLeft = Math.floor(rng() * (vw + 200)) - 100
      const aTop = Math.floor(rng() * (vh + 200)) - 100
      const aW = Math.floor(rng() * 160)
      const aH = Math.floor(rng() * 40)
      const anchorRect: Rect = { left: aLeft, top: aTop, right: aLeft + aW, bottom: aTop + aH }

      // Random obstacle rects simulating adjacent text/pills
      const obstacles: Rect[] = []
      const obsCount = Math.floor(rng() * 5)
      for (let k = 0; k < obsCount; k++) {
        const ox = Math.floor(rng() * vw)
        const oy = Math.floor(rng() * vh)
        obstacles.push({
          left: ox,
          top: oy,
          right: ox + 20 + Math.floor(rng() * 100),
          bottom: oy + 12 + Math.floor(rng() * 30),
        })
      }

      const isSlotClear = (pillRect: Rect) =>
        obstacles.every((obs) => !rectsOverlap(pillRect, obs, 2))
      const allowVerticalFallback = rng() < 0.75
      const sideOrder = sideOrders[Math.floor(rng() * sideOrders.length)]!

      const res = computePillPlacement({
        anchorRect,
        clipRect,
        scrollClipRect,
        viewportWidth: vw,
        viewportHeight: vh,
        pillWidth: pillW,
        pillHeight: pillH,
        edgePad,
        gap,
        sideOrder,
        isSlotClear,
        allowVerticalFallback,
      })

      if (res.visible) {
        // Exact rect consistency
        expect(res.pillRect.left).toBe(res.x)
        expect(res.pillRect.top).toBe(res.y)
        expect(res.pillRect.right).toBe(res.x + pillW)
        expect(res.pillRect.bottom).toBe(res.y + pillH)

        // Strictly inside viewport minus edgePad
        expect(res.pillRect.left).toBeGreaterThanOrEqual(edgePad)
        expect(res.pillRect.top).toBeGreaterThanOrEqual(edgePad)
        expect(res.pillRect.right).toBeLessThanOrEqual(vw - edgePad)
        expect(res.pillRect.bottom).toBeLessThanOrEqual(vh - edgePad)

        // Strictly inside scrollClipRect minus 2px inset
        expect(res.pillRect.left).toBeGreaterThanOrEqual(scrollClipRect.left + 2)
        expect(res.pillRect.top).toBeGreaterThanOrEqual(scrollClipRect.top + 2)
        expect(res.pillRect.right).toBeLessThanOrEqual(scrollClipRect.right - 2)
        expect(res.pillRect.bottom).toBeLessThanOrEqual(scrollClipRect.bottom - 2)

        // Never overlaps visible anchor itself
        expect(rectsOverlap(res.pillRect, res.visibleAnchorRect, 0)).toBe(false)

        // Respects collision predicate (zero overlap with obstacles)
        expect(isSlotClear(res.pillRect)).toBe(true)

        // Respects allowVerticalFallback
        if (!allowVerticalFallback) {
          expect(res.side).not.toBe('top')
          expect(res.side).not.toBe('bottom')
        }
      } else {
        if (aW <= 0 || aH <= 0) {
          expect(res.reason).toBe('offscreen')
        }
      }
    }
  })

  test('parseCssAlpha always returns finite [0, 1], handles malformed rgba, and isCollapsedClipStyle catches space-separated & zero-area rect()', () => {
    // Explicit regressions:
    expect(parseCssAlpha('rgba(0, 0, 0, 0')).toBe(0)
    expect(parseCssAlpha('rgba(0, 0, 0, 0.5')).toBeCloseTo(0.5, 5)
    expect(isCollapsedClipStyle({ clipPath: 'none', clip: 'rect(0 0 0 0)' } as CSSStyleDeclaration)).toBe(
      true
    )
    expect(
      isCollapsedClipStyle({ clipPath: 'none', clip: 'rect(1px, 1px, 1px, 1px)' } as CSSStyleDeclaration)
    ).toBe(true)
    expect(
      isCollapsedClipStyle({ clipPath: 'none', clip: 'rect(0px, 100px, 50px, 0px)' } as CSSStyleDeclaration)
    ).toBe(false)

    const samples = [
      '',
      'transparent',
      'none',
      'rgb(0,0,0)',
      'rgba(0,0,0,0)',
      'rgba(0,0,0,1.5)',
      'rgba(0,0,0,-0.5)',
      'rgba(0,0,0,50%)',
      'oklch(0.5 0.2 120 / 0%)',
      'oklch(0.5 0.2 120 / 120%)',
      '#000',
      '#0000',
      '#ffff',
      '#12345678',
      '#zzzz',
      'rgba(10, 20, 30, NaN)',
    ]
    for (const s of samples) {
      const a = parseCssAlpha(s)
      expect(Number.isFinite(a)).toBe(true)
      expect(a).toBeGreaterThanOrEqual(0)
      expect(a).toBeLessThanOrEqual(1)
    }

    // rectsOverlap symmetry across random rects and margins
    const rng = makeRng(0x5eed4002)
    for (let i = 0; i < 300; i++) {
      const x1 = rng() * 500
      const y1 = rng() * 500
      const x2 = rng() * 500
      const y2 = rng() * 500
      const r1: Rect = { left: x1, top: y1, right: x1 + rng() * 100, bottom: y1 + rng() * 100 }
      const r2: Rect = { left: x2, top: y2, right: x2 + rng() * 100, bottom: y2 + rng() * 100 }
      const margin = Math.floor(rng() * 10)
      expect(rectsOverlap(r1, r2, margin)).toBe(rectsOverlap(r2, r1, margin))
    }
  })
})
