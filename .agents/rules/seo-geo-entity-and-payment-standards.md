# Entity Identity, Razorpay EMI/Pay Later & Multi-Surface SEO/AEO/GEO Validation

All public pages, JSON-LD schemas, LLM discovery files, Cloudflare Pages Functions, and ChatGPT catalogs must strictly adhere to these canonical business facts and verification gates.

## 1. Canonical Legal Identity & NAP Invariant (Per Official Udyam Certificate)
- **Incorporation / Commencement Date:** Strictly **`09/04/2021`** (`foundingDate: "2021-04-09"` in Schema.org, `Est. 2021` / `Since 2021`, `5+ years` of operations). NEVER write `2015`, `2019`, or `11+ years` as the business founding year (official email remains `kalidasstravels2015@gmail.com`; individual chauffeur driving experience like `10+ years driving experience` is separate).
- **Registered Office Address:** `No. 4/220, E88, Ponniamman Kovil Street, Annamalai Nagar, Medavakkam, Chennai - 600100, Tamil Nadu, India` (`12.9171, 80.1923`). NEVER use stale `United Colony, BHEL Nagar`.
- **Legal IDs:** GSTIN `33COVPM0531D1Z4` | MSME `UDYAM-TN-08-0018345`.
- **Google Rating:** Use live verified **`4.8★ Google Rated (22 Reviews)`** — never hardcode `5.0★` or unverified `1,500+ 5-Star Reviews`. Whenever Google reviews or ratings change, run the `update-google-reviews` skill to sync all 6 surfaces (Schema, UI, SEO/OG, LLM/AI files, AI bots, and tests).
- **Authoritative `sameAs` Profiles:** Maintained centrally in `src/data/externalProfiles.json` (Google Maps, Justdial, TripAdvisor, Instagram) and injected into `Organization.sameAs` & `LocalBusiness.sameAs` in `src/layouts/Layout.astro`.

## 2. Flexible Payment, Razorpay EMI & Pay Later Margin Protection Policy
- **Direct UPI (`saravn.appu@okhdfcbank`) & Cash:** Strictly **0% extra fee**.
- **Razorpay Payment Link (No custom minimum trip amount from Kalidass Travels; subject to bank/provider eligibility):**
  - **Credit/Debit Card & Card EMI:** **~2.5% gateway convenience fee** at actuals (covers 2% MDR + 18% GST = 2.36% deduction).
  - **Pay Later (Amazon Pay Later, Simpl, LazyPay) & Cardless EMI (Bajaj Finserv):** **~3.5% gateway convenience fee** at actuals (covers 3% MDR + 18% GST = 3.54% deduction).
- **Zero Margin Loss & Full Transparency:** Never claim "0% fee" on Razorpay EMI/Pay Later links, and never hide gateway fees until after booking. Always disclose `0% on Direct UPI/Cash; ~2.5% Card/EMI, ~3.5% Pay Later/Bajaj Finserv at actuals`.

## 3. Mandatory Multi-Surface Sync & Zero-Premature-Validation Gate
Never declare a tariff, policy, or SEO/AEO/GEO update complete until **every** surface below is audited, synced, and verified:
1. **Astro Pages & JSON-LD:** `src/layouts/Layout.astro`, `src/pages/services/chennai-airport-taxi.astro`, `src/pages/services/outstation-cabs.astro`, `src/pages/services/tempo-traveller-rental-chennai.astro`, `src/pages/tariff.astro` (including `data-speakable="true"` blocks and `FAQPage` JSON-LD).
2. **LLM Discovery Files:** `public/llms.txt`, `public/.well-known/llms.txt`, `public/llms-full.txt`, `public/ai.txt`, `public/openapi.json`.
3. **ChatGPT Product Catalog (`chatgpt-product-catalog.csv`):** Verify ALL SKU prefixes — including `KT-TOUR-*`, `KT-SVC-*`, `KT-ROUTE-*`, `KT-HUB-*`, `KT-MAA-ZONE-*`, `KT-MAA-DROP-*`, `KT-WEDDING-*`, and `KT-CARGO-*` — are synced via `scripts/sync-all-pricing.mjs` with zero stale prices or copy.
4. **Live Cloudflare Pages Function (`functions/api/quote-summary.json.js`):** Because `astro.config.mjs` is a static build, dynamic API endpoints advertised in `openapi.json` MUST be backed by a pure-ESM Cloudflare Pages Function in `functions/api/` and tested for exact rupee parity (`base + bata + tolls + permit + mlcp + gst === totalFare`).
5. **ChatGPT Business Agent Doc (`docs/chatgpt-agent-builder-sync.md`):** Keep Block 1 strictly `< 8,000` characters and synced with `tariff_config.json` (e.g., Innova Crysta OW `₹25/km`, min drop `130 km`, Urbania/Tempo Round Trip ONLY, exact hill charges).
6. **Build & Independent Audit Commands (Mandatory Before Claiming Done):**
   - Run `npm run build` (executes `sync:pricing`, `verify:pricing`, `verify:quote-parser`, `simulate:quotes`, and `astro build`).
   - Run `node tests/validate_schemas.cjs` (must pass with `0 errors`).
   - Run a full-repo stale-string sweep checking for `United Colony`, `2015` (excluding email), `2019`, `11+ years`, `650.00 INR`, `5.0★`, `live flight tracking`, `flight radar`, `₹18/km` Innova, and `₹2,000 advance`.
7. **Post-Deploy IndexNow Ordering:** Only run `node scripts/submit-indexnow.mjs` **after** Cloudflare Pages production deploy is live and `https://kalidasstravels.in/k7d4s9t2r6a8v3e1l5s2c0h2e6n9n4a1i.txt` returns `HTTP 200` (running it before deploy causes Bing/IndexNow to cache a `404` and return `403`).
