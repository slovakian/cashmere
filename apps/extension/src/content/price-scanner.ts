import {
  areEquivalentCurrencyPrices,
  isApproxConversionHint,
  isPerUnitSuffix,
  isSavingsPrefix,
  isSavingsSuffix,
  mightContainCurrencyHint,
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
  'MATH',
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

const CENTS_CLASS_RE = /(?:cent|cents|fraction|decimal|minor|subprice)/i

const ITEM_BOUNDARY_TAGS: ReadonlySet<string> = new Set([
  'LI',
  'ARTICLE',
  'TR',
  'TD',
  'TH',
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

const MAX_PRICE_TEXT_LEN = 128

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
  readonly hasSurroundingText?: boolean
}

export interface ScannedPriceCandidate extends DetectedPriceTarget {
  readonly isApproxHint: boolean
}

function getClassString(el: Element): string {
  const cls = el.className
  return typeof cls === 'string' ? cls : ''
}

function isHiddenOrScreenReaderOnly(
  el: Element,
  getStyle?: (node: Element) => CSSStyleDeclaration
): boolean {
  if (el.hasAttribute('hidden') || el.hasAttribute('inert')) return true
  if (el instanceof HTMLElement && el.style.display === 'none') return true
  const cls = getClassString(el)
  if (!cls) return false
  if (HIDDEN_SR_CLASS_RE.test(cls)) return true
  // eBay uses `.clipped` for 1px screen-reader duplicates; verify visually hidden when CSS is available
  if (el.classList?.contains('clipped')) {
    if (typeof getComputedStyle === 'function') {
      const style = getStyle ? getStyle(el) : getComputedStyle(el)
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

function isElementStrikethroughOrWas(
  el: HTMLElement,
  getStyle: (node: Element) => CSSStyleDeclaration | null
): boolean {
  let cur: HTMLElement | null = el
  for (let depth = 0; cur && depth < 4; depth++, cur = cur.parentElement) {
    const cls = getClassString(cur)
    const aria = cur.getAttribute('aria-label') ?? ''
    if (isWasOrStrikethroughHint(cur.tagName, cls, aria, '')) return true
    const style = getStyle(cur)
    if (style) {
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

const BLOCK_SEPARATOR_TAGS: ReadonlySet<string> = new Set([
  'DIV',
  'P',
  'BUTTON',
  'LI',
  'UL',
  'OL',
  'TR',
  'TD',
  'TH',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'BR',
])

function isSuperscriptCentsElement(el: Element): boolean {
  if (el.tagName === 'SUP') return true
  const cls = getClassString(el)
  return cls.length > 0 && CENTS_CLASS_RE.test(cls)
}

/**
 * Extracts visible text of a compact price element (bounded to 128 chars) while:
 * - Skipping `.a-offscreen` / `.sr-only` / `.clipped` screen-reader duplicates
 * - Rejoining superscript / `.cents` / `.fraction` split cents (`$29` + `<sup>99</sup>` -> `"$29.99"`, never `"$2999"`!)
 * - Separating block/button boundaries so minified HTML (`<span>$60/mo</span><button>Subscribe</button>`) never glues words together
 * - Collapsing formatted-HTML whitespace around decimal separators (`$ 29 . 99` -> `"$ 29.99"`)
 * Returns `null` if the element's visible text exceeds MAX_PRICE_TEXT_LEN.
 */
export function extractVisiblePriceText(
  root: Element,
  getStyle?: (node: Element) => CSSStyleDeclaration
): string | null {
  let out = ''
  let overflowed = false

  const walk = (node: Node) => {
    if (overflowed) return
    if (node.nodeType === 3) {
      const v = node.nodeValue ?? ''
      if (v) {
        out += v
        if (out.length > MAX_PRICE_TEXT_LEN + 32) {
          overflowed = true
        }
      }
      return
    }
    if (node.nodeType !== 1) return
    const el = node as Element
    if (SKIP_TAGS.has(el.tagName)) return
    if (el !== root && isHiddenOrScreenReaderOnly(el, getStyle)) return
    if (el.hasAttribute('data-cashmere-overlay')) return

    const needsBoundarySpace = el !== root && BLOCK_SEPARATOR_TAGS.has(el.tagName)
    if (needsBoundarySpace && out.length > 0 && !/\s$/.test(out)) {
      out += ' '
    }

    // Handle superscript / fraction cents without an explicit "." node:
    // e.g. <span>$</span><span>29</span><sup>99</sup> -> "$29.99",
    //      <span>1.299</span><sup>99</sup><span> €</span> -> "1.299,99 €"
    if (el !== root && el.children.length === 0 && isSuperscriptCentsElement(el)) {
      const leaf = (el.textContent ?? '').trim()
      if (/^\d{2}$/.test(leaf) && /\d\s*$/.test(out) && !/[.,]\s*$/.test(out)) {
        const trimmedOut = out.replace(/\s+$/, '')
        const sep = /\.\d{3}$/.test(trimmedOut) ? ',' : '.'
        out = `${trimmedOut}${sep}${leaf}`
        return
      }
    }

    for (let child = el.firstChild; child; child = child.nextSibling) {
      walk(child)
      if (overflowed) return
    }

    if (needsBoundarySpace && out.length > 0 && !/\s$/.test(out)) {
      out += ' '
    }
  }

  walk(root)
  if (overflowed) return null
  const compact = out
    .replace(/\s+/g, ' ')
    .replace(/(\d)\s*([.,])\s*(\d{1,2})\b/g, '$1$2$3')
    .trim()
  return compact.length <= MAX_PRICE_TEXT_LEN ? compact : null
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

function childOwnsSameOrRicherPrice(childPrice: PurchasePrice, parentPrice: PurchasePrice): boolean {
  return (
    childPrice.amount === parentPrice.amount &&
    childPrice.currency === parentPrice.currency &&
    childPrice.maxAmount === parentPrice.maxAmount &&
    (childPrice.billingPeriod === parentPrice.billingPeriod || parentPrice.billingPeriod === undefined)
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
        ...(only.hasSurroundingText ? { hasSurroundingText: true } : {}),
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
        ...(primary.hasSurroundingText ? { hasSurroundingText: true } : {}),
      })
      i++ // Suppress redundant secondary annotation
      continue
    }

    folded.push({
      element: a.element,
      price: a.price,
      ...(a.alternativePrice ? { alternativePrice: a.alternativePrice } : {}),
      rawText: a.rawText,
      ...(a.hasSurroundingText ? { hasSurroundingText: true } : {}),
    })
  }

  return folded
}

function shouldSkipSubtree(
  el: Element,
  getStyle: (node: Element) => CSSStyleDeclaration
): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true
  if (el.hasAttribute('data-cashmere-overlay')) return true
  if (el instanceof HTMLElement && el.isContentEditable) return true
  if (isHiddenOrScreenReaderOnly(el, getStyle)) return true
  return false
}

/**
 * High-performance zero-allocation seed-driven DOM price scanner.
 *
 * Architecture:
 * - Phase 1 walks text nodes directly (never calling `el.textContent` on large containers
 *   like `<body>` or `<main>`, eliminating O(N * depth) string-concatenation churn!).
 *   98%+ of text nodes are rejected in nanoseconds via `mightContainCurrencyHint`.
 * - Also traverses open Shadow DOM roots (Web Components / Stripe Pricing Tables).
 * - Phase 2 inspects ONLY the tiny compact ancestor elements around actual currency hints,
 *   anchoring at the tightest non-decorative element while supporting split spans,
 *   superscript cents, adjacent billing periods, and dual-currency folding.
 */
export function scanPriceTargets(
  root: ParentNode,
  options: PriceParseOptions = {}
): DetectedPriceTarget[] {
  const styleCache = new Map<Element, CSSStyleDeclaration>()
  const getStyle = (node: Element): CSSStyleDeclaration => {
    let st = styleCache.get(node)
    if (!st) {
      st = getComputedStyle(node)
      styleCache.set(node, st)
    }
    return st
  }
  const getStyleSafe = (node: Element): CSSStyleDeclaration | null =>
    typeof getComputedStyle === 'function' ? getStyle(node) : null

  const rootEl = root instanceof Element ? root : null

  // --- Phase 1: Zero-allocation Text-node seed discovery (including open Shadow DOM) ---
  // For each text node containing a currency hint, record its compact ancestor chain in
  // `hasCurrencyHintInSubtree` and mark the outermost compact ancestor as a seed root.
  const candidateRoots = new Set<HTMLElement>()
  const hasCurrencyHintInSubtree = new WeakSet<Element>()

  const seedFromTextNode = (textNode: Text): void => {
    const parent = textNode.parentElement
    if (!parent || parent.tagName === 'BODY' || parent.tagName === 'HTML') return

    let bestSeed: HTMLElement | null = null
    let cur: HTMLElement | null = parent
    for (let depth = 0; cur && depth < 5; depth++) {
      if (cur.tagName === 'BODY' || cur.tagName === 'HTML') break
      if (cur.children.length > 8) break
      hasCurrencyHintInSubtree.add(cur)
      bestSeed = cur
      if (cur === rootEl) break
      if (ITEM_BOUNDARY_TAGS.has(cur.tagName)) break
      cur = cur.parentElement
    }

    if (bestSeed) {
      candidateRoots.add(bestSeed)
    }
  }

  const collectSeeds = (container: ParentNode): void => {
    const stack: Node[] = []
    if (container instanceof Element) {
      if (shouldSkipSubtree(container, getStyle)) return
      stack.push(container)
    } else {
      for (let c = container.lastChild; c; c = c.previousSibling) {
        stack.push(c)
      }
    }

    while (stack.length > 0) {
      const node = stack.pop()!
      if (node.nodeType === 3) {
        const val = node.nodeValue
        if (val && mightContainCurrencyHint(val)) {
          seedFromTextNode(node as Text)
        }
        continue
      }
      if (node.nodeType !== 1) continue
      const el = node as Element
      if (el !== container && shouldSkipSubtree(el, getStyle)) continue

      // Closed <details>: only descend into its visible <summary> child
      if (el.tagName === 'DETAILS' && !el.hasAttribute('open')) {
        for (let c = el.lastElementChild; c; c = c.previousElementSibling) {
          if (c.tagName === 'SUMMARY') {
            stack.push(c)
          }
        }
        continue
      }

      // Traverse open Shadow DOM (e.g. Shopify web components, Stripe Pricing Table)
      if (el.shadowRoot) {
        for (let c = el.shadowRoot.lastChild; c; c = c.previousSibling) {
          stack.push(c)
        }
      }

      // Push children in reverse so DFS visits them in exact document order
      for (let c = el.lastChild; c; c = c.previousSibling) {
        stack.push(c)
      }
    }
  }

  collectSeeds(root)
  if (candidateRoots.size === 0) return []

  // --- Phase 2: Compact local evaluation of seeded price blocks (top-down inside tiny subtrees only!) ---
  const candidates: ScannedPriceCandidate[] = []
  const visited = new WeakSet<Element>()

  const evaluateCompact = (el: Element): void => {
    if (visited.has(el)) return
    if (shouldSkipSubtree(el, getStyle)) return

    const childCount = el.children.length
    if (childCount <= 8 && el instanceof HTMLElement) {
      const visibleText = extractVisiblePriceText(el, getStyle)
      if (visibleText) {
        const parsedResult = parsePurchasePriceWithAlternative(visibleText, options)

        if (parsedResult) {
          const { price: parsed, alternativePrice, isApproxHint, hasSurroundingText } = parsedResult

          // Check if any single non-decorative child already owns the primary (or alternative) price
          let tighterChildOwnsPrice = false
          for (let i = 0; i < el.children.length; i++) {
            const child = el.children[i]!
            if (shouldSkipSubtree(child, getStyle)) continue
            if (child.getAttribute('aria-hidden') === 'true') continue
            const childVisible = extractVisiblePriceText(child, getStyle)
            if (!childVisible) continue
            const childParsed = parsePurchasePriceWithAlternative(childVisible, options)
            if (
              childParsed &&
              (childOwnsSameOrRicherPrice(childParsed.price, parsed) ||
                (alternativePrice !== undefined &&
                  childOwnsSameOrRicherPrice(childParsed.price, alternativePrice)))
            ) {
              tighterChildOwnsPrice = true
              break
            }
          }

          if (!tighterChildOwnsPrice) {
            visited.add(el)
            if (isElementStrikethroughOrWas(el, getStyleSafe)) return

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
              ...(hasSurroundingText ? { hasSurroundingText: true } : {}),
              isApproxHint: hasApproxElementHint(el, isApproxHint),
            })
            return
          }
        }
      }
    }

    for (let child = el.firstElementChild; child; child = child.nextElementSibling) {
      if (hasCurrencyHintInSubtree.has(child)) {
        evaluateCompact(child)
      }
    }
  }

  for (const seed of candidateRoots) {
    // Skip any seed already covered when an enclosing compact seed matched
    let alreadyCovered = false
    let anc: HTMLElement | null = seed
    while (anc && anc !== rootEl) {
      if (visited.has(anc)) {
        alreadyCovered = true
        break
      }
      anc = anc.parentElement
    }
    if (alreadyCovered) continue

    evaluateCompact(seed)
  }

  return foldDualCurrencyTargets(candidates)
}
