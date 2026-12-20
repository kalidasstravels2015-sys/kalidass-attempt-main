/**
 * Automated Live Corridor Toll & Fail-Safe Regression Gate — Kalidass Travels
 *
 * Run with: npm run verify:corridor-tolls
 * Verifies:
 *   1. Every corridor in src/data/verifiedCorridorTolls.js matches expected plazas
 *      with 0 false positives (forbiddenPlazaIds), 0 false negatives, and VERIFIED confidence.
 *   2. Unpriced Google "Toll road" steps trigger NEEDS_REVIEW and automatically switch
 *      WhatsApp quotes to "Tolls & Parking: Actuals" instead of guessing.
 */

import { VERIFIED_CORRIDOR_TOLLS } from '../src/data/verifiedCorridorTolls.js';
import { computeLiveGoogleQuote, formatCleanWhatsAppQuote } from '../src/lib/pricingCore.js';
import { calculateMultiStopToll } from '../src/utils/routeDistanceAndToll.js';

const apiKey = process.env.GOOGLE_ROUTES_API_KEY || '';
let passed = 0;
let failed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
    console.log(`  PASS  ${label}`);
    passed += 1;
  } else {
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    failed += 1;
  }
}

console.log('\n=== KALIDASS TRAVELS: CORRIDOR TOLL & FAIL-SAFE REGRESSION GATE ===\n');

// 1. Offline Fail-Safe Unit Check (NEEDS_REVIEW -> auto Actuals)
const syntheticToll = calculateMultiStopToll({
  legs: [
    {
      fromText: 'Srikalahasti',
      toText: 'Tirupati',
      km: 39,
      plazas: [],
      googleFastagCarToll: 0,
      hasTollRoadStep: true,
      tollRoadStepCount: 1,
    },
  ],
  vehicleNameOrId: 'Maruti Ertiga',
  days: 1,
});

assert(
  syntheticToll.tollConfidence === 'NEEDS_REVIEW',
  'Unpriced Google "Toll road" step triggers tollConfidence=NEEDS_REVIEW',
  `got ${syntheticToll.tollConfidence}`
);
assert(
  syntheticToll.tollAuditWarnings.some((w) => w.type === 'UNPRICED_TOLL_ROAD'),
  'UNPRICED_TOLL_ROAD audit warning emitted for unpriced toll road'
);

const syntheticQuoteText = formatCleanWhatsAppQuote({
  mode: 'outstation',
  routeText: 'Srikalahasti → Tirupati',
  tripType: 'oneway',
  days: 1,
  vehicle: { displayName: 'Maruti Ertiga AC (6+1)', driverBata: 700, extraKmRate: 17 },
  billedKm: 250,
  ratePerKm: 17,
  baseFare: 4250,
  driverBata: 700,
  estimatedToll: 75,
  plazaCount: 1,
  permitTotal: 850,
  permitBreakdown: [{ stateCode: 'AP', stateName: 'Andhra Pradesh' }],
  hillCharge: 0,
  discount: 0,
  gstIncluded: false,
  gstAmount: 0,
  totalFare: 4950,
  allInEstimatedTotal: 5875,
  advance: 500,
  policies: { upiId: 'saravn.appu@okhdfcbank', helpline: '+91 89395 39211', freeCancelHours: 6 },
  tollResult: syntheticToll,
});

assert(
  !syntheticQuoteText.includes('Tolls (1 Plaza)') &&
    syntheticQuoteText.includes('Tolls & Parking: Actuals') &&
    syntheticQuoteText.includes('*Total Fare: ₹5,800*'),
  'NEEDS_REVIEW quote auto-switches to Tolls & Parking: Actuals and excludes incomplete toll from Total Fare',
  syntheticQuoteText
);

// 2. Live Google Routes Verification across all verified corridors
if (!apiKey) {
  console.warn('\n  WARN  GOOGLE_ROUTES_API_KEY not set — skipping live Google Routes corridor checks.');
} else {
  for (const c of VERIFIED_CORRIDOR_TOLLS) {
    const q = await computeLiveGoogleQuote({
      origin: c.origin,
      stops: c.stops,
      days: c.days,
      vehicle: 'Swift Dzire',
      tripType: c.tripType,
      apiKey,
    });
    const matchedIds = (q.tollResult?.plazaBreakdown || [])
      .map((p) => p.plazaId)
      .filter((id) => id && !id.startsWith('google-fastag-'));
    const missing = c.expectedPlazaIds.filter((id) => !matchedIds.includes(id));
    const forbiddenHits = (c.forbiddenPlazaIds || []).filter((id) => matchedIds.includes(id));

    assert(
      missing.length === 0 && forbiddenHits.length === 0 && q.tollResult?.tollConfidence === 'VERIFIED',
      `${c.label} → ₹${q.tollResult?.exactToll} (${matchedIds.length} plazas)`,
      `missing=${JSON.stringify(missing)} forbidden=${JSON.stringify(forbiddenHits)} conf=${q.tollResult?.tollConfidence}`
    );
  }
}

console.log(`\nRESULTS: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
