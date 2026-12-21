import {
  areEquivalentCurrencyPrices,
  isApproxConversionHint,
  isPerUnitSuffix,
  isSavingsPrefix,
  isSavingsSuffix,
  mightContainPrice,
  parsePurchasePriceWithAlternative,
  type BillingPeriod,
  type PriceParseOptions,
  type PurchasePrice,
} from '@cashmere/shared'

const SKIP_TAGS: ReadonlySet<string> = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'SVG',
  'CODE',
  'PRE',
  'HEAD',
  'META',
  'LINK',
  'TITLE',
  'DEL',
  'S',
  'STRIKE',
  'IFRAME',
  'CANVAS',
  'AUDIO',
  'VIDEO',
])

const WAS_PRICE_CLASS_RE =
  /(?:line-through|strike|strikethrough|was-?price|compare-?at|original-?price|list-?price|old-?price|msrp|a-text-price|price--compare|price--old|price-was)/i

const WAS_PRICE_LABEL_RE =
  /(?:original\s+price|list\s+price|was\s*:?|msrp|compare\s+at|regular\s+price|previous\s+price)/i

const HIDDEN_SR_CLASS_RE =
  /(?:a-offscreen|sr-only|visually-hidden|screen-reader-text|screen-reader-only|visuallyhidden)/i

const APPROX_CLASS_RE =
  /(?:approx|converted-?price|secondary-?price|alt-?currency|local-?currency)/i

const ITEM_BOUNDARY_TAGS: ReadonlySet<string> = new Set([
  'LI',
  'ARTICLE',
  'TR',
  'SECTION',
  'MAIN',
  'FORM',
  'TABLE',
  'BODY',
  'HTML',
])

const ADJACENT_PERIOD_RULES: readonly (readonly [RegExp, BillingPeriod])[] = [
  [/^(?:\/|\bper\b)\s*(?:mo(?:nth)?|mth)\b|^(?:\bbilled\b\s+)?\bmonthly\b/i, 'month'],
  [/^(?:\/|\bper\b)\s*(?:yr|year|annum)\b|^(?:\bbilled\b\s+)?\b(?:yearly|annually)\b/i, 'year'],
  [/^(?:\/|\bper\b)\s*(?:wk|week)\b|^(?:\bbilled\b\s+)?\bweekly\b/i, 'week'],
  [/^(?:\/|\bper\b)\s*(?:qtr|quarter)\b|^(?:\bbilled\b\s+)?\bquarterly\b/i, 'quarter'],
  [/^(?:\/|\bper\b)\s*(?:day|d)\b|^(?:\bbilled\b\s+)?\bdaily\b/i, 'day'],
]

export function isWasOrStrikethroughHint(
  tagName: string,
  className: string,
  ariaLabel: string,
  textDecorationLine: string
): boolean {
  const tag = tagName.toUpperCase()
  if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') return true
  if (textDecorationLine.includes('line-through')) return true
  if (className && WAS_PRICE_CLASS_RE.test(className)) return true
  if (ariaLabel && WAS_PRICE_LABEL_RE.test(ariaLabel)) return true
  return false
}

export function parseBillingPeriodText(text: string): BillingPeriod | undefined {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 28) return undefined
  for (const [regex, period] of ADJACENT_PERIOD_RULES) {
    if (regex.test(trimmed)) return period
  }
  return undefined
}

export interface DetectedPriceTarget {
  readonly element: HTMLElement
  readonly price: PurchasePrice
  readonly alternativePrice?: PurchasePrice
  readonly rawText: string
}

export interface ScannedPriceCandidate extends DetectedPriceTarget {
  readonly isApproxHint: boolean
}

function getClassString(el: Element): string {
  const cls = el.className
  return typeof cls === 'string' ? cls : ''
}

function isHiddenOrScreenReaderOnly(el: Element): boolean {
  if (el.hasAttribute('hidden')) return true
  const cls = getClassString(el)
  if (!cls) return false
  if (HIDDEN_SR_CLASS_RE.test(cls)) return true
  // eBay uses `.clipped` for 1px screen-reader duplicates; verify visually hidden when CSS is available
  if (el.classList?.contains('clipped')) {
    if (typeof getComputedStyle === 'function') {
      const style = getComputedStyle(el)
      if (
        style.position === 'absolute' ||
        style.width === '1px' ||
        style.height === '1px' ||
        (style.clip && style.clip !== 'auto')
      ) {
        return true
      }
    } else {
      return true
    }
  }
  return false
}

function getImmediatePrevText(el: HTMLElement): string {
  let prev: Node | null = el.previousSibling
  let steps = 0
  while (prev && steps < 3) {
    steps++
    if (prev.nodeType === 3) {
      const txt = (prev.nodeValue ?? '').trim()
      if (txt) return txt
    } else if (prev.nodeType === 1) {
      const prevEl = prev as Element
      if (!isHiddenOrScreenReaderOnly(prevEl)) {
        const txt = (prevEl.textContent ?? '').trim()
        if (txt) return txt
      }
    }
    prev = prev.previousSibling
  }
  return ''
}

function getImmediateNextText(el: HTMLElement): string {
  let next: Node | null = el.nextSibling
  let steps = 0
  while (next && steps < 3) {
    steps++
    if (next.nodeType === 3) {
      const txt = (next.nodeValue ?? '').trim()
      if (txt) return txt
    } else if (next.nodeType === 1) {
      const nextEl = next as Element
      if (!isHiddenOrScreenReaderOnly(nextEl)) {
        const txt = (nextEl.textContent ?? '').trim()
        if (txt) return txt
      }
    }
    next = next.nextSibling
  }
  return ''
}

function isElementStrikethroughOrWas(el: HTMLElement): boolean {
  let cur: HTMLElement | null = el
  for (let depth = 0; cur && depth < 3; depth++, cur = cur.parentElement) {
    const cls = getClassString(cur)
    const aria = cur.getAttribute('aria-label') ?? ''
    if (isWasOrStrikethroughHint(cur.tagName, cls, aria, '')) return true
    if (typeof getComputedStyle === 'function') {
      const style = getComputedStyle(cur)
      const deco = style.textDecorationLine || style.textDecoration || ''
      if (deco.includes('line-through')) return true
    }
  }

  // Check immediate previous/next sibling text (also stepping out of single-child wrappers)
  // for split-span "Was:", "List price", "Save", "off shipping", "/oz" labels.
  let sibCur: HTMLElement | null = el
  for (let depth = 0; sibCur && depth < 3; depth++) {
    const prevText = getImmediatePrevText(sibCur)
    if (prevText.length > 0 && prevText.length <= 32) {
      if (WAS_PRICE_LABEL_RE.test(prevText)) return true
      if (isSavingsPrefix(`${prevText} `)) return true
      break
    }
    const parent: HTMLElement | null = sibCur.parentElement
    if (!parent || parent.children.length > 1) break
    sibCur = parent
  }

  sibCur = el
  for (let depth = 0; sibCur && depth < 3; depth++) {
    const nextText = getImmediateNextText(sibCur)
    if (nextText.length > 0 && nextText.length <= 36) {
      if (isSavingsSuffix(nextText)) return true
      if (isPerUnitSuffix(nextText)) return true
      break
    }
    const parent: HTMLElement | null = sibCur.parentElement
    if (!parent || parent.children.length > 1) break
    sibCur = parent
  }

  return false
}

function hasApproxElementHint(el: HTMLElement, parsedApprox: boolean): boolean {
  if (parsedApprox) return true
  let cur: HTMLElement | null = el
  for (let depth = 0; cur && depth < 3; depth++, cur = cur.parentElement) {
    const cls = getClassString(cur)
    const testId = cur.getAttribute('data-testid') ?? ''
    if ((cls && APPROX_CLASS_RE.test(cls)) || (testId && APPROX_CLASS_RE.test(testId))) {
      return true
    }
    const prevText = getImmediatePrevText(cur)
    if (prevText.length > 0 && prevText.length <= 28 && isApproxConversionHint(prevText)) {
      return true
    }
  }
  return false
}

/**
 * Extracts visible text of an element while skipping `.a-offscreen` / `.sr-only` / `.clipped`
 * duplicates so split-span prices like Amazon's `<span class="a-price">` produce `"$29.99"` cleanly once.
 */
function extractVisiblePriceText(root: Element): string {
  let out = ''
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out += node.nodeValue ?? ''
      return
    }
    if (node.nodeType !== 1) return
    const el = node as Element
    if (SKIP_TAGS.has(el.tagName)) return
    if (el !== root && isHiddenOrScreenReaderOnly(el)) return
    if (el.hasAttribute('data-cashmere-overlay')) return
    for (let child = el.firstChild; child; child = child.nextSibling) {
      walk(child)
    }
  }
  walk(root)
  return out.replace(/\s+/g, ' ').trim()
}

function findAdjacentBillingPeriod(el: HTMLElement): { period: BillingPeriod; anchor: HTMLElement } | null {
  let next: Node | null = el.nextSibling
  let steps = 0
  while (next && steps < 3) {
    steps++
    if (next.nodeType === 3) {
      const txt = (next.nodeValue ?? '').trim()
      if (txt) {
        const period = parseBillingPeriodText(txt)
        if (period) return { period, anchor: el }
        return null
      }
    } else if (next.nodeType === 1) {
      const nextEl = next as HTMLElement
      if (isHiddenOrScreenReaderOnly(nextEl)) {
        next = next.nextSibling
        continue
      }
      const txt = (nextEl.textContent ?? '').trim()
      const period = parseBillingPeriodText(txt)
      if (period) return { period, anchor: nextEl }
      return null
    }
    next = next.nextSibling
  }
  return null
}

function pricesMatchExactly(a: PurchasePrice, b: PurchasePrice): boolean {
  return (
    a.amount === b.amount &&
    a.currency === b.currency &&
    a.maxAmount === b.maxAmount &&
    a.billingPeriod === b.billingPeriod
  )
}

function findNearestAnchorLink(el: HTMLElement): HTMLAnchorElement | null {
  let cur: HTMLElement | null = el
  for (let depth = 0; cur && depth < 6; depth++, cur = cur.parentElement) {
    if (cur.tagName === 'A' && cur.hasAttribute('href')) {
      return cur as HTMLAnchorElement
    }
    if (ITEM_BOUNDARY_TAGS.has(cur.tagName)) break
  }
  return null
}

/**
 * Verifies two DOM price elements belong to the same compact price block (e.g. eBay's
 * primary price + "Approximately JPY ..." line) without crossing product-card or link boundaries.
 * Zero layout reads (pure parentElement pointer walks, max depth 6).
 */
function areInSameCompactPriceBlock(a: HTMLElement, b: HTMLElement): boolean {
  const linkA = findNearestAnchorLink(a)
  const linkB = findNearestAnchorLink(b)
  if (linkA !== linkB) return false

  const ancestorsA: HTMLElement[] = []
  let curA: HTMLElement | null = a.parentElement
  for (let depth = 0; curA && depth < 6; depth++, curA = curA.parentElement) {
    if (curA.tagName === 'BODY' || curA.tagName === 'HTML') break
    ancestorsA.push(curA)
    if (ITEM_BOUNDARY_TAGS.has(curA.tagName)) break
  }
  if (ancestorsA.length === 0) return false

  let curB: HTMLElement | null = b.parentElement
  for (let depth = 0; curB && depth < 6; depth++, curB = curB.parentElement) {
    if (curB.tagName === 'BODY' || curB.tagName === 'HTML') break
    if (ancestorsA.includes(curB)) {
      const len = curB.textContent?.length ?? 0
      return len <= 400
    }
    if (ITEM_BOUNDARY_TAGS.has(curB.tagName)) break
  }

  return false
}

/**
 * O(N) linear pass folding adjacent dual-currency equivalents (e.g. seller currency
 * "US $77.01" + buyer approximate currency "Approximately JPY 12,459") into a single
 * target anchored on the primary price with `alternativePrice` attached.
 *
 * On single-currency pages, short-circuits in O(1) per pair with zero DOM traversal.
 */
export function foldDualCurrencyTargets(
  candidates: readonly ScannedPriceCandidate[]
): DetectedPriceTarget[] {
  if (candidates.length === 0) return []
  if (candidates.length === 1) {
    const only = candidates[0]!
    return [
      {
        element: only.element,
        price: only.price,
        ...(only.alternativePrice ? { alternativePrice: only.alternativePrice } : {}),
        rawText: only.rawText,
      },
    ]
  }

  const folded: DetectedPriceTarget[] = []

  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i]!
    const b = i + 1 < candidates.length ? candidates[i + 1] : undefined

    if (
      b &&
      !a.alternativePrice &&
      !b.alternativePrice &&
      a.price.currency !== b.price.currency &&
      areEquivalentCurrencyPrices(a.price, b.price, a.isApproxHint || b.isApproxHint) &&
      areInSameCompactPriceBlock(a.element, b.element)
    ) {
      const swap = a.isApproxHint && !b.isApproxHint
      const primary = swap ? b : a
      const secondary = swap ? a : b
      folded.push({
        element: primary.element,
        price: primary.price,
        alternativePrice: secondary.price,
        rawText: primary.rawText,
      })
      i++ // Suppress redundant secondary annotation
      continue
    }

    folded.push({
      element: a.element,
      price: a.price,
      ...(a.alternativePrice ? { alternativePrice: a.alternativePrice } : {}),
      rawText: a.rawText,
    })
  }

  return folded
}

/**
 * Scans a DOM subtree for payable Purchase Prices with minimal layout/allocation cost.
 *
 * Strategy:
 * - Recognizes compact price containers (including split-span prices like Amazon `.a-price`,
 *   Stripe pricing cards, split price ranges, and single- or multi-element dual-currency displays)
 *   at the tightest element enclosing the primary price, preventing duplicate annotations.
 * - Skips crossed-out / "was" / MSRP prices, savings/discounts, zero/Free, per-unit prices,
 *   and hidden screen-reader duplicates.
 * - Folds adjacent seller + approximate buyer currency equivalents into a single target.
 */
export function scanPriceTargets(
  root: ParentNode,
  options: PriceParseOptions = {}
): DetectedPriceTarget[] {
  const candidates: ScannedPriceCandidate[] = []
  const visited = new WeakSet<Element>()

  const visit = (el: Element): void => {
    if (visited.has(el)) return
    if (SKIP_TAGS.has(el.tagName)) return
    if (el.hasAttribute('data-cashmere-overlay')) return
    if (el.hasAttribute('contenteditable')) return
    if (isHiddenOrScreenReaderOnly(el)) return

    // Fast length bailout: huge containers (e.g. <main>, <body>, product grids) are descended, not matched whole
    const rawContent = el.textContent
    if (!rawContent || !mightContainPrice(rawContent)) return

    const childCount = el.children.length
    const isLeafOrCompact = childCount <= 8 && rawContent.length <= 120

    if (isLeafOrCompact && el instanceof HTMLElement) {
      const visibleText = extractVisiblePriceText(el)
      const parsedResult = parsePurchasePriceWithAlternative(visibleText, options)

      if (parsedResult) {
        const { price: parsed, alternativePrice, isApproxHint } = parsedResult

        // Check if any single non-decorative child already owns the primary (or alternative) price —
        // if so, descend for tighter placement (e.g. stacked dual-currency divs descend so the
        // annotation anchors tightly beside the primary price span, then foldDualCurrencyTargets pairs them).
        let tighterChildOwnsPrice = false
        for (let i = 0; i < el.children.length; i++) {
          const child = el.children[i]!
          if (SKIP_TAGS.has(child.tagName) || isHiddenOrScreenReaderOnly(child)) continue
          if (child.getAttribute('aria-hidden') === 'true') continue
          const childVisible = extractVisiblePriceText(child)
          if (!childVisible) continue
          const childParsed = parsePurchasePriceWithAlternative(childVisible, options)
          if (
            childParsed &&
            (pricesMatchExactly(childParsed.price, parsed) ||
              (alternativePrice !== undefined &&
                pricesMatchExactly(childParsed.price, alternativePrice)))
          ) {
            tighterChildOwnsPrice = true
            break
          }
        }

        if (!tighterChildOwnsPrice) {
          visited.add(el)
          if (isElementStrikethroughOrWas(el)) return

          let finalPrice = parsed
          let finalAlt = alternativePrice
          let anchorEl = el
          if (!parsed.billingPeriod) {
            const adj = findAdjacentBillingPeriod(el)
            if (adj) {
              finalPrice = { ...parsed, billingPeriod: adj.period }
              if (finalAlt) {
                finalAlt = { ...finalAlt, billingPeriod: adj.period }
              }
              anchorEl = adj.anchor
              visited.add(adj.anchor)
            }
          }

          candidates.push({
            element: anchorEl,
            price: finalPrice,
            ...(finalAlt ? { alternativePrice: finalAlt } : {}),
            rawText: visibleText,
            isApproxHint: hasApproxElementHint(el, isApproxHint),
          })
          return
        }
      }
    }

    for (let child = el.firstElementChild; child; child = child.nextElementSibling) {
      visit(child)
    }
  }

  if (root instanceof Element) {
    visit(root)
  } else {
    for (let child = root.firstElementChild; child; child = child.nextElementSibling) {
      visit(child)
    }
  }

  return foldDualCurrencyTargets(candidates)
}
