#!/usr/bin/env node
/**
 * Cross-Surface Quote Validation & Parity Gate
 * Ensures:
 *  1. Structured From / Via (Stops) / To prompts NEVER drop intermediate stops.
 *  2. validateQuoteBeforeDelivery() catches dropped stops, non-Google fallback,
 *     missing interstate permits, arithmetic drift, and >7S one-way violations.
 *  3. pricingCore.js and unifiedQuoteEngine.js produce 0-rupee drift across all vehicles.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractTripIntent,
  calculateQuoteFromDistance,
  validateQuoteBeforeDelivery,
  formatCleanWhatsAppQuote,
  generateValidatedQuote,
} from '../src/lib/pricingCore.js';
import { calculateUnifiedQuoteSync } from '../src/utils/unifiedQuoteEngine.js';

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`  PASS  ${name}`);
  passed++;
}

async function testAsync(name, fn) {
  await fn();
  console.log(`  PASS  ${name}`);
  passed++;
}

console.log('\nRunning Cross-Surface Quote Validation & Parity Gate...\n');

const FIVE_STOP_PROMPT = `*From:* Hotel O Raaj Inn, South Boag Road, Amudham Colony, T. Nagar, Chennai, Tamil Nadu, India
Via (Stops): Ramanujar Temple, State Highway 57, Ramanujar Nagar, Sriperumbudur, Tamil Nadu, India > Sri Ulagalanda Perumal Devastanam Temple, Kamakshi Amman Sannathi Street, Periya, Kanchipuram, Tamil Nadu, India > Varadaraja Perumal Temple, West Mada Street, Sannidhi St, Kanchipuram, Tamil Nadu, India > Arulmigu Thiruttani Murugan Thirukkovil, Thiruthani Hill, Thiruttani, Tamil Nadu 631209, India
🏁 *To:* Hotel Vaamana Stays, Tirupathi, Tirupati Bypass Road, Tirupati, Andhra Pradesh, India. leave at 5:30 am, arrive as able around 5 pm or so.`;

await testAsync('Structured 5-stop From/Via/To prompt preserves ALL 5 stops, origin, pickup time & vehicleMentioned=false', async () => {
  const intent = await extractTripIntent(FIVE_STOP_PROMPT, [], '');
  assert.equal(intent.isQuoteRequest, true);
  assert.match(intent.origin, /Hotel O Raaj Inn/i);
  assert.equal(intent.stops.length, 5, `Expected 5 stops, got ${intent.stops.length}`);
  assert.match(intent.stops[0], /Ramanujar Temple/i);
  assert.match(intent.stops[1], /Ulagalanda Perumal/i);
  assert.match(intent.stops[2], /Varadaraja Perumal/i);
  assert.match(intent.stops[3], /Thiruttani Murugan/i);
  assert.match(intent.stops[4], /Hotel Vaamana Stays/i);
  assert.equal(intent.pickupTime, '5:30 AM');
  assert.equal(intent.vehicleMentioned, false);
});

const MOCK_GOOGLE_LEGS = [
  { legIndex: 0, km: 40, plazas: [{ id: 'nemili-sriperumbudur', name: 'Sriperumbudur (Nemili)', highway: 'NH-48', rates: { car: { single: 50, return24h: 75 }, lcv: { single: 170, return24h: 255 }, bus: { single: 270, return24h: 405 } } }] },
  { legIndex: 1, km: 33, plazas: [] },
  { legIndex: 2, km: 4, plazas: [] },
  { legIndex: 3, km: 51, plazas: [] },
  { legIndex: 4, km: 70, plazas: [{ id: 'sv-puram-tirupati', name: 'S.V. Puram (Puttur)', highway: 'NH-716', rates: { car: { single: 55, return24h: 85 }, lcv: { single: 90, return24h: 135 }, bus: { single: 185, return24h: 280 } } }] },
  {
    legIndex: 5,
    km: 146,
    plazas: [
      { id: 'sv-puram-tirupati', name: 'S.V. Puram (Puttur)', highway: 'NH-716', rates: { car: { single: 55, return24h: 85 }, lcv: { single: 90, return24h: 135 }, bus: { single: 185, return24h: 280 } } },
      { id: 'pattaraiperumbudur', name: 'Pattaraiperumbudur (Tiruvallur)', highway: 'NH-716', rates: { car: { single: 65, return24h: 100 }, lcv: { single: 105, return24h: 160 }, bus: { single: 220, return24h: 330 } } },
      { id: 'kolappancheri-orr', name: 'Kolappancheri (Chennai ORR)', highway: 'Chennai ORR (TNRDC)', rates: { car: { single: 25, return24h: 35 }, lcv: { single: 40, return24h: 60 }, bus: { single: 80, return24h: 120 } } },
    ],
  },
];

const FIVE_STOPS = [
  'Ramanujar Temple, Sriperumbudur, Tamil Nadu',
  'Sri Ulagalanda Perumal Temple, Kanchipuram, Tamil Nadu',
  'Varadaraja Perumal Temple, Kanchipuram, Tamil Nadu',
  'Arulmigu Thiruttani Murugan Thirukkovil, Thiruttani, Tamil Nadu',
  'Hotel Vaamana Stays, Tirupati, Andhra Pradesh',
];

test('validateQuoteBeforeDelivery blocks quote when stops were dropped from structured input', () => {
  const brokenQuote = calculateQuoteFromDistance({
    origin: 'T. Nagar, Chennai',
    stops: ['Kanchipuram', 'Tirupati'],
    routeKm: 329,
    days: 1,
    vehicle: 'Swift Dzire',
    tripType: 'round',
    crossesStates: ['AP'],
    legs: MOCK_GOOGLE_LEGS.slice(0, 3),
    routeSource: 'google_routes',
  });
  const check = validateQuoteBeforeDelivery({ rawMessage: FIVE_STOP_PROMPT, quote: brokenQuote });
  assert.equal(check.passed, false);
  assert.ok(check.errors.some((e) => e.startsWith('STOP_COUNT_MISMATCH')));
});

test('validateQuoteBeforeDelivery blocks offline/non-Google outstation fallback', () => {
  const offlineQuote = calculateQuoteFromDistance({
    origin: 'Hotel O Raaj Inn, T. Nagar, Chennai',
    stops: FIVE_STOPS,
    routeKm: 335,
    days: 1,
    vehicle: 'Maruti Ertiga',
    tripType: 'round',
    crossesStates: ['AP'],
    legs: [],
    routeSource: 'offline_estimate',
  });
  const check = validateQuoteBeforeDelivery({ rawMessage: FIVE_STOP_PROMPT, quote: offlineQuote });
  assert.equal(check.passed, false);
  assert.ok(check.errors.some((e) => e.startsWith('NON_GOOGLE_ROUTE_SOURCE')));
});

test('validateQuoteBeforeDelivery blocks missing interstate permit on AP route', () => {
  const badPermitQuote = calculateQuoteFromDistance({
    origin: 'Hotel O Raaj Inn, T. Nagar, Chennai',
    stops: FIVE_STOPS,
    routeKm: 343,
    days: 1,
    vehicle: 'Maruti Ertiga',
    tripType: 'round',
    crossesStates: ['AP'],
    legs: MOCK_GOOGLE_LEGS,
    routeSource: 'google_routes',
  });
  badPermitQuote.permitTotal = 0;
  const check = validateQuoteBeforeDelivery({ rawMessage: FIVE_STOP_PROMPT, quote: badPermitQuote });
  assert.equal(check.passed, false);
  assert.ok(check.errors.some((e) => e.startsWith('MISSING_STATE_PERMIT')));
});

test('validateQuoteBeforeDelivery passes valid 5-stop Google Routes quote & formats clean Extra km rate', () => {
  const validQuote = calculateQuoteFromDistance({
    origin: 'Hotel O Raaj Inn, South Boag Road, T. Nagar, Chennai, Tamil Nadu, India',
    stops: FIVE_STOPS,
    routeKm: 343,
    days: 1,
    vehicle: 'Swift Dzire',
    tripType: 'round',
    crossesStates: ['AP'],
    legs: MOCK_GOOGLE_LEGS,
    routeSource: 'google_routes',
  });
  const check = validateQuoteBeforeDelivery({ rawMessage: FIVE_STOP_PROMPT, quote: validQuote });
  assert.equal(check.passed, true, `Unexpected errors: ${check.errors.join(', ')}`);
  const text = formatCleanWhatsAppQuote(validQuote, { pickupTime: '5:30 AM' });
  assert.match(text, /Extra km: ₹14\/km/);
  assert.match(text, /\*Total Fare: ₹5,897\*/);
});

test('0-rupee parity between pricingCore.js and unifiedQuoteEngine.js across all 5 vehicle classes', () => {
  const routeData = {
    isMultiStop: true,
    tripType: 'round',
    totalKm: 343,
    legs: MOCK_GOOGLE_LEGS,
    crossesStates: ['AP'],
    verified: true,
    source: 'google_routes',
  };

  for (const vehicle of ['Swift Dzire', 'Maruti Ertiga', 'Innova', 'Innova Crysta', 'Tempo Traveller']) {
    const core = calculateQuoteFromDistance({
      origin: 'Hotel O Raaj Inn, T. Nagar, Chennai',
      stops: FIVE_STOPS,
      routeKm: 343,
      days: 1,
      vehicle,
      tripType: 'round',
      crossesStates: ['AP'],
      legs: MOCK_GOOGLE_LEGS,
      routeSource: 'google_routes',
    });
    const unified = calculateUnifiedQuoteSync({
      pickup: 'Hotel O Raaj Inn, T. Nagar, Chennai',
      stops: FIVE_STOPS,
      days: 1,
      vehicle,
      tripType: 'round',
      routeData,
    });
    assert.equal(core.billedKm, unified.billedKm, `${vehicle} billedKm mismatch`);
    assert.equal(core.baseFare, unified.kmCost, `${vehicle} baseFare mismatch`);
    assert.equal(core.driverBata, unified.driverBata, `${vehicle} driverBata mismatch`);
    assert.equal(core.permitTotal, unified.statePermit, `${vehicle} statePermit mismatch`);
    assert.equal(core.estimatedToll, unified.includedToll, `${vehicle} toll mismatch`);
    assert.equal(core.allInEstimatedTotal, unified.totalFare, `${vehicle} totalFare mismatch`);
    assert.equal(core.advance, unified.advance, `${vehicle} advance mismatch`);
  }
});

// Optional live Google Routes API check if key exists in env/.env
let routesKey = process.env.GOOGLE_ROUTES_API_KEY || '';
if (!routesKey) {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const m = fs.readFileSync(envPath, 'utf8').match(/^GOOGLE_ROUTES_API_KEY\s*=\s*(.+)$/m);
      if (m) routesKey = m[1].replace(/["']/g, '').trim();
    }
  } catch (_) {}
}

if (routesKey) {
  await testAsync('Live generateValidatedQuote() asks vehicle first when unspecified, then generates exact Ertiga quote on follow-up "2"', async () => {
    const turn1 = await generateValidatedQuote({
      message: FIVE_STOP_PROMPT,
      googleRoutesApiKey: routesKey,
    });
    assert.equal(turn1.handled, true);
    assert.equal(turn1.needsVehicleSelection, true, 'Must ask vehicle when unspecified');
    assert.equal(turn1.validation?.passed, true, `Validation failed: ${turn1.validation?.errors?.join(', ')}`);
    assert.equal(turn1.quote.routeSource, 'google_routes');
    assert.equal(turn1.quote.stops.length, 5);
    assert.ok(turn1.quote.billedKm >= 335, `Expected >=335 km, got ${turn1.quote.billedKm}`);
    assert.ok(turn1.quote.estimatedToll > 0, 'Expected verified NHAI tolls > 0');
    assert.equal(turn1.quotes.length, 5, 'Expected all 5 vehicle options in picker');
    assert.match(turn1.reply, /SELECT VEHICLE/);
    assert.match(turn1.reply, /Which vehicle or how many passengers\?/);

    const turn2 = await generateValidatedQuote({
      message: '2',
      history: [
        { role: 'user', content: FIVE_STOP_PROMPT },
        { role: 'assistant', content: turn1.reply },
      ],
      googleRoutesApiKey: routesKey,
    });
    assert.equal(turn2.handled, true);
    assert.equal(turn2.needsVehicleSelection, false);
    assert.equal(turn2.validation?.passed, true);
    assert.equal(turn2.quote.vehicle.key, 'Maruti Ertiga');
    assert.equal(turn2.quote.stops.length, 5);
    assert.match(turn2.reply, /\*KALIDASS TRAVELS — QUOTATION\*/);
    assert.match(turn2.reply, /Maruti Ertiga AC \(6\+1\)/);
    assert.match(turn2.reply, /Extra km: ₹17\/km/);
  });
}

console.log(`\n${passed} quote validation & parity checks passed.\n`);
