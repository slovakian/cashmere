import { describe, expect, test } from 'bun:test'
import {
  computePillPlacement,
  parseCssAlpha,
  rectsOverlap,
  type Rect,
} from '../src/content/floating-layout.ts'

const FULL_VP: Rect = { left: 0, top: 0, right: 1000, bottom: 800 }

describe('floating layout pure geometry & color helpers', () => {
  test('parses alpha across legacy, CSS Color 4, transparent, and hex formats', () => {
    expect(parseCssAlpha('transparent')).toBe(0)
    expect(parseCssAlpha('rgba(0, 0, 0, 0)')).toBe(0)
    expect(parseCssAlpha('rgba(0, 0, 0, 0.5)')).toBeCloseTo(0.5, 5)
    expect(parseCssAlpha('rgb(255, 255, 255)')).toBe(1)
    expect(parseCssAlpha('rgb(10 20 30 / 0.25)')).toBeCloseTo(0.25, 5)
    expect(parseCssAlpha('oklch(0.6 0.1 220 / 40%)')).toBeCloseTo(0.4, 5)
    expect(parseCssAlpha('#00000000')).toBe(0)
    expect(parseCssAlpha('#00000080')).toBeCloseTo(128 / 255, 3)
    expect(parseCssAlpha('#ffffff')).toBe(1)
  })

  test('places pill cleanly to the right of a normal visible anchor', () => {
    const res = computePillPlacement({
      anchorRect: { left: 100, top: 200, right: 160, bottom: 220 },
      clipRect: FULL_VP,
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })

    expect(res.visible).toBe(true)
    if (res.visible) {
      expect(res.side).toBe('right')
      expect(res.x).toBe(166)
      expect(res.y).toBe(200)
    }
  })

  test('hides immediately when anchor scrolls off any viewport edge (never sticks to edge)', () => {
    const offscreenCases: Rect[] = [
      // Above top edge (even just barely off-screen!)
      { left: 100, top: -25, right: 160, bottom: -2 },
      // Mostly scrolled off top edge (only 4px peeking out of 20px height < 35%)
      { left: 100, top: -16, right: 160, bottom: 4 },
      // Below bottom edge
      { left: 100, top: 802, right: 160, bottom: 822 },
      // Off left edge
      { left: -65, top: 200, right: -5, bottom: 220 },
      // Off right edge
      { left: 1005, top: 200, right: 1065, bottom: 220 },
    ]

    for (const anchorRect of offscreenCases) {
      const res = computePillPlacement({
        anchorRect,
        clipRect: FULL_VP,
        scrollClipRect: FULL_VP,
        viewportWidth: 1000,
        viewportHeight: 800,
        pillWidth: 50,
        pillHeight: 20,
      })
      expect(res.visible).toBe(false)
    }
  })

  test('hides when anchor is clipped inside an overflow container', () => {
    const carouselClip: Rect = { left: 100, top: 100, right: 500, bottom: 300 }

    // Slid past the right edge of the overflow container (even though still inside viewport!)
    const slidRight = computePillPlacement({
      anchorRect: { left: 505, top: 150, right: 565, bottom: 170 },
      clipRect: carouselClip,
      scrollClipRect: carouselClip,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })
    expect(slidRight.visible).toBe(false)

    // Collapsed accordion (clip height = 0)
    const collapsed = computePillPlacement({
      anchorRect: { left: 120, top: 150, right: 180, bottom: 170 },
      clipRect: { left: 100, top: 150, right: 500, bottom: 150 },
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })
    expect(collapsed.visible).toBe(false)
  })

  test('flips pill to the left when anchor is near the right viewport or scroll-container edge', () => {
    // Near right edge of viewport (right = 975, pillWidth = 50 -> right side won't fit!)
    const nearViewportRight = computePillPlacement({
      anchorRect: { left: 915, top: 200, right: 975, bottom: 220 },
      clipRect: FULL_VP,
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })
    expect(nearViewportRight.visible).toBe(true)
    if (nearViewportRight.visible) {
      expect(nearViewportRight.side).toBe('left')
      expect(nearViewportRight.x).toBe(915 - 50 - 6)
    }

    // Near right edge of a scrollable drawer [0..400] -> flips left inside drawer
    const drawerClip: Rect = { left: 0, top: 0, right: 400, bottom: 600 }
    const nearDrawerRight = computePillPlacement({
      anchorRect: { left: 320, top: 200, right: 380, bottom: 220 },
      clipRect: drawerClip,
      scrollClipRect: drawerClip,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })
    expect(nearDrawerRight.visible).toBe(true)
    if (nearDrawerRight.visible) {
      expect(nearDrawerRight.side).toBe('left')
      expect(nearDrawerRight.x + 50).toBeLessThanOrEqual(398)
    }
  })

  test('falls back to above/below when tight horizontally, and hides when no collision-free slot exists', () => {
    const narrowPane: Rect = { left: 100, top: 100, right: 180, bottom: 300 }
    const tightHorizontal = computePillPlacement({
      anchorRect: { left: 110, top: 180, right: 170, bottom: 200 },
      clipRect: narrowPane,
      scrollClipRect: narrowPane,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })
    expect(tightHorizontal.visible).toBe(true)
    if (tightHorizontal.visible) {
      expect(tightHorizontal.side).toBe('top')
      expect(tightHorizontal.y).toBe(180 - 20 - 4)
    }

    // Tiny scroll container smaller than pill -> hides cleanly with reason: 'crowded'
    const tinyPane: Rect = { left: 100, top: 100, right: 130, bottom: 130 }
    const noRoom = computePillPlacement({
      anchorRect: { left: 102, top: 105, right: 128, bottom: 125 },
      clipRect: tinyPane,
      scrollClipRect: tinyPane,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 50,
      pillHeight: 20,
    })
    expect(noRoom.visible).toBe(false)
    if (!noRoom.visible) {
      expect(noRoom.reason).toBe('crowded')
    }
  })

  test('avoids colliding with adjacent text/UI via isSlotClear and distinguishes crowded vs offscreen', () => {
    // Anchor "$72.25" inside "Pay in 4 interest-free payments of $72.25 with Klarna"
    const anchorRect: Rect = { left: 320, top: 200, right: 372, bottom: 220 }
    const leftText: Rect = { left: 40, top: 200, right: 315, bottom: 220 } // "payments of"
    const rightText: Rect = { left: 377, top: 200, right: 520, bottom: 220 } // "with Klarna"
    const topButton: Rect = { left: 260, top: 140, right: 440, bottom: 170 } // "Apple Pay" (30px above -> clear!)

    const isClear = (pillRect: Rect) =>
      !rectsOverlap(pillRect, leftText) &&
      !rectsOverlap(pillRect, rightText) &&
      !rectsOverlap(pillRect, topButton)

    // With allowVerticalFallback = true (Float in open space): skips right & left (blocked!) and picks clear 'top'
    const movedAbove = computePillPlacement({
      anchorRect,
      clipRect: FULL_VP,
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 54,
      pillHeight: 20,
      isSlotClear: isClear,
      allowVerticalFallback: true,
    })
    expect(movedAbove.visible).toBe(true)
    if (movedAbove.visible) {
      expect(movedAbove.side).toBe('top')
      expect(rectsOverlap(movedAbove.pillRect, rightText)).toBe(false)
      expect(rectsOverlap(movedAbove.pillRect, leftText)).toBe(false)
      expect(rectsOverlap(movedAbove.pillRect, topButton)).toBe(false)
    }

    // With allowVerticalFallback = false (inline sentence default -> hover/hide): reports reason: 'crowded'
    const sentenceBlocked = computePillPlacement({
      anchorRect,
      clipRect: FULL_VP,
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 54,
      pillHeight: 20,
      isSlotClear: isClear,
      allowVerticalFallback: false,
    })
    expect(sentenceBlocked.visible).toBe(false)
    if (!sentenceBlocked.visible) {
      expect(sentenceBlocked.reason).toBe('crowded')
    }

    // When all 4 sides collide (dense paragraph): reports reason: 'crowded' (never covers text!)
    const allBlocked = computePillPlacement({
      anchorRect,
      clipRect: FULL_VP,
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 54,
      pillHeight: 20,
      isSlotClear: () => false,
    })
    expect(allBlocked.visible).toBe(false)
    if (!allBlocked.visible) {
      expect(allBlocked.reason).toBe('crowded')
    }

    // Offscreen anchor reports reason: 'offscreen' (never confused with crowded!)
    const offscreen = computePillPlacement({
      anchorRect: { left: 100, top: -30, right: 160, bottom: -10 },
      clipRect: FULL_VP,
      scrollClipRect: FULL_VP,
      viewportWidth: 1000,
      viewportHeight: 800,
      pillWidth: 54,
      pillHeight: 20,
    })
    expect(offscreen.visible).toBe(false)
    if (!offscreen.visible) {
      expect(offscreen.reason).toBe('offscreen')
    }
  })
})
