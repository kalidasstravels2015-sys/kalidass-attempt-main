# Kalidass Travels Workspace Rules

- **Google Routes API First (Mandatory for All Quotes, Distances & Tolls):** Always run Google Routes API (`computeGoogleRoute` in `src/lib/googleRoutes.js` + `calculateMultiStopToll`/`calculateExactRouteToll` in `src/utils/routeDistanceAndToll.js`, using `GOOGLE_ROUTES_API_KEY` from `.env`) FIRST for every route, distance, toll, or customer quote calculation. Never use offline Haversine fallbacks, `calculateUnifiedQuoteSync` without `routeData`, or web search estimates when Google Routes API is available. Follow `.agents/rules/toll-and-route-validation.md`.
- Always read and follow `.agents/rules/communication-tone.md` before drafting any customer quote, WhatsApp message, duty slip, or booking confirmation.
- Follow `RULES.md` for all code, tariff, UI, and operational standards.
