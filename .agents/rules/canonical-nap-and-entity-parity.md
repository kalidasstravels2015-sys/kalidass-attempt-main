# Canonical NAP, Geo Coordinates & Google Rating Parity

All website pages, JSON-LD schemas, microdata, AI/LLM discovery files, quotation generators, ChatGPT blocks, and Google Business Profile copy MUST use the exact official Kalidass Travels entity details below.

## 1. Official NAP & Geo Invariant
- **Business Name:** `Kalidass Travels`
- **Street Address:** `United Colony, BHEL Nagar, Medavakkam`
- **Full Registered Address:** `United Colony, BHEL Nagar, Medavakkam, Chennai - 600100, Tamil Nadu, India`
- **Canonical GPS Coordinates:** `12.9230328, 80.1840192` (`12.9230328° N, 80.1840192° E`)
- **Google Maps URL:** `https://maps.app.goo.gl/i2LdJhWMi2ZgAiCa8`
- **Primary Phone / WhatsApp:** `+91 89395 39211` (Secondary: `+91 63819 39769`, `+91 90923 03060`)
- **GSTIN:** `33COVPM0531D1Z4` | **MSME:** `UDYAM-TN-08-0018345`

### Strictly Forbidden Legacy Values
- NEVER use `No. 4/220, E88, Ponniamman Kovil Street, Annamalai Nagar` (or any variant of `Ponniamman` / `Annamalai Nagar` / `4/220`) in code, pages, schemas, AI files, business cards, or quotation templates.
- NEVER use legacy coordinates `12.9171, 80.1923`.

## 2. Google Rating & Review Count Parity
- Always keep `ratingValue` and `reviewCount` in sync with the live Google Maps listing (`4.8★`, `20 reviews` as of 2026-12-16) across `src/layouts/Layout.astro`, `src/pages/fleet.astro`, `GoogleRatingBadge.astro`, `public/llms.txt`, `public/llms-full.txt`, `public/ai.txt`, `scripts/update_sitemap_llm_ai.mjs`, and `docs/chatgpt-agent-builder-sync.md`.
- NEVER fabricate or revert to inflated counts (e.g., `1,500+` Google reviews).
