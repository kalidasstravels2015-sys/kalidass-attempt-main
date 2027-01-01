# Toll & Route Validation Standards

All route definitions, toll plaza mappings, and toll UI displays across the codebase must follow these validation rules so customer quotes are accurate from every pickup zone.

## 0. Google Routes API First (Mandatory Primary Routing & Toll Engine)
- **Always Use Google Routes API First:** Every route distance, driving duration, multi-stop leg breakdown, state-border crossing, and NHAI/TNRDC toll calculation MUST call **Google Routes API** (`computeGoogleRoute` in `src/lib/googleRoutes.js` / `/api/route-distance`) FIRST.
- **Zero Premature Fallbacks:** Never skip Google Routes API in favor of offline coordinate estimates (`computeOfflineMultiStopRoute`), bare `calculateUnifiedQuoteSync` without `routeData`, `search_web` distance guesses, or OSRM unless Google Routes API is genuinely unavailable (missing key or network failure).
- **Mandatory Multi-Stop Toll Calculation:** After `computeGoogleRoute` returns `legs` and polyline-matched `plazas`, always compute exact FASTag tolls via `calculateMultiStopToll` (multi-stop) or `calculateExactRouteToll` (single-stop). For 1-day trips with verified Google Routes plazas, include the verified NHAI FASTag toll line directly in the quote; only fall back to `Tolls Extra (at actuals)` if Google Routes API failed or returned unverified plazas.
- **Mandatory Google Routes `IN_FASTAG` Cross-Check Guard:** Always request `extraComputations: ['TOLLS']` with `tollPasses: ['IN_FASTAG']` in `computeGoogleRoute()`. Compare `matchedDbCarToll` vs `leg.googleFastagCarToll` per leg — if any leg gap exceeds ₹20, `calculateMultiStopToll` applies a class-scaled adjustment (`1.0×` Car, `1.62×` LCV, `3.38×` Bus) so newly commissioned plazas never underbill. Never guess a missing plaza name without checking polyline/steps.
- **Complete 4-State Toll Database Parity:** Maintain 100% active NHAI + State/TNRDC plaza coverage across **Tamil Nadu (`TN`), Andhra Pradesh (`AP`), Karnataka (`KA`), and Kerala (`KL`)** in `src/data/nhaiTollPlazas.json` (verified by `scripts/verify-4state-tolls.mjs`).

## 1. Multi-Zone Chennai Cross-Check (Mandatory Before Hardcoding `plazaIds`)
- Never hardcode `plazaIds` in `KNOWN_DESTINATIONS` (`src/utils/routeDistanceAndToll.js`) from a single default coordinate or assumption.
- Before adding or updating any destination's `plazaIds`, validate live OSRM driving routes from **multiple Chennai pickup zones**:
  - **Central / North-Central**: Chennai Central, Koyambedu, Anna Nagar
  - **West / Inner-South**: Porur, Guindy, T. Nagar
  - **North / Outer-West**: Avadi, Pattabiram (ORR), Madhavaram
  - **South / OMR**: Tambaram, Airport, Sholinganallur (OMR)
- `KNOWN_DESTINATIONS` `plazaIds` must reflect the **standard majority route** (e.g., `nemili-sriperumbudur` only for NH-48 Kanchipuram), never an optional bypass detour (like `vanagaram` on Chennai Bypass) unless the main route genuinely crosses it.

## 2. Plaza Matching Radius Discipline
- Keep `MATCH_RADIUS_METERS` tight (`<= 500` meters) in `src/utils/routeDistanceAndToll.js` so urban flyovers and cloverleaf interchanges (e.g., Maduravoyal NH-48 over Chennai Bypass) do not false-match nearby parallel or perpendicular toll plazas.
- Only increase `matchRadiusMeters` on an individual plaza in `src/data/nhaiTollPlazas.json` when verified against real OSRM geometry.
- Verify every plaza's `lat`/`lng` in `src/data/nhaiTollPlazas.json` sits directly on its active carriageway (`< 50 m` from live OSRM polyline on the toll road) while staying `> 500 m` from adjacent non-crossing corridors (e.g., Vanagaram at `13.043526, 80.149598` matches Chennai Bypass from Vadapalani/Ambattur without false-matching NH-48 Maduravoyal).
- **Dual-Carriageway Canopy Median Placement:** On divided urban/bypass plazas with adjacent toll-free service roads (e.g., `Vanagaram` at `13.04354, 80.14965`, `matchRadiusMeters: 16`), place `lat`/`lng` on the exact midpoint between Northbound and Southbound main toll canopies so both directions match (`~10 m`) while parallel toll-free service roads (`~30 m` away) never false-match.

## 3. Complete Toll Authority Coverage (NHAI + State / TNRDC)
- `src/data/nhaiTollPlazas.json` must include both **NHAI** plazas and active **State / TNRDC** toll plazas (such as Chennai Outer Ring Road plazas: `kolappancheri-orr` and `varadharajapuram-orr`) with verified `car`, `lcv`, and `bus` single & 24h return rates.

## 4. Transparent Clickable Toll Breakdown UI
- Whenever a verified toll total is shown in a booking or quotation UI (`BookingEngine.jsx`, etc.), `calculateExactRouteToll` must supply `plazaBreakdown` and the toll row/amount must be clickable (`aria-expanded`) to reveal:
  - Vehicle toll class & return rule (`One-Way` / `24h Return` / `Multi-Day`)
  - Each plaza's name, highway/corridor, single rate, 24h return rate, and applied charge

## 5. Vehicle Config Key Parity (`outstationFareHelper.js` ↔ `tariff_config.json`)
- Every `configKey` in `ENGINE_VEHICLE_MAP` (`src/utils/outstationFareHelper.js`) MUST match the exact key in `tariff_config.json` (`vehicles` or `tempo_fleet`, e.g., `'26-Seater Mini Bus / Force Tempo'`).
- Never allow a missing `configKey` to silently fall back to `'Swift Dzire'`; verify Coach/Mini Bus estimates whenever editing vehicle mappings or `tariff_config.json`.

## 6. Mandatory Full-Stack Tariff, SEO/AEO/GEO, Schema & LLM Sync
Whenever any destination's `minDailyKm`, `plazaIds`, or vehicle tariff changes, `npm run sync:pricing` alone is not sufficient — verify all 6 layers remain in sync:
1. **Core Calculation:** `src/utils/routeDistanceAndToll.js` + `src/utils/outstationFareHelper.js`
2. **Master & Engine Configs:** `src/data/tariff_config.json` (`tour_packages`) + `src/data/tourBookingConfigs.js` (`TOUR_CONFIGS`)
3. **Hero, Stay Rates & Schema:** `src/pages/services/[slug].astro` (desktop/mobile hero copy & `getPackageStayRates`) + `src/data/serviceDetails.json` (`tariff.rows`, `overview`, `metaTitle`, `metaDescription`, `faq`)
4. **ChatGPT Catalog:** `chatgpt-product-catalog.csv` — verify **both** the trailing `INR` price column **and** the description `Package Fare:` / `km` text match.
5. **AI Chat & LLM/GEO Files:** `functions/api/ai-chat.js`, `src/pages/api/ai-chat.ts`, `public/llms.txt`, `public/.well-known/llms.txt`, and `public/llms-full.txt`.
6. **Sync & Build Gate:** Always run `npm run sync:pricing`, `npm run verify:pricing`, and `npm run build`.
7. **Live Page Cross-Check Gate:** After building, verify the rendered page (Hero subtitle & 3 points, `BookingEngine` math & `+ Parking as per actual`, `#facts`, Fleet Card prices/baggage, `Includes`/`Excludes`, and JSON-LD `AggregateOffer`) to confirm zero price drift and zero contradictory claims across sections.

## 7. Physics-First Hill & Ghat Detection (Never Name-Only)
- Never rely solely on destination name/keyword matching for hill station or ghat charges. Google Places frequently returns Plus Codes (e.g., `JJ4H+663`), resorts, or sub-villages without the main hill name.
- Always resolve hill/ghat status in strict priority order:
  1. **Live Route Elevation & Climb (`detectHillFromRouteCoords`)**: Sample the final 35% of the OSRM route via DEM elevation, separating:
     - **Final-approach climb (last 25%):** `destElevationM >= 1050` or `(destElevationM >= 600 && tailClimbM >= 250)` — catches hill stations while excluding gradual plateaus (Bangalore, Hosur, Mysore) and foothills (Jolarpettai).
     - **Major ghat pass crossed en route (last 35%):** `maxApproachM >= 950 && fullClimbM >= 600 && (maxApproachM - destElevationM) >= 300` — catches valley destinations reached over a steep mountain pass (e.g., Sabarimala / Nilakkal / Pamba via Kumily–Peermade Western Ghats). Never widen the final-approach window alone without the valley-descent guard, or Bangalore will false-positive.
  2. **Coordinate Geofence (`HILL_STATION_ZONES`)**: Fallback when elevation API is unavailable.
  3. **Keyword Matching (`tariff_config.json`)**: Final fallback for text-only desk quotes without coordinates.
- **`KNOWN_DESTINATIONS` Short-Circuit Parity:** Any hill/ghat destination in `KNOWN_DESTINATIONS` (e.g., `sabarimala`, `nilakkal`, `pamba`) MUST declare `isHillStation: true` and `resolveExactRouteDistance()` must propagate `isHillStation: Boolean(matched.isHillStation)`, so the Chennai-origin short-circuit never drops hill charges or ghat AC rules.

## 8. End-to-End Route Execution & Cache Discipline
- Never claim a route/tariff fix works based on helper-only unit tests. Always execute `resolveExactRouteDistance` and `detectHillFromRouteCoords` end-to-end with realistic inputs — including text-only `"Chennai"` pickup, Plus Code / GPS `destCoords`, positive hill/ghat-pass cases (Nilakkal, Pamba, Yelagiri), and negative plateau/foothill/plains cases (Bangalore, Hosur, Mysore, Jolarpettai, Kochi).
- Send `originLat`/`originLng` and `destLat`/`destLng` independently whenever either coordinate is known; never require both to be non-null.
- Default Chennai text origins (`isChennaiOrigin`) to Chennai coordinates (`13.0827, 80.2707`) so client OSRM fallback never fails on Nominatim rate limits.
- Whenever the route result schema gains new pricing/classification fields (e.g., `isHillStation`, `destCoords`), bump `CACHE_PREFIX` in `src/utils/routeDistanceAndToll.js` so stale `sessionStorage` entries cannot cause underbilling.
- Whenever hill keywords or NHAI toll rates in `src/data/nhaiTollPlazas.json` change, run `npm run sync:pricing` **twice** (Pass 1 regenerates `src/data/nhaiTollPlazas.generated.js`; Pass 2 recomputes all tour fares & catalogs using the updated generated module), update any impacted snapshot totals in `scripts/verify-pricing-sync.mjs`, and confirm `npm run verify:corridor-tolls`, `npm run verify:pricing`, `npm run simulate:quotes`, and `npm run build` all pass.

## 9. Verified Parivahan State Permit & Border Tax Standards
- **Zero Fabricated or Guessed Permit Rates:** Never invent, estimate, or copy unverified interstate border tax rates into `src/data/tariff_config.json`, AI system prompts, or fare calculators. Every numeric rate in `state_permits` must be verified on the official Parivahan CheckPost portal (`services.parivahan.gov.in/checkpostv4`) using a representative fleet RC number and tracked in `docs/state_permit_audit_sheet.xlsx` as the source of truth.
- **Single Source of Truth (No Hardcoded Prompt Tables):** Never hardcode state permit rates in API/AI prompts (e.g., `src/pages/api/ai-chat.ts`) or UI copy. All calculators, WhatsApp bots, and AI endpoints must read dynamically from `tariff_config.json` (`state_permits`).
- **State-Specific Tax Mode & Validity Modeling:**
  - **Puducherry (`PY`):** Parivahan bills in `Tax Mode: DAYS` (1-day minimum). Multi-day trips must scale by trip days (`perDayRate × tripDays`), not as a flat 7-day fee.
  - **Andhra Pradesh (`AP`) & Telangana (`TS`):** Use the shortest official Parivahan short-term slab (7-day Weekly) as a flat per-trip slab for trips up to 7 days.
  - **Karnataka (`KA`) & Kerala (`KL`):** Match the shortest available Parivahan `Tax Mode` (`DAYS` vs. `WEEKLY`) per vehicle class as recorded in `docs/state_permit_audit_sheet.xlsx`.
- **Vehicle Category Parity:** Ensure `seats` and `category` (`sedan`, `suv`, `muv`, `tempo`, `coach`) stay consistent across `tariff_config.json`, `BookingEngine.jsx`, `bookingFareCalculator.ts`, and `masterTariff.js` (e.g., verify whether `Force Urbania` is `12+1` `tempo` or `16+1` `coach` before applying permit rates).
- **Transparent Customer Quotes:** Never default to vague *"Tolls & Permits Extra"* copy when verified NHAI TIS / TNRDC plaza tolls or Parivahan CheckPost receipts are available—always present itemized, receipt-backed amounts.
- **Unverified Coach/Tempo Permit RC-Check Guard:** Before quoting a fixed interstate permit for a Tempo Traveller or Coach (`tempo` / `coach`) whose `state_permits[state].breakdowns[category].verified` is not `true` in `tariff_config.json`, explicitly remind the operator to verify the exact assigned RC number on `services.parivahan.gov.in/checkpostv4` before locking a non-adjustable total.

## 10. Multi-Stop OSRM Snapping Protection & Server/Client Parity
- **Never Send 5+ Waypoints in One OSRM Request:** Public OSRM (`router.project-osrm.org/route/v1/driving`) triggers >130 km waypoint snapping jumps on multi-stop Chennai–South TN corridors (e.g., snapping Chennai near Cuddalore, dropping ~200+ km and skipping NH-32/NH-38 toll plazas). Always route multi-stop trips **per-leg via parallel 2-point OSRM calls** (`overview=full&geometries=geojson&alternatives=true`) evaluated with `evaluateOsrmCandidates()`.
- **Mandatory Snap & Physical Sanity Guards (Route + Table):**
  - Reject any OSRM `route` or `table` response where any `waypoints`, `sources`, or `destinations` entry has snap `distance > 15,000` meters.
  - Enforce a physical Haversine lower bound (`drivingKm >= haversineKm * 0.95` when straight-line distance > 25 km) on every leg, `table` matrix cell, and `/api/route-distance` client response — immediately suppress `optimizationSuggestion` whenever any matrix entry fails either check.
- **Server ↔ Client Parity (`functions/api/route-distance.js` ↔ `src/utils/routeDistanceAndToll.js`):**
  - Never fix a routing, geocoding, snap-guard, or toll-matching bug only in the client fallback (`resolveMultiStopViaClientOsrm`). Always update the primary Cloudflare Pages Function (`functions/api/route-distance.js`), reuse `evaluateOsrmCandidates`, `resolveCanonicalCityCoords`, and `pickBestNominatimCandidate` from `src/utils/routeDistanceAndToll.js`, and bump `CACHE_PREFIX` so stale `sessionStorage` quotes are invalidated.

## 11. Word-Boundary Destination Matching & Realistic Multi-Stop Duration Guardrails
- **Never Use Naive `.includes()` for Destination, City, State, or Hours Tables:**
  - Every lookup against `KNOWN_DESTINATIONS`, `ROUTE_REALISTIC_HOURS`, `COMMON_DISTANCES`, `CITY_COORDS`, `state_permits.keywords`, or outstation city lists MUST use **word-boundary matching** (`\b...\b`, longest-key-first) via `matchKnownDestination()`, `matchRouteRealisticHours()`, or `matchesDestinationKeyword()` in `src/utils/routeDistanceAndToll.js`.
  - Naive `.includes()` causes catastrophic false matches (e.g., `"Vadapalani, Chennai"` matching `"palani"` → 485 km / 2 days / 36 hrs; short state codes or city names colliding with local neighborhoods).
- **Scope Chennai-Origin Tables Strictly to Chennai Pickups:**
  - `KNOWN_DESTINATIONS` (`oneWayKm`, `roundTripKm`, `defaultDays`) and `ROUTE_REALISTIC_HOURS` represent distances and durations **from Chennai**.
  - Never apply their `defaultDays` or `ROUTE_REALISTIC_HOURS` minimums when `!isChennaiOrigin(pickup)` — non-Chennai origins (e.g., Coimbatore → Ooty, Madurai → Rameswaram) must compute minimum days/hours strictly from the resolved route distance (`Math.ceil(roundTripKm / 550)` days and `Math.round(roundTripKm / 35)` hrs).
- **Zero Premature Clamping on Synthetic Multi-Stop Placeholders:**
  - Never clamp `returnDateTime` or `minDays` using synthetic loading placeholders (such as `stopNames.length * 250` km) before the actual multi-stop route distance resolves.
  - Whenever an auto-adjusted return time was set (without manual user override) and the resolved route/destination later requires less time, automatically restore the smart default return time (`returnDateTime > smartRet || outstationDays > effectiveMinDaysForTrip`).
- **Regression Coverage for Substring Collisions:**
  - Whenever adding or editing route/duration/distance matching logic, verify negative collision cases (e.g., `"Vadapalani, Chennai"` ≠ `"Palani"`, local stop + nearby outstation stops staying 1 Day).
