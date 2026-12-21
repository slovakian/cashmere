# Pre-paint inline Cost Annotations with automatic out-of-flow fallback

Cashmere's default display mode renders **Cost Annotations** inline beside each **Purchase Price** (for example, `$29.99 (1h 32m)`) by attaching them synchronously before the browser paints newly inserted elements and avoiding invasive mutations to framework-owned text nodes, while automatically falling back to an out-of-flow floating badge or hover tooltip in cramped containers where inline text would clip or shift surrounding layout. This preserves a native reading experience without violating Cashmere's hard rules against delayed pop-in, layout shift, or rendering suspension.

## Considered Options

- **Out-of-flow floating overlay only:** Guarantees zero layout shift everywhere, but feels less native than inline text on standard product listings; offered instead as a user preference.
- **Post-load inline DOM text rewriting:** Simple to implement, but causes visible layout shift (CLS) and breaks React/Vue/SPA hydration and reconciliation.

## Consequences

- The content script must separate price detection, pre-paint annotation timing, and cramped-container detection cleanly, and verify mutation/re-render state transitions (e.g. with TLA model checking).
- Users can still choose **Floating badge**, **Replace price**, or **Hover-only** modes in settings.
