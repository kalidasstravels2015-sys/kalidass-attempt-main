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
