# Store metadata

Last updated: 2027-01-02

## Listing

- Name: Cashmere
- Summary: See the Time Cost of online Purchase Prices based on your Effective Wage. Free, open-source, and 100% offline.
- Subtitle: See prices in work time
- Description:

  Cashmere translates online Purchase Prices into the Time Cost required to afford them (for example, $29.99 (1h 32m)), calculated from your after-tax, all-in hourly Effective Wage.

  Built to stay out of your way: Cashmere activates automatically on shopping and pricing pages while staying completely asleep on banks, brokerages, email, docs, and news. You can override any site in one click, customize inline/floating/replace/hover display modes, and convert ~40 foreign currencies offline with zero network calls and zero layout shift.

  100% free, MIT open-source, offline, and private — your Effective Wage never leaves your browser's built-in sync storage.

- Category: Tools
- Language: en
- License: MIT
- Support email: jasonprocka@gmail.com
- Homepage: https://cashmere.procka.org
- Search terms: price converter, time cost, effective wage, mindful shopping, budgeting, hours worked, productivity

## Privacy and data use

- Privacy policy URL: https://cashmere.procka.org/privacy/
- Data collected: None. Cashmere makes zero network requests, contains zero analytics or telemetry, and stores only user preferences (Effective Wage, display settings, and Site Overrides) in browser storage.sync / storage.local.
- Firefox data collection: `browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`.

## Chrome Web Store

- Visibility: public

### Single purpose

Display the Time Cost of online Purchase Prices calculated from the user's Effective Wage.

### Permissions justification

- `storage`: Persists the user's Effective Wage, display preferences, and Site Overrides locally and across their own signed-in browsers via `storage.sync` with `storage.local` fallback.
- `activeTab`: Reads the current tab's hostname when the user opens the toolbar popup so they can toggle a 1-click Site Override for that domain.
- Content script match `http://*/*`, `https://*/*`: Allows Cashmere to detect shopping/pricing pages and render inline Cost Annotations pre-paint (zero layout shift) while staying asleep on non-shopping sites and until the user configures an Effective Wage.

Remote code: None. Cashmere executes only locally bundled JavaScript/CSS with zero remote code and zero network requests.

### Test instructions

1. Install Cashmere. Note the subtle `!` badge on the toolbar icon and confirm Cashmere stays asleep on webpages before setup.
2. Click the Cashmere toolbar icon, enter an Effective Wage (e.g. `25` USD), and click **Save & Wake Open Tabs**.
3. Visit any e-commerce product page or SaaS pricing page and observe inline Time Cost annotations next to Purchase Prices (e.g. `$25.00 (1h)`), while strikethrough "was" prices, `$0.00`/`Free`, and per-unit prices (`$0.14/oz`) are skipped.
4. Visit a banking or code-hosting site and confirm Cashmere stays asleep unless overridden via the popup's **Site Override** toggle.
5. Press `Alt+Shift+C` to toggle Cashmere off and back on globally.

## Firefox Add-ons

- Add-on ID: {a6ebc34d-bb58-444c-be12-d8a941fa5934}

### Reviewer notes

Build from source with Bun (`bun --version`) and Node (`node --version`):
run `bun install`, then `bun run build:firefox`. The upload is `apps/extension/dist/firefox`, byte for byte.

### Release notes

Initial Cashmere release on Firefox. Display the Time Cost of online Purchase Prices based on your Effective Wage, with inline/floating/replace/hover modes, 1-click Site Overrides, and ~40 bundled currencies.

## Version history

- 2.0.1 (2027-01-02): Hardened content-script, annotator, storage, and popup state machines; added serialized monotonic settings sync; fixed price parsing for Polish Zloty (zł), Czech Koruna (Kč), Peruvian Sol (S/), tight currency codes, fractional workday formatting, dual-currency symmetry, and floating-layout bounds/transforms; full popup keyboard accessibility (focus preservation, ARIA tablist/tabpanel + arrow-key navigation, checkbox labels, and `:focus-visible` focus rings); hardened canonical Wage Prompt.
- 2.0.0 (2026-12-28): Reused existing Chrome Web Store listing (`anhkcmapjhiiofpcgglfljphdgppilof`, previously 1.3.0) with Cashmere v2.0.0.
- 1.0.0 (unreleased): Initial Cashmere release.
