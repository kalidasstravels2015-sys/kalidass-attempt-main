---
name: cross-surface-ssot-sync
description: >-
  Synchronize Kalidass Travels pricing, policies, NAP address, geo coordinates,
  and Google review counts across all 6 surfaces: Website SSOT, JSON-LD/Microdata
  schemas, AI/LLM discovery files, ChatGPT Agent Builder + CSV catalog,
  Google Business Profile / Google Maps, and Meta Business AI / WhatsApp KB +
  Meta Commerce Catalog. Use when tariffs, policies, NAP, or listings are out of sync.
---

# Cross-Surface SSOT Sync (6-Surface Parity Runbook)

## Canonical Sources
- **Pricing & Fleet:** `src/data/tariff_config.json`, `src/utils/airportTransferFare.js`, `src/utils/outstationFareHelper.js`, `src/data/serviceDetails.json`
- **Policies:** `RULES.md` (1-Day Toll Invariant, ₹500 car / ₹1,000 Tempo advance, One-Way ≤7 seats only, Razorpay EMI/Pay Later)
- **Entity / NAP:** `.agents/rules/canonical-nap-and-entity-parity.md`

## Step-by-Step Procedure

1. **Audit Drift First:**
   - Check for legacy NAP/geo leaks (`Ponniamman|Annamalai Nagar|4/220|12\.9171|80\.1923`) across `src/`, `public/`, `docs/`, and `scripts/`.
   - Check `reviewCount` / `ratingValue` across `src/layouts/Layout.astro`, `src/pages/fleet.astro`, `public/llms*.txt`, `public/ai.txt`, and `docs/chatgpt-agent-builder-sync.md`.
   - Run `node scripts/verify-pricing-sync.mjs`.

2. **Sync Website & Tariff Files:**
   - Edit `src/data/tariff_config.json` (master SSOT) and run `node scripts/sync-all-pricing.mjs` to regenerate `src/data/tariffConfig.generated.js`, `src/data/serviceDetails.json`, `chatgpt-product-catalog.csv`, `public/llms.txt`, `public/llms-full.txt`, `public/.well-known/llms.txt`, and `public/openapi.json`.
   - Ensure `src/layouts/Layout.astro`, legal/contact pages, and `src/utils/airportTransferFare.js` match canonical NAP, geo, and ratings.

3. **Sync AI Discovery & ChatGPT Business:**
   - Verify `public/llms.txt`, `public/llms-full.txt`, `public/.well-known/llms.txt`, `public/ai.txt`, `public/openapi.json`, and `scripts/update_sitemap_llm_ai.mjs` all match canonical NAP, geo, rating, and pricing.
   - Update `docs/chatgpt-agent-builder-sync.md` (Instructions + Business Info) to match `tariff_config.json` and `chatgpt-product-catalog.csv`.

4. **Sync Google Maps / GBP Copy-Paste Kit:**
   - Update `docs/google-business-profile-sync.md` with exact current prices, titles, descriptions, URLs, 750-char business description, and Q&A pairs for Google Business Profile Manager & Booking Options.

5. **Sync Meta Business AI / WhatsApp KB & Commerce Catalog:**
   - Ensure `meta-product-catalog.csv` is regenerated via `node scripts/sync-all-pricing.mjs`.
   - Update `docs/meta-ai-business-sync.md` and `docs/whatsapp-meta-ai-kb/*.txt`, then run `node scripts/build-meta-ai-kb-pdfs.mjs` to regenerate all 5 PDFs for Meta Business Suite / WhatsApp Business AI upload.
   - Verify `public/robots.txt` allows `Meta-WebIndexer`, `Meta-ExternalAgent`, `Meta-ExternalFetcher`, `FacebookBot`, and `facebookexternalhit`.

6. **Mandatory Verification Gate:**
   Run all checks and confirm 0 errors:
   ```powershell
   node scripts/verify-pricing-sync.mjs
   node scripts/simulate_real_quotes.mjs
   npm run build
   node scripts/audit_dist_schemas.cjs
   node tests/validate_schemas.cjs
   ```
