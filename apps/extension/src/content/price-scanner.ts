import {
  mightContainPrice,
  parsePurchasePrice,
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
  /(?:a-offscreen|sr-only|visually-hidden|screen-reader-text|visuallyhidden)/i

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
  readonly rawText: string
}

function getClassString(el: Element): string {
  const cls = el.className
  return typeof cls === 'string' ? cls : ''
}

function isHiddenOrScreenReaderOnly(el: Element): boolean {
  if (el.hasAttribute('hidden')) return true
  const cls = getClassString(el)
  if (cls && HIDDEN_SR_CLASS_RE.test(cls)) return true
  return false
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

  // Check immediate previous sibling text like "Was:" / "List:" / "MSRP:"
  const prev = el.previousSibling
  if (prev) {
    const prevText = (prev.textContent ?? '').trim()
    if (prevText.length > 0 && prevText.length <= 24 && WAS_PRICE_LABEL_RE.test(prevText)) {
      return true
    }
  }
  return false
}

/**
 * Extracts visible text of an element while skipping `.a-offscreen` / `.sr-only` duplicates
 * so split-span prices like Amazon's `<span class="a-price">` produce `"$29.99"` cleanly once.
 */
function extractVisiblePriceText(root: Element): string {
  let out = ''
  const stack: Node[] = [root]
  // Iterative pre-order walk avoids recursion overhead on large trees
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
  void stack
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

/**
 * Scans a DOM subtree for payable Purchase Prices with minimal layout/allocation cost.
 *
 * Strategy:
 * - Recognizes compact price containers (including split-span prices like Amazon `.a-price`,
 *   Stripe pricing cards, and split price ranges `<span>$20</span> – <span>$50</span>`)
 *   at the tightest element enclosing the full price, preventing duplicate annotations.
 * - Skips crossed-out / "was" / MSRP prices, zero/Free, per-unit prices, and hidden duplicates.
 */
export function scanPriceTargets(
  root: ParentNode,
  options: PriceParseOptions = {}
): DetectedPriceTarget[] {
  const targets: DetectedPriceTarget[] = []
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
    const isLeafOrCompact = childCount <= 8 && rawContent.length <= 96

    if (isLeafOrCompact && el instanceof HTMLElement) {
      // If a single child holds the exact same visible price text (e.g. <div><span>$29.99</span></div>),
      // prefer descending to the tighter inner element UNLESS this element is a known split-price wrapper
      // (like .a-price) or combines multiple parts (price + range or price + period).
      const visibleText = extractVisiblePriceText(el)
      const parsed = parsePurchasePrice(visibleText, options)

      if (parsed) {
        // Check if any single non-decorative child already parses to the exact same price —
        // if so, descend for tighter placement. Keep accessible split-price wrappers
        // (e.g. Amazon's `.a-price` whose visual child is `aria-hidden="true"`).
        let tighterChildOwnsPrice = false
        for (let i = 0; i < el.children.length; i++) {
          const child = el.children[i]!
          if (SKIP_TAGS.has(child.tagName) || isHiddenOrScreenReaderOnly(child)) continue
          if (child.getAttribute('aria-hidden') === 'true') continue
          const childVisible = extractVisiblePriceText(child)
          if (!childVisible) continue
          const childParsed = parsePurchasePrice(childVisible, options)
          if (
            childParsed &&
            childParsed.amount === parsed.amount &&
            childParsed.maxAmount === parsed.maxAmount &&
            childParsed.billingPeriod === parsed.billingPeriod
          ) {
            tighterChildOwnsPrice = true
            break
          }
        }

        if (!tighterChildOwnsPrice) {
          visited.add(el)
          if (isElementStrikethroughOrWas(el)) return

          let finalPrice = parsed
          let anchorEl = el
          if (!parsed.billingPeriod) {
            const adj = findAdjacentBillingPeriod(el)
            if (adj) {
              finalPrice = { ...parsed, billingPeriod: adj.period }
              anchorEl = adj.anchor
              visited.add(adj.anchor)
            }
          }

          targets.push({
            element: anchorEl,
            price: finalPrice,
            rawText: visibleText,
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

  return targets
}
