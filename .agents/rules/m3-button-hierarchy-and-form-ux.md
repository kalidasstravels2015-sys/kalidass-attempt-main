# Google M3 Button Hierarchy, Progressive Form UX & Corridor SEO Standards

All calculators, booking engines, interactive cards, and corridor/guide pages across Kalidass Travels must follow these Google Material Design 3 (M3), Mobile UX, and Search/AEO/GEO/LLM invariants:

## 1. Material Design 3 Button Hierarchy (1 Primary CTA Rule)
- **Single High-Emphasis Primary Button:** Never stack multiple solid royal-blue (`bg-blue-600 text-white`) filled controls in the same mobile viewport. Reserve solid filled primary styling strictly for the **one** main submit/action CTA per card or screen.
- **Filled Tonal Segmented Controls & Chips:** Trip-type toggles (`Round Trip` / `One-Way`), filter pills, quick-route chips, and vehicle class selectors must use low-emphasis **M3 Filled Tonal** styling (`bg-blue-50 text-blue-900 border-blue-300/400 font-semibold` + leading `Check` icon) when active, so they clearly read as selected options rather than competing CTAs.

## 2. Clean CTA Typography (Zero Arrow Suffixes or Glyph Clutter)
- **No Trailing Arrow Characters (`→`, `➔`, `->`) or Arrow Icons on Primary CTAs:** Keep primary submit, calculate, and booking button labels clean, direct, and plain-text (e.g., `Calculate Toll & Permit`, `View Instant Fare`, `Book on WhatsApp` — never `Calculate Toll & Permit →` or `View Instant Fare →`).

## 3. Progressive Disclosure & Mobile Form Ergonomics (Hick's Law)
- **Minimal Initial Inputs:** Ask only for strictly required fields upfront (e.g., `From` + `To` + trip type + compact vehicle class). Defer secondary modifiers (`Days` stepper, `Own Car vs Yellow Board`, full 5-vehicle comparison cards) to the live-reactive **Results** view.
- **Conditional Utility Controls:** Hide `Swap` until both origin and destination fields contain text.
- **Single-Row Quick Chips:** `Popular:` / quick-pick chips must sit in a single horizontal scrollable row (`flex-nowrap overflow-x-auto no-scrollbar`) — never wrap onto an awkward orphan second line.
- **Desktop-Only Carousel Arrows:** Hide `<` and `>` carousel scroll buttons on mobile (`hidden sm:flex`) where horizontal swipe + mobile swipe hints (`RULES.md` §18) are active.

## 4. Plain-English Vehicle Class Labels (Zero NHAI / Industry Jargon)
- Never display internal/statutory abbreviations such as `LCV`, `12S–17S`, or `Class 1/2/3` on customer-facing vehicle selector buttons.
- Always use consistent, everyday seating labels:
  - `Car / SUV` (`4–7 Seats`)
  - `Tempo` (`12–17 Seats`)
  - `Mini Bus` (`21–26 Seats`)

## 5. Zero Floating FAB Overlap on Interactive Forms
- Any interactive calculator or booking form card must set `data-rate-summary-visible="true"` on `document.documentElement` via `IntersectionObserver` across **both** its form view and results view whenever the card is in the viewport, ensuring the global floating Call & WhatsApp FABs (`#floating-actions-container`) never overlap primary submit buttons on mobile.

## 6. Hybrid Format for Route & Corridor Pages (SEO + AEO + GEO + LLM)
- Dedicated corridor/guide pages (e.g., `/toll-charges/[slug]/`) must combine:
  1. **Interactive Hub UX Above the Fold:** Compact header + pre-loaded interactive calculator (`initialViewMode="results"`) matching `/toll-and-permit/`.
  2. **Static SSR Crawlability Directly Below:** Direct Answer summary (`data-speakable="true"`, `<time datetime="...">`), semantic `<dl>` key facts, sticky-column HTML `<table>` (`<caption>`, `scope="col"`/`scope="row"`, mobile swipe hint), and route-specific FAQs.
  3. **Unified JSON-LD `@graph`:** Merge `WebPage` (`#webpage`) with `about: Trip`, `mainEntity: #dataset`, `Dataset` (`variableMeasured`, `spatialCoverage`, `temporalCoverage`), ordered `ItemList`, `WebApplication`, and `FAQPage`. Never emit an orphaned standalone `SpeakableSpecification` (rely on `Layout.astro`'s `WebPage.speakable`).

## 7. Smart Contextual Focus Management — Universal Across All Interactive UI (Google web.dev / M3 / WCAG 2.2)
Applies to **every interactive form, search bar, modal/dialog, filter bar, calculator, admin/dispatch tool, and booking engine** across the entire site—not just booking forms:
- **Zero Page-Load Autofocus:** Never auto-focus inputs on initial page load or URL prefill (prevents mobile soft-keyboard hero coverage and screen-reader hijacking).
- **Next Empty Required Field Progression:** Only move focus programmatically in direct response to a user action, and never steal focus if all required fields are already filled or the user is actively typing elsewhere:
  - Completing a field via quick-pick chip, preset pill, autocomplete, GPS, or map picker → if another required input is still empty, advance focus to the next empty required field (e.g., clicking a `Popular:` destination chip → empty `Pickup Location`; completing `Pickup Location` → empty `Destination`).
  - Clicking any Clear (`×`) button, `+ Add` row/stop button, opening a search/modal trigger explicitly invoked by the user, or hitting a Submit validation error (`RULES.md` §17) → focus the target or first-invalid input immediately.
  - Switching tabs (`role="tab"`) → preserve WAI-ARIA Tabs focus on the active tab (never auto-focus inputs on mobile tab switches).
- **Desktop vs. Touch Keyboard Guard:** Detect fine pointers via `window.matchMedia('(pointer: fine)').matches`. Focus immediately on desktop; on touch devices (`pointer: coarse`), avoid popping the virtual keyboard after non-typing selections (chips, GPS, autocomplete, toggles) if it could cover newly revealed feedback banners—smoothly scroll into view and apply a brief M3 highlight ring instead, reserving immediate mobile focus for explicit typing intents (`+ Add`, Clear `×`, Submit validation, explicit search open).
- **Scroll Safety & Accessibility:** Use `el.focus({ preventScroll: true })` when visible; otherwise scroll smoothly (`block: 'center'`, respecting `prefers-reduced-motion: reduce`) to avoid sticky-header overlap (WCAG 2.4.11). Pair focus moves with an `aria-live="polite"` status announcement and maintain high-contrast `:focus-visible` rings.
