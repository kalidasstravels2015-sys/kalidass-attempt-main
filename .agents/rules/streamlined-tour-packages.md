# Streamlined Tour Package Architecture & SEO Preservation

When optimizing, refactoring, or adding tour package pages (`src/pages/services/[slug].astro`), follow these strict invariants to ensure high mobile conversion and 100% preservation of Schema.org rich snippets.

## Invariant 1: Schema.org Decoupling from Visual Presentation
- **Never couple Schema.org generation to visual DOM elements.**
- **No Standalone Tour/Route `.astro` Pages:** Every destination tour or outstation route page MUST live in `src/data/serviceDetails.json` and render through `src/pages/services/[slug].astro`. Never create one-off `src/pages/services/<destination>.astro` files.
- Structured data (`TaxiService`, `TouristTrip`, `Product`, `AggregateOffer`, `FAQPage`, `BreadcrumbList`) must always be synthesized directly from canonical backend data models (`serviceDetails.json`, `service.tariff.rows`, `PILGRIM_ROUTES`, and `service.faq`).
- Even if visual vehicle cards are replaced by an interactive booking engine or horizontal carousel, the `Product` schema with `AggregateOffer` and `TaxiService` offers MUST remain completely populated with valid pricing, currency, seller, and price specifications.

## Invariant 2: Centered-Header 50/50 Equal-Height Hero Standard
- **Backdrop**: Use a clean deep navy gradient (`bg-gradient-to-b from-[#041E49] via-[#062456] to-[#0B2D66]`). Never repeat the hero photo as a faded ghost watermark behind the cards.
- **Centered Top Header (Mobile + Desktop)**:
  - Render `<GoogleRatingBadge variant="dark" />` centered above a single visible `<h1>` (`[text-wrap:balance]`) and a concise 1-line subtitle spanning across both columns. Never duplicate the `<h1>` as a desktop `<div>`, and never add redundant top spec pills.
- **Desktop (`lg+`) 50/50 Equal-Height Split (`lg:col-span-6` / `lg:col-span-6`, `items-stretch`)**:
  - **Left Column**: Photo card filling available height (`flex-1`) with a dark-navy 3-column highlight strip (`bg-[#031636]/95`) anchored along the bottom so left and right cards share exact equal height.
  - **Right Column**: Floating white booking engine card positioned in the initial viewport above the fold.
- **Mobile (`<lg`) Compact Stack**:
  - Centered header → compact horizontal card (left photo thumbnail + right 3 stacked highlight points with each bold title directly above its sub-label to prevent orphan wraps) → white booking card immediately below.
- **Hero Media Rules (Single Destination Photo vs. Multi-Angle Vehicle Carousel)**:
  - **Tour, Pilgrimage & Destination Pages**: Show **ONLY ONE** crisp destination/temple photo in the hero. **NEVER** insert car/fleet studio cutouts into a tour hero carousel, and **NEVER** display a swipe hint when only one photo is shown (vehicles belong in the Fleet section below).
  - **Dedicated Vehicle Rental Pages** (e.g., `/mini-truck-rental-chennai/` with multiple real-world angles of the same physical vehicle): Use a native CSS scroll-snap carousel (`overscroll-behavior-x: contain`) with Previous/Next buttons, morphing pill/dot markers, `fetchpriority="high"` on Slide 1 + `loading="lazy" fetchpriority="low"` on Slide 2+, and a mobile swipe hint.
- **Google Maps Social Proof Parity**: Every landing and service page must include `<GoogleRatingBadge variant="dark" />` in the hero header and render `<Reviews />` (Google Maps Customer Experiences) on the page.
- **Scroll-Triggered Sticky Mode Switchers (`0.000 CLS`)**: When a page has a sticky tab/mode bar below the hero, keep it hidden (`opacity-0`, `invisible`, `inert`, `aria-hidden="true"`) while the hero is visible and reveal it as a `fixed` bar via `IntersectionObserver` only after scrolling past the hero—never show duplicate mode tabs directly underneath the booking card on load.

## Invariant 3: Calibrated `#facts` Direct Answer Block (Google AI / Rich Snippet)
- Include a cut-and-dried `<p data-speakable="true">` snippet directly answering user search intent (e.g., "What is the [Service] Fare & Inclusions?").
- Dynamic content: Must pull exact starting fares, km limits, and package-specific inclusions synced with `computeOutstationRoundTripEstimate()` / `BookingEngine.jsx` (never stale hardcoded figures).
- **Visible Inclusions & Exclusions:** Never hide `service.includes` / `service.excludes` behind `!hasDedicatedEngine`; keep them visible in HTML for both customers and LLM crawlers.
- 3-point or 4-point compact metric bar (`Distance`, `Travel Time`, `Starting Fare`, `Tolls & Permits`) without redundant vehicle price repetitions.

## Invariant 4: Mobile Scroll Space Compression
1. **Fleet Presentation**: Use horizontal snap-scroll carousels (`#fleet-carousel-track`) on mobile instead of stacking 5-6 tall vehicle cards vertically. Connect cards via "Select in Booking Engine ↑" buttons that dispatch custom events to the hero engine.
2. **Travel Guide Section**: Implement a 2-tab mobile switcher (`⏰ Timings & Dress Code` vs `🛕 Sthala Puranam & Tips`), reducing mobile vertical scrolling by ~600px.
3. **Conversion Banner Elimination**: Remove redundant full-width dark conversion banners at the bottom if sticky quick-nav and hero booking engines already provide clear conversion paths.
4. **Compare Table Placement**: Position the "Why Us vs Aggregators" comparison table below the itinerary and guide, directly preceding FAQs.

## Invariant 5: Full Group Fleet Coverage (Beyond 12-Seater)
- **Never stop fleet listings or tariff tables at 12-Seater Tempo Traveller.**
- For temple tours, family celebrations, and group outstation packages, include the full Master Tariff fleet when applicable:
  - Cars & MPVs: `Swift Dzire / Toyota Etios` (4+1), `Maruti Ertiga / XL6` (6+1), `Toyota Innova` (7+1), `Innova Crysta` (7+1)
  - Group Coaches: `12-Seater Tempo Traveller` (12+1), `14-Seater Tempo Traveller` (14+1), `17-Seater Tempo Traveller` (17+1), `Force Urbania (16+1 VIP)`, `20-Seater Grand Tempo` (20+1), `26-Seater Mini Bus` (26+1)
- Ensure `getVehicleBadge()` and `getVehicleBaggage()` in `[slug].astro` explicitly handle `Force Urbania` (`12 Bags`) and `26-Seater Mini Bus` (`20+ Bags`) instead of falling back to `2–3 Bags`.

## Invariant 6: Carousel Price Formatting, Subtext & Live Content Verification
- **Enable Carousel Mode:** Add every new tour slug in `src/pages/services/[slug].astro` to `hasDedicatedEngine` (and `isTempleTour` when applicable) so it renders the horizontal `#fleet-carousel-track` instead of the fallback 2-column grid.
- **Clean Single-Line Card Prices:** In `serviceDetails.json`, name the tariff price column header to match `totalCostIdx` (e.g., `Outstation Package Cost` or `Round-Trip Flat Cost`), place only the short fare (e.g., `₹8,200`) in that cell, and never start `Key Highlights` with `₹`.
- **Accurate Subtext:** Set `cardPriceSubtext` in `[slug].astro` to state whether tolls are included or extra (e.g., `550 Km Round Trip (Bata Inc., Tolls Extra)`).
- **Web-Verified Temple & Route Info:** Verify current temple darshan/pooja timings, dress codes, and highway/toll details via web search before finalizing `routePlan`, `travelGuide`, and `faq`.
- **Structured `travelGuide` & Official HR&CE Portals:** Always format `travelGuide` as a structured object (`history`, `timings`, `dressCode`, `tips`)—never a plain string—so the 4-card Darshan Guide populates cleanly. For Tamil Nadu temples, include `travelGuide.officialPortal` pointing to its dedicated **TN HR&CE (`hrce.tn.gov.in`)** page (`index_temple.php?tid=...`).

## Invariant 7: End-to-End New Tour Page Wiring Checklist
When adding a new tour package slug, wire it across all 8 touchpoints:
1. `src/data/serviceDetails.json` (routePlan, 10-vehicle Master Tariff rows, `travelGuide`, `faq`, SEO metadata).
2. `src/data/tourBookingConfigs.js` (`TOUR_CONFIGS[slug]` with `stateCode`, `minRealisticHours`, `recommendedHours`, and vehicle tiers).
3. `src/utils/routeDistanceAndToll.js` (`KNOWN_DESTINATIONS` and `ROUTE_REALISTIC_HOURS`).
4. `src/components/TourBookingEngine.jsx` (`isFixedTour`) & `src/components/BookingEngine.jsx` (`extractCityFromText`, fixed-tour check, `outstationCities`).
5. `src/pages/services/[slug].astro` (slug boolean, `isTempleTour`/`isWeekendTrip`, `hasDedicatedEngine`, `tourImages`, `serviceShortNames`, `PILGRIM_ROUTES`, `areas`, `dynamicPriceRange`, `cardPriceSubtext`).
6. `src/pages/og/[slug].jpg.ts` (`tourImages` entry) and `.webp` hero assets in both `src/assets/images/` and `public/images/`.
7. Hub pages: `src/pages/services/tours/temple-tours.astro` or `src/pages/services/tours/weekend-packages.astro`, plus `src/pages/services/tours/index.astro`.
8. Navigation: `src/layouts/Layout.astro` (desktop dropdown and mobile accordion).
9. AI Chat & Concierge: `src/pages/api/ai-chat.ts` (rates & action links) and `src/lib/aiConciergeEngine.ts` (`tourMap` & `DEST_NAMES_TA`).
