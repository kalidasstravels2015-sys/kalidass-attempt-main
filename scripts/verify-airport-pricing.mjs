import fs from 'fs';
import path from 'path';
import { calculateAirportTransferFare } from '../src/utils/airportTransferFare.js';
import { calculateExactRouteToll } from '../src/utils/routeDistanceAndToll.js';

const root = process.cwd();
let failures = 0;

function assertEq(label, actual, expected) {
  if (actual !== expected) {
    console.error(`MISMATCH [${label}]: got ${actual}, expected ${expected}`);
    failures++;
  }
}

function assertTrue(label, cond) {
  if (!cond) {
    console.error(`ASSERT FAILED [${label}]`);
    failures++;
  }
}

// 1. Screenshot case: Sithalapakkam (20 km from MAA, 4 km to Medavakkam => 40 km garage loop)
const sithalaSedan = calculateAirportTransferFare({
  vehicleKey: 'Swift Dzire',
  destText: 'Pillaiyar Koil Street, Sithalapakkam, Chennai',
  passengerKm: 20,
  totalGarageLoopKm: 40,
});
const sithalaInnova = calculateAirportTransferFare({
  vehicleKey: 'Innova',
  destText: 'Pillaiyar Koil Street, Sithalapakkam, Chennai',
  passengerKm: 20,
  totalGarageLoopKm: 40,
});
const sithalaTempo = calculateAirportTransferFare({
  vehicleKey: 'Tempo Traveller',
  destText: 'Pillaiyar Koil Street, Sithalapakkam, Chennai',
  passengerKm: 20,
  totalGarageLoopKm: 40,
});
assertEq('Sithalapakkam Sedan fare', sithalaSedan.totalFare, 950);
assertEq('Sithalapakkam Sedan advance', sithalaSedan.advance, 500);
assertEq('Sithalapakkam Innova fare (no ₹1,170 loss)', sithalaInnova.totalFare, 1750);
assertEq('Sithalapakkam Innova advance', sithalaInnova.advance, 500);
assertEq('Sithalapakkam Tempo 12S fare', sithalaTempo.totalFare, 2800);
assertEq('Sithalapakkam Tempo 12S advance (Rule 11)', sithalaTempo.advance, 1000);

// 2. Near airport (Pallavaram, 3 km passenger / 32 km loop => base 40 km floor)
const pallavaramSedan = calculateAirportTransferFare({
  vehicleKey: 'Swift Dzire',
  destText: 'Pallavaram',
  passengerKm: 3,
  totalGarageLoopKm: 32,
});
assertEq('Pallavaram Sedan base floor', pallavaramSedan.totalFare, 950);

// 3. Central Chennai (T. Nagar, 52 km loop)
const tNagarSedan = calculateAirportTransferFare({
  vehicleKey: 'Swift Dzire',
  destText: 'T. Nagar',
  passengerKm: 16,
  totalGarageLoopKm: 52,
});
const tNagarInnova = calculateAirportTransferFare({
  vehicleKey: 'Innova',
  destText: 'T. Nagar',
  passengerKm: 16,
  totalGarageLoopKm: 52,
});
assertEq('T. Nagar Sedan (52 km loop)', tNagarSedan.totalFare, 1150);
assertEq('T. Nagar Innova (52 km loop)', tNagarInnova.totalFare, 2000);

// 4. Far North/West Chennai (Ambattur, 82 km loop)
const ambatturSedan = calculateAirportTransferFare({
  vehicleKey: 'Swift Dzire',
  destText: 'Ambattur',
  passengerKm: 30,
  totalGarageLoopKm: 82,
});
const ambatturInnova = calculateAirportTransferFare({
  vehicleKey: 'Innova',
  destText: 'Ambattur',
  passengerKm: 30,
  totalGarageLoopKm: 82,
});
assertEq('Ambattur Sedan (82 km loop)', ambatturSedan.totalFare, 1600);
assertEq('Ambattur Innova (82 km loop)', ambatturInnova.totalFare, 2650);

// 5. Random 100 km town (e.g. Tindivanam: 16 + 100 + 100 = 216 km loop)
const random100Sedan = calculateAirportTransferFare({
  vehicleKey: 'Swift Dzire',
  destText: 'Tindivanam, Tamil Nadu',
  passengerKm: 100,
  totalGarageLoopKm: 216,
});
const random100Innova = calculateAirportTransferFare({
  vehicleKey: 'Innova',
  destText: 'Tindivanam, Tamil Nadu',
  passengerKm: 100,
  totalGarageLoopKm: 216,
});
const random100Tempo = calculateAirportTransferFare({
  vehicleKey: 'Tempo Traveller',
  destText: 'Tindivanam, Tamil Nadu',
  passengerKm: 100,
  totalGarageLoopKm: 216,
});
assertTrue('Random 100 km uses highway band', random100Sedan.isHighwayTransfer);
assertEq('Random 100 km Sedan (216 * 14 + 500)', random100Sedan.totalFare, 3524);
assertEq('Random 100 km Innova (216 * 20 + 600)', random100Innova.totalFare, 4920);
assertEq('Random 100 km Tempo (min 300 * 24 + 800)', random100Tempo.totalFare, 8000);
assertEq('Random 100 km Tempo advance', random100Tempo.advance, 1000);

// 6. Direct Highway Transfer with verified tolls & permit (Pondicherry)
const pondyToll = calculateExactRouteToll({
  destinationText: 'pondicherry',
  originText: 'Chennai',
  vehicleNameOrId: 'Swift Dzire',
  tripType: 'round',
  durationHours: 12,
  days: 1,
});
const pondySedan = calculateAirportTransferFare({
  vehicleKey: 'Swift Dzire',
  destText: 'Pondicherry',
  passengerKm: 151,
  tollResult: pondyToll,
  stateCode: 'PY',
});
assertTrue('Pondicherry highway transfer includes PY permit', pondySedan.statePermit > 0);
assertTrue('Pondicherry highway transfer covers full loop (>300 km)', pondySedan.billedKm >= 300);

// 7. Unrecognized text guardrail (zero fabricated cheap fare)
const unknownPlace = calculateAirportTransferFare({
  vehicleKey: 'Innova',
  destText: 'xyz_not_a_real_place_999',
  destCoords: null,
  passengerKm: null,
  totalGarageLoopKm: null,
});
assertEq('Unrecognized text resolved=false', unknownPlace.resolved, false);
assertEq('Unrecognized text totalFare=0', unknownPlace.totalFare, 0);

// 8. Airport page scope & zero stale ₹650 checks
const airportPage = fs.readFileSync(
  path.join(root, 'src/pages/services/chennai-airport-taxi.astro'),
  'utf8'
);
assertTrue('Airport page has no stale ₹650', !airportPage.includes('₹650'));
assertTrue('Airport page has no Tirupati Temple Darshan row', !airportPage.includes('Tirupati Balaji Temple Darshan'));
assertTrue('Airport page has no Temple Tours promo banner', !airportPage.includes('Temple Tours &rarr;'));
assertTrue('Airport page has no false Tolls Inc subtext', !airportPage.includes('Airport Parking & Tolls Inc.'));

if (failures > 0) {
  console.error(`\nAirport pricing verification FAILED with ${failures} issue(s).`);
  process.exit(1);
}
console.log('ALL AIRPORT GARAGE-LOOP PRICING & SCOPE CHECKS PASSED (0 failures).');
