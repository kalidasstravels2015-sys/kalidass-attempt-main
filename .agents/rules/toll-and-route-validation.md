# Toll & Route Validation Standards

All route definitions, toll plaza mappings, and toll UI displays across the codebase must follow these validation rules so customer quotes are accurate from every pickup zone.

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
  1. **Live Route Elevation & Climb (`detectHillFromRouteCoords`)**: Sample the approach segment of the OSRM route via DEM elevation (`destElevationM >= 1050`, or `destElevationM >= 600 && hillClimbM >= 250`) so steep ghats are caught anywhere while gradual highway plateaus (Bangalore, Hosur) and foothills (Jolarpettai) are excluded.
  2. **Coordinate Geofence (`HILL_STATION_ZONES`)**: Fallback when elevation API is unavailable.
  3. **Keyword Matching (`tariff_config.json`)**: Final fallback for text-only desk quotes without coordinates.

## 8. End-to-End Route Execution & Cache Discipline
- Never claim a route/tariff fix works based on helper-only unit tests. Always execute `resolveExactRouteDistance` end-to-end with realistic inputs (including default text-only `"Chennai"` pickup where `originCoords` is `null` + Plus Code `destCoords`, and both positive hill cases and negative plateau/foothill cases).
- Send `originLat`/`originLng` and `destLat`/`destLng` independently whenever either coordinate is known; never require both to be non-null.
- Default Chennai text origins (`isChennaiOrigin`) to Chennai coordinates (`13.0827, 80.2707`) so client OSRM fallback never fails on Nominatim rate limits.
- Whenever the route result schema gains new pricing/classification fields (e.g., `isHillStation`, `destCoords`), bump `CACHE_PREFIX` in `src/utils/routeDistanceAndToll.js` so stale `sessionStorage` entries cannot cause underbilling.

## 9. Verified Parivahan State Permit & Border Tax Standards
- **Zero Fabricated or Guessed Permit Rates:** Never invent, estimate, or copy unverified interstate border tax rates into `src/data/tariff_config.json`, AI system prompts, or fare calculators. Every numeric rate in `state_permits` must be verified on the official Parivahan CheckPost portal (`services.parivahan.gov.in/checkpostv4`) using a representative fleet RC number and tracked in `docs/state_permit_audit_sheet.xlsx` as the source of truth.
- **Single Source of Truth (No Hardcoded Prompt Tables):** Never hardcode state permit rates in API/AI prompts (e.g., `src/pages/api/ai-chat.ts`) or UI copy. All calculators, WhatsApp bots, and AI endpoints must read dynamically from `tariff_config.json` (`state_permits`).
- **State-Specific Tax Mode & Validity Modeling:**
  - **Puducherry (`PY`):** Parivahan bills in `Tax Mode: DAYS` (1-day minimum). Multi-day trips must scale by trip days (`perDayRate × tripDays`), not as a flat 7-day fee.
  - **Andhra Pradesh (`AP`) & Telangana (`TS`):** Use the shortest official Parivahan short-term slab (7-day Weekly) as a flat per-trip slab for trips up to 7 days.
  - **Karnataka (`KA`) & Kerala (`KL`):** Match the shortest available Parivahan `Tax Mode` (`DAYS` vs. `WEEKLY`) per vehicle class as recorded in `docs/state_permit_audit_sheet.xlsx`.
- **Vehicle Category Parity:** Ensure `seats` and `category` (`sedan`, `suv`, `muv`, `tempo`, `coach`) stay consistent across `tariff_config.json`, `BookingEngine.jsx`, `bookingFareCalculator.ts`, and `masterTariff.js` (e.g., verify whether `Force Urbania` is `12+1` `tempo` or `16+1` `coach` before applying permit rates).
- **Transparent Customer Quotes:** Never default to vague *"Tolls & Permits Extra"* copy when verified NHAI TIS / TNRDC plaza tolls or Parivahan CheckPost receipts are available—always present itemized, receipt-backed amounts.

## 10. Multi-Stop OSRM Snapping Protection & Server/Client Parity
- **Never Send 5+ Waypoints in One OSRM Request:** Public OSRM (`router.project-osrm.org/route/v1/driving`) triggers >130 km waypoint snapping jumps on multi-stop Chennai–South TN corridors (e.g., snapping Chennai near Cuddalore, dropping ~200+ km and skipping NH-32/NH-38 toll plazas). Always route multi-stop trips **per-leg via parallel 2-point OSRM calls** (`overview=full&geometries=geojson&alternatives=true`) evaluated with `evaluateOsrmCandidates()`.
- **Mandatory Snap & Physical Sanity Guards (Route + Table):**
  - Reject any OSRM `route` or `table` response where any `waypoints`, `sources`, or `destinations` entry has snap `distance > 15,000` meters.
  - Enforce a physical Haversine lower bound (`drivingKm >= haversineKm * 0.95` when straight-line distance > 25 km) on every leg, `table` matrix cell, and `/api/route-distance` client response — immediately suppress `optimizationSuggestion` whenever any matrix entry fails either check.
- **Server ↔ Client Parity (`functions/api/route-distance.js` ↔ `src/utils/routeDistanceAndToll.js`):**
  - Never fix a routing, geocoding, snap-guard, or toll-matching bug only in the client fallback (`resolveMultiStopViaClientOsrm`). Always update the primary Cloudflare Pages Function (`functions/api/route-distance.js`), reuse `evaluateOsrmCandidates`, `resolveCanonicalCityCoords`, and `pickBestNominatimCandidate` from `src/utils/routeDistanceAndToll.js`, and bump `CACHE_PREFIX` so stale `sessionStorage` quotes are invalidated.
