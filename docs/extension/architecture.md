# Architecture

The content script is a pipeline of small, **pure**, independently-testable units
orchestrated by one stateful controller. Pure units take strings/plain data and
return plain data — no DOM, no globals — so they are trivially unit-tested. Only the
controller and the renderer touch the live DOM.

```
                         ┌─────────────────────────────────────────────┐
                         │              EngineController                 │
                         │  (the only stateful, DOM-aware orchestrator)  │
                         └─────────────────────────────────────────────┘
   settings/snapshot ──▶  │            ▲ MutationObserver events
   (storage, watched)     │            │
                          ▼            │
   ┌───────────┐   ┌────────────┐   ┌───────────────┐   ┌──────────────┐
   │ Scheduler │──▶│ DOM Scanner│──▶│ Price Detector │──▶│   Renderer   │
   │ (coalesce │   │ (TreeWalker│   │  (pure parse + │   │ (Shadow-DOM  │
   │  + idle)  │   │  + frag.   │   │   FX convert)  │   │  badge inject│
   └───────────┘   │  grouping) │   └───────────────┘   │  + cleanup)  │
                   └────────────┘            │           └──────────────┘
                                             ▼
                                  ┌────────────────────┐
                                  │  Pure libraries     │
                                  │  • currency-registry│
                                  │  • number-parser    │
                                  │  • currency-resolver│
                                  │  • fx-table         │
                                  │  • wage / time-format│
                                  └────────────────────┘
```

## Data flow, one tick

1. The **scheduler** decides _when_ to run (idle time, coalesced bursts).
2. The **scanner** finds candidate text nodes (and stitches fragmented price runs)
   and yields `{ anchor, matches }` work items without mutating anything.
3. The **price-detector** (called inside the scanner) parses prices from the text
   and tags each with a resolved currency code.
4. The controller turns each match into badge content (FX convert → threshold →
   work-time → format).
5. The **renderer** injects a Shadow-DOM badge as a sibling of the price node and
   records what it annotated.

The controller wires these together and owns all lifecycle/teardown.

## Where each piece lives

Everything is under [`apps/extension/lib/engine/`](../../apps/extension/lib/engine)
unless noted.

| Concern                              | File                           | Pure?       |
| ------------------------------------ | ------------------------------ | ----------- |
| Currency metadata, symbols, decimals | `currency-registry.ts`         | ✅          |
| Locale-aware number parsing          | `number-parser.ts`             | ✅          |
| Ambiguous-symbol → ISO code          | `currency-resolver.ts`         | ✅          |
| Find prices in a string              | `price-detector.ts`            | ✅          |
| Bundled FX table + conversion        | `fx-table.ts`                  | ✅          |
| Work-time math                       | `../wage.ts`                   | ✅          |
| Badge text / aria label              | `time-format.ts`               | ✅          |
| Price → badge content glue           | `badge.ts`                     | ✅          |
| DOM walking + fragment grouping      | `dom-scanner.ts`               | DOM         |
| Shadow-DOM badge injection           | `renderer.ts`                  | DOM         |
| Coalescing + blacklist               | `scheduler.ts`                 | DOM         |
| Orchestration / lifecycle            | `engine-controller.ts`         | DOM         |
| Content-script entrypoint            | `../../entrypoints/content.ts` | DOM         |
| Settings shape + storage             | `../settings.ts`               | mostly pure |
| Wage resolution + snapshot           | `../account.ts`                | mostly pure |

Keeping units 1–8 pure is what makes the test-first mandate cheap: the genuinely
tricky logic (number formats, ambiguity, FX, fragmentation decisions) lives in
functions that take data and return data.

## Design rules that hold everywhere

- **Never mutate a price's own text node.** Badges are inserted as _siblings_; we
  never call `splitText`, because frameworks keep references to those text nodes.
- **Never touch inputs/editable/structural elements** (`input`, `textarea`,
  `select`, `option`, `contenteditable`, `script`, `style`).
- **Never re-scan the whole document on a mutation.** Only changed subtrees are
  re-processed, on idle time.
- **The resolved wage rate is opaque.** Net vs gross is decided upstream (the
  account snapshot); the engine just divides by it.
