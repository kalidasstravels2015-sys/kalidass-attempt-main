# System Memory & Context Knowledge Base

## Project: Kalidass Travels

**Document Version:** 2.0.0  
**Last Updated:** 2026-12-25  
**Status:** Permanent Living Memory Document  
**Maintained By:** Lead Architect & Agentic AI Pair Programmers

---

## 1. Business Context & Canonical Entity Identity

- **Company Name:** Kalidass Travels (Est. 2015)
- **Canonical Registered Address:** `United Colony, BHEL Nagar, Medavakkam, Chennai - 600100, Tamil Nadu, India` *(Strictly forbid legacy `No. 4/220, Ponniamman Kovil Street, Annamalai Nagar`)*
- **Canonical GPS Coordinates:** `12.9230328, 80.1840192` *(Strictly forbid legacy `12.9171, 80.1923`)*
- **Google Maps URL:** `https://maps.app.goo.gl/i2LdJhWMi2ZgAiCa8`
- **Primary Support / WhatsApp:** `+91 89395 39211` (Alternate: `+91 63819 39769`, Dispatch: `+91 90923 03060`)
- **Official Email:** `kalidasstravels2015@gmail.com`
- **Production Domain:** `https://kalidasstravels.in/`
- **Tax, MSME & Payment:** GSTIN `33COVPM0531D1Z4` | MSME `UDYAM-TN-08-0018345` | UPI `saravn.appu@okhdfcbank` (`Saravanan K`) | GST `5%`
- **Google Rating Parity:** `4.8★`, `22 reviews` (as of 2026-12-22) | Verified Review Link: `https://share.google/1IOq41QwMkhDJvrLY`
- **Fleet Lineup (Master SSOT: `src/data/tariff_config.json`):**
  1. **Swift Dzire** (Sedan, 4+1, ₹14/km RT, ₹16/km OW, ₹500 bata)
  2. **Toyota Etios** (Sedan, 4+1, ₹14/km RT, ₹16/km OW, ₹500 bata)
  3. **Maruti Ertiga** (SUV, 6+1, ₹17/km RT, ₹19/km OW, ₹700 bata)
  4. **Kia Carens** (SUV, 6+1, ₹19/km RT, ₹21/km OW, ₹700 bata)
  5. **Toyota Innova** (MUV, 7+1, ₹20/km RT, ₹22/km OW, ₹700 bata)
  6. **Toyota Innova Crysta** (MUV, 7+1, ₹22/km RT, ₹25/km OW, ₹700 bata)
  7. **Toyota Innova Hycross** (MUV, 6+1, ₹24/km RT, ₹27/km OW, ₹800 bata)
  8. **Tempo Traveller** (12+1, ₹24/km RT, ₹26/km OW, ₹800 bata, min 300 km/day)
  9. **Force Urbania** (16+1, ₹38/km RT) & Mini Bus / Coaches
  - **Additional Verticals:** Acting Drivers & Mini Truck Bookings.

---

## 2. Architecture Decision Records (ADRs)

### ADR-001: Adoption of Astro Islands Architecture on Cloudflare Pages

- **Context:** The site was evaluated for Next.js vs. Astro vs. plain HTML.
- **Decision:** Use Astro SSG (`trailingSlash: 'always'`) with React Islands and Cloudflare Pages Functions (`functions/api/*`).
- **Rationale:** 95% of a travel website's pages are content-heavy and static (destination guides, temple packages, tariff tables, fleet profiles). Astro compiles this content to zero-JS static HTML for high mobile LCP and SEO, while interactive islands (`BookingEngine.jsx`, Admin Dispatch Desk) and edge API functions handle live quotes, AI chat, MCP, and operations.

### ADR-002: Hybrid Supabase + Google Apps Script Operations Backend

- **Context:** Started with Google Apps Script (`scripts/google_apps_script.js`) writing to Google Sheets & Calendar, then expanded to need structured dispatch, driver documents, settlements, chat logs, and real-time admin views.
- **Decision:** Use **Supabase** (`functions/api/_supabase.js` powering `/api/admin/bookings`, `/api/admin/dispatch`, `/api/admin/driver-docs`, `/api/admin/duty-slips`, `/api/admin/leads`, `/api/admin/settlements`, `/api/admin/chat-logs`) alongside Google Apps Script webhook sync.
- **Rationale:** Combines reliable relational storage and secure admin operations with zero-friction Sheets visibility for dispatch.

### ADR-003: WhatsApp Click-to-Chat Deep Linking as Primary Funnel

- **Context:** South Indian travel customers prefer direct human validation, driver confirmation, and quick itinerary tweaks before paying an advance.
- **Decision:** Funnel quotation results directly into a pre-composed WhatsApp message to `+91 89395 39211` alongside structured booking/AI request endpoints (`/api/record-booking`, `/api/ai-booking-request`).
- **Rationale:** Maximizes conversion and builds immediate trust without mandatory upfront payment walls.

### ADR-004: Google Routes API First + 4-State NHAI/TNRDC Toll & Parivahan Permit Engine

- **Context:** Offline Haversine estimates and multi-waypoint public OSRM calls caused waypoint snapping bugs, missed toll plazas, and inaccurate hill/border calculations.
- **Decision:** Mandate **Google Routes API** (`computeGoogleRoute` in `src/lib/googleRoutes.js` / `/api/route-distance`) with `extraComputations: ['TOLLS']` (`IN_FASTAG`) as the primary engine, cross-checked against our 4-state (`TN`, `AP`, `KA`, `KL`) NHAI + TNRDC toll plaza database (`src/data/nhaiTollPlazas.json`), physics-first DEM elevation hill/ghat detection, and Parivahan-verified `state_permits` in `src/data/tariff_config.json`.
- **Rationale:** Delivers itemized, receipt-backed tolls, permits, and accurate multi-stop distances across South India without underbilling. See `.agents/rules/toll-and-route-validation.md`.

### ADR-005: Paid Advertising Strategy — Search Phone Call (Call-Only) Over Web Traffic Ads

- **Context:** Evaluated Google Ads campaign performance targeting **Chennai Airport (MAA) to Outstation Highway Transfers** (Campaign: `Search - Chennai Airport Transfers`, Oct 2026). Standard web traffic ads burned **₹1,000 with 0 conversions** (~₹23/click).
- **Decision:** Mandate **Search Phone Call Ads (Call-Only Campaigns)** targeting high-ticket outstation corridors from MAA (Vellore CMC/VIT, Pondicherry/Auroville, Tirupati Balaji, Kumbakonam — ₹2,500 to ₹8,000+), strictly excluding low-ticket local city drops.
- **Rationale:** A single closed outstation booking covers ad spend; travelers arriving with luggage/families convert far higher over a direct phone call (`+91 89395 39211`).

### ADR-006: Cross-Surface SSOT Sync & AI Discovery (MCP + LLMs + Catalogs)

- **Context:** Kalidass Travels is surfaced across website pages, Google rich results, ChatGPT Agent Builder / Custom GPTs, Meta Business AI / WhatsApp, Google Business Profile, and MCP clients.
- **Decision:** Treat `src/data/tariff_config.json` as the Single Source of Truth and synchronize all 6 surfaces via `npm run sync:pricing` and `npm run verify:pricing`, exposing `/api/ai-chat`, `/api/ai-booking-request`, `/api/mcp`, `public/llms.txt`, `public/llms-full.txt`, `public/ai.txt`, `chatgpt-product-catalog.csv`, and Meta KB PDFs.
- **Rationale:** Prevents price drift, policy contradictions, and stale entity data across web, search, and AI assistants.

### ADR-007: Admin Operations Console & Dark Mode Standards

- **Context:** Single-operator dispatch console (`src/pages/admin/*`, `src/components/admin/*`, PIN `2015`, zero mock data) is used day and night for 7-stage trip management.
- **Decision:** Maintain full light/dark theme parity across all admin desks and modals (`CleanOperationsDesk`, `FastQuoteDesk`, `FleetDirectoryDesk`, `DirectBookingIntakeForm`, `VehicleCalendarView`, `AssignDriverModal`, etc.) verified by `tests/test_admin_dark_mode.spec.js`.

---

## 3. Critical System Gotchas & Engineering Quirks

1. **Google Apps Script CORS Workaround:** Always POST with `Content-Type: text/plain;charset=utf-8` containing `JSON.stringify(payload)` so browsers skip `OPTIONS` preflight.
2. **Mobile Virtual Keyboard & Modal Layout:** Use `useVirtualKeyboard` (`max-h-[85vh]`, `overflow-y-auto`) so mobile keyboards never hide modal actions.
3. **Trailing Slash Enforcement:** `astro.config.mjs` enforces `trailingSlash: 'always'`. All internal links must end with `/`.
4. **Rate Presentation Rule:** Logo Red (`#EC221F`) is **strictly forbidden** on price tags, rate charts, and calculation summaries.
5. **Word-Boundary Destination Matching:** Never use naive `.includes()` on destination/city/state tables (prevents `"Vadapalani"` falsely matching `"Palani"`).
6. **Env & Secrets on New Machines:** `.env` (including `GOOGLE_ROUTES_API_KEY` and Supabase credentials) is gitignored and must be copied securely when setting up a new computer.

---

## 4. Strict Tone & Quotation Rules (Non-Negotiable)

Full rules live in `.agents/rules/communication-tone.md`:

1. **4th-Grade English:** Simple, clear words; short sentences (10–15 words max). No corporate buzzwords or flowery fluff.
2. **Cut and Dried:** Start immediately with the answer. No filler, no essays, no apologetic or sycophantic padding.
3. **Zero AI Hallucination:** Quote only verified rates from `src/data/tariff_config.json` and live Google Routes API toll/distance outputs. Never invent fares, km limits, or discounts.
4. **Restaurant-Bill Format:** Itemized car hire, included km, driver bata, verified tolls/permits, GST (5%), and booking advance (₹500 for cars, ₹1,000 for Tempo/Urbania/Mini Bus).

