# System Memory & Context Knowledge Base — Kalidass Travels

> **Full Document:** Please refer to the comprehensive [docs/06_MEMORY.md](./docs/06_MEMORY.md) for full Architecture Decision Records (ADRs), schema contracts, and domain memory.
> **Last Updated:** 2026-12-25

### Key Facts & Entity Parity (Canonical SSOT)

- **Operating Entity:** Kalidass Travels (Est. 2015)
- **Canonical Address:** `United Colony, BHEL Nagar, Medavakkam, Chennai - 600100, Tamil Nadu, India`
- **GPS Coordinates:** `12.9230328, 80.1840192` | **Maps:** `https://maps.app.goo.gl/i2LdJhWMi2ZgAiCa8`
- **Contact:** `+91 89395 39211` (Alt: `+91 63819 39769`, Dispatch: `+91 90923 03060`) | `kalidasstravels2015@gmail.com`
- **Tax & Registration:** GSTIN `33COVPM0531D1Z4` | MSME `UDYAM-TN-08-0018345` | UPI `saravn.appu@okhdfcbank` (`Saravanan K`)
- **Google Rating Parity:** `4.8★` (`22 reviews`) | Verified review link: `https://share.google/1IOq41QwMkhDJvrLY`
- **Services & Fleet:** Swift Dzire, Toyota Etios, Maruti Ertiga, Kia Carens, Toyota Innova, Innova Crysta, Innova Hycross, Tempo Traveller (12+1), Force Urbania (16+1), Mini Bus / Coaches, plus Acting Drivers & Mini Truck bookings.

### Architecture & Platform Stack

- **Frontend & Edge:** Astro SSG (`trailingSlash: 'always'`) + React Islands + Tailwind M3 deployed on **Cloudflare Pages** with Pages Functions (`functions/api/*`).
- **Backends & Data:** **Supabase** (`functions/api/_supabase.js`, bookings, dispatch, driver docs, leads, settlements, chat logs) + **Google Apps Script Webhook** (`scripts/google_apps_script.js`, always POST as `text/plain` to avoid CORS preflight) + Google Sheets sync.
- **Pricing & Routing SSOT:** `src/data/tariff_config.json` (master tariffs, policies, Parivahan-verified state permits) + `src/data/nhaiTollPlazas.json` (4-state TN/AP/KA/KL NHAI + TNRDC plazas).
- **Google Routes API First (Mandatory):** Always run `computeGoogleRoute` (`src/lib/googleRoutes.js` / `/api/route-distance`) with `IN_FASTAG` tolls and `calculateMultiStopToll`/`calculateExactRouteToll` (`src/utils/routeDistanceAndToll.js`) FIRST for every quote, distance, and toll. Never use offline fallbacks when Google Routes API is available.
- **AI, MCP & Cross-Surface Sync:**
  - Live endpoints: `/api/ai-chat`, `/api/ai-booking-request`, `/api/mcp` (Model Context Protocol server).
  - 6-surface sync managed via `npm run sync:pricing` & `npm run verify:pricing` (Website SSOT, JSON-LD/Microdata, `llms.txt`/`llms-full.txt`/`ai.txt`, ChatGPT Agent Builder + `chatgpt-product-catalog.csv`, GBP/Maps, Meta Business AI / WhatsApp KB + Meta Commerce Catalog).
- **Admin Console:** Single-operator 7-stage workflow (Enquiry ➔ Advance ➔ Assign Driver ➔ WhatsApp Duty Slips ➔ Live Tracking ➔ Close Trip & KM ➔ 5★ Google Review). Zero mock data policy. Admin PIN: `2015`. Supports Dark Mode (`src/pages/admin/*`, `src/components/admin/*`, audited by `tests/test_admin_dark_mode.spec.js`).

### Marketing & Operational Rules

- **Paid Ads Strategy (Google Ads):** **Search Phone Call Ads (Call-Only) strictly over Search Traffic Ads**, targeting **MAA Airport to Outstation Highway Transfers** (Vellore CMC/VIT, Pondicherry, Tirupati, Kumbakonam — ₹2,500 to ₹8,000+ high-ticket trips), not low-ticket local drops.
- **Visual & Technical Gotchas:** Never display rates in Logo Red (`#EC221F`). Always enforce trailing slashes. Always check `.agents/rules/` before modifying booking, toll, dispatch, or SEO code.
- **Strict Tone & Quotation Rules (Non-Negotiable — see `.agents/rules/communication-tone.md`):**
  1. **4th-Grade English:** Simple, clean words; short sentences (10–15 words max); no corporate buzzwords.
  2. **Cut and Dried:** No filler, no essays, no apologetic or sycophantic padding. Jump straight to facts, rates, and numbers.
  3. **Zero AI Hallucination:** Quote only verified rates from `src/data/tariff_config.json`:
     - **Outstation Round Trip (per-km + driver bata/day, min 250 km/day for cars, 300 km/day for Tempo):** Sedan (Dzire/Etios) ₹14/km + ₹500 bata | Ertiga ₹17/km + ₹700 bata | Kia Carens ₹19/km + ₹700 bata | Innova ₹20/km + ₹700 bata | Innova Crysta ₹22/km + ₹700 bata | Innova Hycross ₹24/km + ₹800 bata | Tempo 12+1 ₹24/km + ₹800 bata | Force Urbania 16+1 ₹38/km.
     - **1-Day Tour Packages (All-Inclusive with tolls & bata):** Verify exact current numbers in `src/data/tariff_config.json` (`tour_packages`) before quoting.
  4. **Restaurant-Bill Format:** Itemized car, bata, included km, tolls, GST (5%), and advance (₹500 for cars, ₹1,000 for Tempo/Urbania/Mini Bus).

See [docs/06_MEMORY.md](./docs/06_MEMORY.md) for full ADRs and system context.


