---
name: update-google-reviews
description: >-
  Use this skill whenever the user says Google reviews or ratings are updated,
  shares a Google Maps review screenshot, or asks to sync a new rating, review
  count, or customer review across schema/structured data, UI components,
  SEO/AEO/OG metadata, llms.txt/ai.txt, AI bots, and tests.
---

# Update Google Reviews Across All Surfaces

When Google Maps rating, total review count, or featured customer reviews change, update **every** surface below in one sweep so Schema.org JSON-LD, visible UI, OG images, LLM discovery files, and AI bots remain 100% consistent.

## 1. Extract Verified Inputs
From the user's message or Google Maps screenshot, record:
- `RATING` (e.g. `4.8`)
- `COUNT` (e.g. `20`)
- Any new 5★ review(s): `name`, `rating`, `quote` (role: `"Google Maps Review"`)

## 2. Update All 6 Surfaces

### Surface 1: Schema / Structured Data (JSON-LD)
Update `aggregateRating.ratingValue` and `aggregateRating.reviewCount` in:
- `src/layouts/Layout.astro`
- `src/pages/services/[slug].astro`
- `src/pages/services/tempo-traveller-rental-chennai.astro`
- `src/pages/fleet.astro`

### Surface 2: UI Components, Badges & Reviews Data
- Prepend new review(s) to `reviews` array in `src/data/siteContent.json` (the top 3 automatically populate `Review` JSON-LD on service/fleet pages).
- Update displayed rating & count in:
  - `src/components/GoogleRatingBadge.astro` (`({COUNT})` / `({COUNT} Google Reviews)`)
  - `src/components/TrustStrip.astro` (`{COUNT} Google Reviews`)
  - `src/components/QuickAnswer.astro` (`{COUNT} Verified Reviews`)
  - `src/components/react/ReviewsCarousel.jsx` (badge title, rating, count, CTA button)

### Surface 3: SEO, AEO, OG & Webmanifest
- `src/pages/calculator.astro` (E-E-A-T paragraph & Customer Score card)
- `src/pages/services/chennai-airport-taxi.astro` (meta description)
- `src/pages/og/[slug].jpg.ts` (`"{RATING} ★ on Google Maps • {COUNT} Verified Reviews"`)
- `public/site.webmanifest` (`description`)

### Surface 4: LLM / AI Discovery Files
Update rating & review count in:
- `public/llms.txt`
- `public/.well-known/llms.txt`
- `public/llms-full.txt`
- `public/ai.txt`

### Surface 5: AI Bots & Knowledge Bases
Update brand trust line in:
- `src/pages/api/ai-chat.ts` (`SYSTEM_PROMPT`)
- `src/lib/whatsappBotEngine.js` (`SYSTEM_INSTRUCTION`)
- `docs/chatgpt-agent-builder-sync.md` (keep Block 1 strictly `< 8,000` chars)

### Surface 6: Tests & Canonical Rule
- `tests/tempo_traveller_seo_aeo.spec.js` (`aggregateRating.ratingValue` and `reviewCount` assertions)
- `.agents/rules/seo-geo-entity-and-payment-standards.md` (line 9 live verified Google rating)

## 3. Mandatory Verification Gate
1. **Stale-Count Audit** (replace `<OLD_COUNT>` with previous count; ignore unrelated numbers like `map.setZoom(...)`, per-km tariffs, or driver-level review counts):
   ```powershell
   Get-ChildItem -Path src,public -Recurse -File -Exclude *.png,*.jpg,*.webp,*.svg,*.ico,*.woff*,*.ttf |
     Select-String -Pattern 'reviewCount.*<OLD_COUNT>|<OLD_COUNT> Google|<OLD_COUNT> Verified|<OLD_COUNT> Reviews|\(<OLD_COUNT>\)|5\.0 ★ on Google'
   ```
2. **Build & Schema Audit**:
   ```powershell
   npm run build; if ($LASTEXITCODE -eq 0) { node tests/validate_schemas.cjs }
   ```
   Confirm `0` schema validation errors before reporting completion.
