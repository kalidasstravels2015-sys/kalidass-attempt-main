import assert from 'node:assert/strict';
import {
  parseWhatsAppBookingText,
  detectVehicleFromText,
  buildCustomerConfirmationWA,
  buildEnhancedDriverDutySlipWA
} from '../src/utils/adminBookingHelper.js';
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

// 9. Exact Thiruvannamalai Girivalam Quotation regression (approx tolls, Included km, 2-day return)
test('Thiruvannamalai Girivalam quotation: parses approx tolls, Included km, advance, and pickup time cleanly', () => {
  const quote = `*KALIDASS TRAVELS — QUOTATION*
Ref: KT/15DEC/01

Route: Mylapore, Chennai ⇄ Thiruvannamalai Girivalam
Trip: Round Trip (1 Day)
Pickup: Tue, 15 Dec, 03:00 AM
Return: Wed, 16 Dec, 08:00 AM
 • Pickup Location: Mylapore, Chennai
Vehicle: Sedan AC

*FARE DETAILS*
Base (390 km × ₹14): ₹5,460
Driver Bata (2 Day): ₹1000
Tolls (3 Plazas): (approx) ₹320
*Total Fare: ₹6,280*

*IMPORTANT INFO*
Included: 390 km (Pickup to Drop)
Extra km: ₹14/km (ODO reading)
Day limit: Till 11:59 PM
AC: Full trip ON
Parking: Actual slip only

*PAYMENT*
Advance: ₹500 (refundable)
UPI: saravn.appu@okhdfcbank
*Balance: ₹5,780 + Parking*
Mode: UPI, Cash, Card, Pay Later & EMI

Helpline: +91 89395 39211`;

  const { parsed } = parseWhatsAppBookingText(quote);
  assert.equal(parsed.quoteRef, 'KT/15DEC/01');
  assert.equal(parsed.pickupTime, '03:00 AM');
  assert.equal(parsed.includedKm, 390);
  assert.equal(parsed.extraKmRate, 14);
  assert.equal(parsed.agreedRate, 6280);
  assert.equal(parsed.suggestedAdvance, 500);
  assert.equal(parsed.tollPolicy, 'Toll Included, Parking Extra');
  assert.equal(parsed.days, 2);

  // Verify Duty Slip & Customer Confirmation preserve Included km, + Parking only, and omit 11:59 PM on 2-day trips
  const trip = {
    id: parsed.quoteRef,
    customerName: 'Ms Gomathy Kannan',
    phone: '+91 9840011223',
    pickupDate: parsed.pickupDate,
    returnDate: parsed.returnDate,
    days: parsed.days,
    pickupTime: parsed.pickupTime,
    pickupLocation: parsed.pickupLocation,
    dropLocation: parsed.dropLocation,
    route: `${parsed.pickupLocation} -> ${parsed.dropLocation}`,
    tripCategory: parsed.tripCategory,
    vehicle: parsed.vehicle,
    vehicleNumber: 'TN 14 AM 6796',
    driverName: 'Hari Ko',
    driverPhone: '+91 9597705482',
    agreedRate: parsed.agreedRate,
    advance: 500,
    includedKm: parsed.includedKm,
    extraKmRate: parsed.extraKmRate,
    tollPolicy: parsed.tollPolicy
  };

  const custMsg = buildCustomerConfirmationWA(trip);
  assert.match(custMsg, /^Included: 390 km$/m);
  assert.match(custMsg, /^Extra km: ₹14\/km$/m);
  assert.match(custMsg, /^Parking: Actual slip only$/m);
  assert.doesNotMatch(custMsg, /Tolls & Parking/);
  assert.match(custMsg, /^Balance: \*₹5,780 \+ Parking\*$/m);
  assert.doesNotMatch(custMsg, /^\*Balance:/m);
  assert.doesNotMatch(custMsg, /Day limit: Till 11:59 PM/);

  const dutyMsg = buildEnhancedDriverDutySlipWA(trip);
  assert.match(dutyMsg, /^Included: 390 km$/m);
  assert.match(dutyMsg, /^Extra km: ₹14\/km$/m);
  assert.match(dutyMsg, /^Parking: Show actual slip$/m);
  assert.doesNotMatch(dutyMsg, /Tolls & Parking/);
  assert.match(dutyMsg, /^Collect: \*₹5,780 \+ Parking\*$/m);
  assert.doesNotMatch(dutyMsg, /^\*Collect:/m);
  assert.doesNotMatch(dutyMsg, /Day limit: Till 11:59 PM/);
});

// 10. Exact Thiruvannamalai Confirmation paste (spaced time, Advance Paid, driver phone isolation, 1-day cutoff)
test('Thiruvannamalai confirmation paste: spaced time, Advance Paid, Included km, driver phone not saved as customer phone', () => {
  const confirmed = `*KALIDASS TRAVELS — CONFIRMED*
Ref: KT/15DEC/01

Guest: Ms Gomathy Kannan
Route: Mylapore, Chennai -> Thiruvannamalai Girivalam
Trip: Outstation Round Trip
Pickup: Wed, 16 Dec 2026 @ 02: 00 PM
Address: Mylapore, Chennai
Vehicle: Swift Dzire
Car No: TN 14 AM 6796
Driver: Hari Ko
Phone: +91 9597705482

*FARE DETAILS*
*Total Fare: ₹6,280*

*IMPORTANT INFO*
Included: 390 km (Pickup to Drop)
Extra km: ₹14/km (ODO reading)
Day limit: Till 11:59 PM
AC: Full trip ON
Parking: Actual slip only

*PAYMENT*
Advance Paid: ₹500
*Balance: ₹5,780 + Parking*
Mode: UPI, Cash, Card, Pay Later & EMI

Helpline: +91 89395 39211`;

  const { parsed } = parseWhatsAppBookingText(confirmed);
  assert.equal(parsed.pickupTime, '02:00 PM');
  assert.equal(parsed.includedKm, 390);
  assert.equal(parsed.extraKmRate, 14);
  assert.equal(parsed.advance, 500);
  assert.equal(parsed.suggestedAdvance, 500);
  assert.equal(parsed.tollPolicy, 'Toll Included, Parking Extra');
  assert.equal(parsed.driverName, 'Hari Ko');
  assert.equal(parsed.driverPhone, '+91 9597705482');
  assert.equal(parsed.phone, undefined);

  // Day limit line is omitted across customer confirmations
  const oneDayMsg = buildCustomerConfirmationWA({
    id: parsed.quoteRef,
    customerName: parsed.customerName,
    pickupDate: parsed.pickupDate,
    pickupTime: parsed.pickupTime,
    pickupLocation: parsed.pickupLocation,
    dropLocation: parsed.dropLocation,
    route: `${parsed.pickupLocation} -> ${parsed.dropLocation}`,
    tripCategory: parsed.tripCategory,
    vehicle: parsed.vehicle,
    agreedRate: parsed.agreedRate,
    advance: parsed.advance,
    includedKm: parsed.includedKm,
    extraKmRate: parsed.extraKmRate,
    tollPolicy: parsed.tollPolicy
  });
  assert.doesNotMatch(oneDayMsg, /Day limit: Till 11:59 PM/);
  assert.match(oneDayMsg, /^Balance: \*₹5,780 \+ Parking\*$/m);
});

// 11. Fallback pickup time must never grab 11:59 PM from Day limit or time from Return line
test('Missing pickup time never falls back to Day limit (11:59 PM) or Return time', () => {
  const text = `Route: Chennai -> Vellore
Pickup: Wed, 16 Dec 2026
Return: Thu, 17 Dec 2026, 09:00 PM
Day limit: Till 11:59 PM
Total Fare: ₹4,500`;
  const { parsed } = parseWhatsAppBookingText(text);
  assert.equal(parsed.pickupTime, undefined);
});

console.log(`\n${passed} checks passed.`);
if (process.exitCode) {
  process.exit(process.exitCode);
}
