import assert from 'node:assert/strict';
import { parseWhatsAppBookingText, detectVehicleFromText } from '../src/utils/adminBookingHelper.js';
import { isVehicleEligibleForOneWay } from '../src/utils/vehicleEligibility.js';
import { normalizeVehicleCategory } from '../src/data/chennaiFleetStandards.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.message}`);
    process.exitCode = 1;
  }
}

console.log('Running WhatsApp Quote Parser & Vehicle Detection Audit...\n');

// 1. Exact regression case from production screenshot (25-Seater AC -> Kanchipuram Temples)
test('Exact screenshot quote: 25-Seater AC Kanchipuram Temples (must never default to Swift Dzire)', () => {
  const quote = `KALIDASS TRAVELS - QUOTATION

Ref: KT/06DEC/15

Chennai ⇄ Kanchipuram Temples
Round Trip • 1 Day
• Pickup: Mon, 07 Dec, 06:00 AM
• Return: Mon, 07 Dec, 09:00 PM
• Cab: 25-Seater AC

Rate Summary
• Minimum 350 km × ₹36/km = ₹12,600
• Driver Bata (1 Day): ₹1,000
• Tolls (1 Plazas): ₹405

Estimated Total: ₹14,005
+ Parking as per actual

Over-limit (beyond 350 km):
• Extra Distance: ₹36/km

• Advance: ₹1000 (on confirm)
• Balance: ₹13,005 (at trip end)`;

  const { parsed } = parseWhatsAppBookingText(quote);
  assert.equal(parsed.quoteRef, 'KT/06DEC/15');
  assert.equal(parsed.vehicle, '25-Seater Mini Bus AC');
  assert.notEqual(parsed.vehicle, 'Swift Dzire');
  assert.equal(parsed.pickupLocation, 'Chennai');
  assert.equal(parsed.dropLocation, 'Kanchipuram Temples');
  assert.equal(parsed.pickupTime, '06:00 AM');
  assert.equal(parsed.agreedRate, 14005);
  assert.equal(parsed.suggestedAdvance, 1000);
  assert.equal(parsed.includedKm, 350);
  assert.equal(parsed.driverBata, 1000);
  assert.equal(parsed.extraKmRate, 36);
  assert.equal(parsed.tollPolicy, 'Toll Included, Parking Extra');
});

// 2. Policy disclaimer note must NOT hijack explicit Vehicle: line
test('pricingCore.js quote: 12-Seater Tempo Traveller with Mini Bus policy Note is not hijacked', () => {
  const quote = `KALIDASS TRAVELS — QUOTATION
Ref: KT/12DEC/03
--------------------------------
Guest: Suresh Babu
Route: Chennai to Pondicherry
Trip: Round Trip (2 Days)
Date: 15 Dec 2026 | Pickup: 05:30 AM
Vehicle: 12-Seater Tempo Traveller
Note: Tempo Traveller / Urbania / Mini Bus is available for Round Trip only.
--------------------------------
Base Fare (600 km min × ₹24/km): ₹14,400
Driver Bata (2 Days × ₹800): ₹1,600
--------------------------------
Cab + Driver Total: ₹16,000
Advance Now (100% deducted): ₹1,000
Balance to Chauffeur: ₹15,000 + actual tolls/parking/permit`;

  const { parsed } = parseWhatsAppBookingText(quote);
  assert.equal(parsed.vehicle, '12-Seater Luxury Force Tempo');
  assert.equal(parsed.pickupLocation, 'Chennai');
  assert.equal(parsed.dropLocation, 'Pondicherry');
  assert.equal(parsed.agreedRate, 16000);
  assert.equal(parsed.suggestedAdvance, 1000);
  assert.equal(parsed.driverBata, 1600);
});

// 3. Explicit custom / specialty Cab: line is preserved verbatim (never dropped)
test('Explicit specialty Cab line (Vintage Car / 33-Seater Pushback) is preserved verbatim', () => {
  assert.equal(detectVehicleFromText('• Cab: Vintage Car'), 'Vintage Car');
  assert.equal(detectVehicleFromText('• Cab: Mercedes E-Class'), 'Mercedes E-Class');
  assert.equal(detectVehicleFromText('• Cab: 33-Seater Pushback AC'), '33-Seater Bus / Coach AC');
  assert.equal(detectVehicleFromText('• Cab: 21-Seater AC'), '21-Seater Mini Bus AC');
  assert.equal(detectVehicleFromText('• Cab: 18-Seater Tempo AC'), '18-Seater Tempo Traveller AC');
  assert.equal(detectVehicleFromText('• Cab: 16-Seater Force Urbania'), '16-Seater Force Urbania');
  assert.equal(detectVehicleFromText('• Cab: Kia Carens AC'), 'Kia Carens');
  assert.equal(detectVehicleFromText('• Cab: Innova Hycross AC'), 'Innova Hycross');
});

// 4. Quote without any vehicle must return empty string (never fabricate Swift Dzire)
test('Quote with no vehicle mentioned returns undefined/empty (never defaults to Swift Dzire)', () => {
  const { parsed } = parseWhatsAppBookingText(`Chennai ⇄ Vellore\nPickup: 14 Dec, 07:00 AM\nEstimated Total: ₹4,500`);
  assert.equal(parsed.vehicle, undefined);
});

// 5. Extra Distance rate does not accidentally grab base km rate when they differ
test('Extra Distance rate is extracted from Extra Distance line rather than base rate', () => {
  const quote = `Chennai ⇄ Madurai
• Cab: 17-Seater AC
• Minimum 300 km × ₹26/km = ₹7,800
Estimated Total: ₹8,600
• Extra Distance: ₹28/km`;
  const { parsed } = parseWhatsAppBookingText(quote);
  assert.equal(parsed.extraKmRate, 28);
  assert.equal(parsed.vehicle, '17-Seater Executive Force Tempo');
});

// 6. One-Way eligibility guardrails for ALL >7 seaters (including 25-Seater, 21-Seater, 18-Seater, 32-Seater)
test('isVehicleEligibleForOneWay rejects all vehicles > 7 seats including 25-Seater', () => {
  assert.equal(isVehicleEligibleForOneWay('25-Seater AC'), false);
  assert.equal(isVehicleEligibleForOneWay('25-Seater Mini Bus AC'), false);
  assert.equal(isVehicleEligibleForOneWay('21-Seater Mini Bus'), false);
  assert.equal(isVehicleEligibleForOneWay('18-Seater Tempo Traveller'), false);
  assert.equal(isVehicleEligibleForOneWay('32-Seater Bus / Coach AC'), false);
  assert.equal(isVehicleEligibleForOneWay('45-Seater Volvo'), false);
  assert.equal(isVehicleEligibleForOneWay('Force Urbania'), false);
  assert.equal(isVehicleEligibleForOneWay('Swift Dzire'), true);
  assert.equal(isVehicleEligibleForOneWay('Maruti Ertiga'), true);
  assert.equal(isVehicleEligibleForOneWay('Innova Crysta'), true);
});

// 7. normalizeVehicleCategory never classifies 25-Seater or any >=8 seater as Sedan
test('normalizeVehicleCategory maps 25-Seater & all >=8 seaters to Tempo Traveller (never Sedan)', () => {
  assert.equal(normalizeVehicleCategory('25-Seater AC'), 'Tempo Traveller');
  assert.equal(normalizeVehicleCategory('25-Seater Mini Bus AC'), 'Tempo Traveller');
  assert.equal(normalizeVehicleCategory('21-Seater AC'), 'Tempo Traveller');
  assert.equal(normalizeVehicleCategory('18-Seater'), 'Tempo Traveller');
  assert.equal(normalizeVehicleCategory('45-Seater Coach'), 'Tempo Traveller');
  assert.equal(normalizeVehicleCategory('Swift Dzire'), 'Sedan');
  assert.equal(normalizeVehicleCategory('Innova Crysta'), 'Innova Crysta');
  assert.equal(normalizeVehicleCategory('Kia Carens'), 'SUV / Ertiga');
});

// 8. One-way quote pasted with 25-Seater is forced to Outstation Round Trip
test('One-Way quote with 25-Seater AC is automatically forced to Outstation Round Trip', () => {
  const quote = `Chennai → Bangalore
One-Way Drop
• Cab: 25-Seater AC
Estimated Total: ₹18,000`;
  const { parsed } = parseWhatsAppBookingText(quote);
  assert.equal(parsed.vehicle, '25-Seater Mini Bus AC');
  assert.equal(parsed.tripCategory, 'Outstation Round Trip');
  assert.equal(parsed.pickupLocation, 'Chennai');
  assert.equal(parsed.dropLocation, 'Bangalore');
});

console.log(`\n${passed} checks passed.`);
if (process.exitCode) {
  process.exit(process.exitCode);
}
