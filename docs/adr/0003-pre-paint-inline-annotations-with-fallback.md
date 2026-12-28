# Pre-paint inline Cost Annotations with collision-safe tight-space fallbacks

Cashmere's default display mode renders **Cost Annotations** inline beside each **Purchase Price** (for example, `$29.99 (1h 32m)`) by attaching them synchronously before the browser paints newly inserted elements — across both Light DOM and open Shadow DOM (via `adoptedStyleSheets`, adding zero DOM nodes to foreign web components) — and avoiding invasive mutations to framework-owned text nodes. Newly mounted dynamic widgets (such as Buy-Now-Pay-Later installment lines or hydrated SPA cards) are annotated in a MutationObserver microtask before their first paint so they also render inline with zero layout shift.

When inline placement is genuinely unsafe (cramped/clipping containers, author `::after` pseudo-elements, already-painted late nodes, or unwrapped mid-sentence prose) or when a floating badge would cover surrounding text, logos, or controls, Cashmere never overlaps content. Users choose their preferred tight-space fallback:

- **Show on hover (default):** Adds a subtle paint-only dotted underline and reveals the **Time Cost** in a tooltip on hover/focus (zero overlap, zero layout shift).
- **Float in open space:** Searches `right → left → top → bottom` using DOM text/element collision detection and moves the floating badge to an unobstructed side, degrading to hover if all sides are crowded.
- **Show nothing:** Omits the **Cost Annotation** cleanly when there isn't unobstructed room.

## Considered Options

- **Unchecked floating badge fallback only:** Guarantees zero layout shift, but causes floating badges to cover adjacent text (for example, `"with Klarna"` beside an inline installment price) and feels visually jarring on inline pages.
- **Post-load inline DOM text rewriting / text-node splitting:** Simple to implement, but causes visible layout shift (CLS) and breaks React/Vue/SPA hydration and reconciliation.

## Consequences

- The content script separates price detection, per-node pre-paint timing (including open Shadow DOM observation), cramped-container detection, and content-collision-aware floating placement cleanly, with state transitions verified via TLA model checking (`annotation-lifecycle.tla.ts` and `floating-visibility.tla.ts`).
- Users can still choose **Floating badge**, **Replace price**, or **Hover-only** primary display modes, and configure tight-space behavior (**Show on hover**, **Float in open space**, or **Show nothing**).
