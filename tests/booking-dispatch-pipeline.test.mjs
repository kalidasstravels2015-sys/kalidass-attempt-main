import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWhatsAppBookingText,
  encodeTripForSheet,
  decodeTripFromSheet,
  buildCustomerConfirmationWA,
  buildEnhancedDriverDutySlipWA,
  buildDriverCloseLinkWA,
  buildCustomerFinalBillAndReviewWA,
  stripWhatsAppIcons
} from '../src/utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  formatTripRouteDisplay,
  buildCanonicalRouteString,
  isLocalPackageTrip
} from '../src/utils/tripSchema.js';
import { cleanWhatsAppText } from '../src/utils/cleanWhatsAppText.js';
import { computeTripClosingMath } from '../src/components/admin/dispatch/dispatchStore.js';

test('EXACT SCREENSHOT REGRESSION: Local Package (5h / 50 km) with Google Maps Pin round-trips cleanly without Outstation corruption or missing extra hours', () => {
  const websiteQuote = `*KALIDASS TRAVELS — QUOTATION*
Ref: KT/20DEC/01

*TRIP*
Local: 5h / 50 km
Date: Mon, 21 Dec, 06:00 AM
Location: https://maps.app.goo.gl/awV1hsvpx7N6Tuy67
Cab: Sedan AC

*FARE DETAILS*
*Total Fare: ₹1,800*
Extra: ₹15/km | ₹150/hr
Tolls & Parking: Actuals

*PAYMENT*
Advance: ₹500
UPI: saravn.appu@okhdfcbank
Balance: *₹1,300 + Toll & Parking*`;

  const { parsed } = parseWhatsAppBookingText(websiteQuote);

  assert.equal(parsed.quoteRef, 'KT/20DEC/01');
  assert.equal(parsed.tripCategory, TRIP_CATEGORY.LOCAL_PACKAGE);
  assert.equal(parsed.includedHrs, 5);
  assert.equal(parsed.includedKm, 50);
  assert.equal(parsed.packageLabel, '5 Hr / 50 km');
  assert.equal(parsed.extraKmRate, 15);
  assert.equal(parsed.extraHrRate, 150);
  assert.equal(parsed.agreedRate, 1800);
  assert.equal(parsed.suggestedAdvance, 500);
  assert.equal(parsed.advance, undefined, 'Unpaid suggestedAdvance must NOT be booked as paid advance');
  assert.equal(parsed.pickupLocation, 'Google Maps Pin');
  assert.equal(parsed.pickupMapUrl, 'https://maps.app.goo.gl/awV1hsvpx7N6Tuy67');
  assert.equal(parsed.dropLocation, '');
  assert.equal(parsed.tollPolicy, 'Extra at Actuals');

  // Simulate saving via PasteQuoteModal -> Sheet Codec -> Dispatch Store
  const savedTrip = {
    id: parsed.quoteRef,
    quoteRef: parsed.quoteRef,
    customerName: 'Sreraam Ss Photography',
    phone: '+91 9884665898',
    pickupDate: '2026-12-20',
    pickupTime: '11:30 AM',
    vehicle: 'Swift Dzire',
    vehicleNumber: 'TN 23 DJ 9374',
    driverName: 'Vijay Kumar Swift',
    driverPhone: '+91 9003112337',
    tripCategory: parsed.tripCategory,
    packageLabel: parsed.packageLabel,
    includedHrs: parsed.includedHrs,
    includedKm: parsed.includedKm,
    extraKmRate: parsed.extraKmRate,
    extraHrRate: parsed.extraHrRate,
    pickupLocation: parsed.pickupLocation,
    pickupMapUrl: parsed.pickupMapUrl,
    dropLocation: '',
    agreedRate: parsed.agreedRate,
    advance: 0,
    tollPolicy: parsed.tollPolicy,
    manifestStatus: 'Confirmed',
    notes: ''
  };
  savedTrip.route = buildCanonicalRouteString(savedTrip);
  assert.equal(savedTrip.route, 'Local Package (5 Hr / 50 km)');

  // Encode -> Decode round-trip
  const encoded = encodeTripForSheet(savedTrip);
  const decoded = decodeTripFromSheet(encoded);
  assert.equal(isLocalPackageTrip(decoded), true);
  assert.equal(decoded.includedHrs, 5);
  assert.equal(decoded.includedKm, 50);
  assert.equal(decoded.extraKmRate, 15);
  assert.equal(decoded.extraHrRate, 150);
  assert.equal(decoded.packageLabel, '5 Hr / 50 km');
  assert.equal(decoded.pickupMapUrl, 'https://maps.app.goo.gl/awV1hsvpx7N6Tuy67');

  const math = computeTripClosingMath(decoded);

  // Customer Confirmed WA
  const custMsg = buildCustomerConfirmationWA(decoded, math);
  assert.match(custMsg, /^Local: 5 Hr \/ 50 km$/m);
  assert.match(custMsg, /^Pickup: Google Maps Pin$/m);
  assert.match(custMsg, /^Map: https:\/\/maps\.app\.goo\.gl\/awV1hsvpx7N6Tuy67$/m);
  assert.match(custMsg, /^Extra: ₹15\/km \| ₹150\/hr$/m);
  assert.match(custMsg, /^Balance: \*₹1,800 \+ Toll & Parking\*$/m);
  assert.doesNotMatch(custMsg, /Outstation Round Trip/i);
  assert.equal((custMsg.match(/maps\.app\.goo\.gl/g) || []).length, 1, 'Map URL must appear exactly once');

  // Driver Duty Slip WA
  const dutyMsg = buildEnhancedDriverDutySlipWA(decoded, math);
  assert.match(dutyMsg, /^Local: 5 Hr \/ 50 km$/m);
  assert.match(dutyMsg, /^Included: 5 Hr \/ 50 km$/m);
  assert.match(dutyMsg, /^Extra: ₹15\/km \| ₹150\/hr$/m);
  assert.match(dutyMsg, /^Pickup: Google Maps Pin$/m);
  assert.match(dutyMsg, /^Map: https:\/\/maps\.app\.goo\.gl\/awV1hsvpx7N6Tuy67$/m);
  assert.match(dutyMsg, /^Collect: \*₹1,800 \+ Toll & Parking\*$/m);
  assert.doesNotMatch(dutyMsg, /Outstation Round Trip/i);
  assert.equal((dutyMsg.match(/maps\.app\.goo\.gl/g) || []).length, 1, 'Map URL must appear exactly once');

  // Close Link & Final Bill WA
  const closeMsg = buildDriverCloseLinkWA(decoded, 'https://kalidasstravels.in/trip-close/?id=KT/20DEC/01');
  assert.match(closeMsg, /^Local: 5 Hr \/ 50 km$/m);
  assert.doesNotMatch(closeMsg, /Outstation Round Trip/i);

  const finalBill = buildCustomerFinalBillAndReviewWA(decoded, math, 'https://share.google/test');
  assert.match(finalBill, /^Local: 5 Hr \/ 50 km$/m);
  assert.doesNotMatch(finalBill, /Outstation Round Trip/i);
});

test('Parser detects all local hourly package variations (4h, 8 Hours, 10h, 12 Hr)', () => {
  const samples = [
    { text: 'Local: 4h / 40 km\nCab: Sedan AC\nTotal Fare: ₹1,500\nExtra: ₹15/km | ₹150/hr', hrs: 4, km: 40 },
    { text: '8 Hours / 80 KM City Usage\nCab: Innova Crysta\nTotal Fare: ₹3,600\nExtra: ₹22/km | ₹250/hr', hrs: 8, km: 80 },
    { text: 'Local Package 10h/100km\nCab: Ertiga\nTotal Fare: ₹3,500\nExtra: ₹18/km | ₹180/hr', hrs: 10, km: 100 },
    { text: 'Chennai Local Rental 12 Hr / 120 Km\nCab: Sedan\nTotal Fare: ₹3,200\nExtra: ₹15/km | ₹150/hr', hrs: 12, km: 120 }
  ];
  for (const s of samples) {
    const { parsed } = parseWhatsAppBookingText(s.text);
    assert.equal(parsed.tripCategory, TRIP_CATEGORY.LOCAL_PACKAGE);
    assert.equal(parsed.includedHrs, s.hrs);
    assert.equal(parsed.includedKm, s.km);
  }
});

test('Parser regression: Preferred/Refundable never become quoteRef, Flat 204 never becomes fare, Driver Name never hijacks customerName', () => {
  const quote = `Preferred: Sedan AC
Driver Name: Ramesh
Location: Flat 204, Adyar, Chennai
Route: Chennai → Pondicherry
Pondicherry 1-Day Tour Package
Date: 24 Dec 2026, 06:00 AM
Total Fare: ₹4,500
Advance: ₹500 (Refundable)`;

  const { parsed } = parseWhatsAppBookingText(quote);
  assert.equal(parsed.quoteRef, undefined);
  assert.equal(parsed.customerName, undefined);
  assert.equal(parsed.agreedRate, 4500);
  assert.equal(parsed.tripCategory, TRIP_CATEGORY.TOUR_PACKAGE);
  assert.equal(parsed.tourKey, 'pondicherry-tour');
});

test('Parser extracts Airport flight, terminal, Hill Charge, and GST (5%)', () => {
  const airportQuote = `*KALIDASS TRAVELS — QUOTATION*
Ref: KT/22DEC/04

*TRIP*
Route: Chennai Airport → Yelagiri
Date: Tue, 22 Dec, 08:30 AM
Flight: EK 544 (T2 Intl)
Cab: Innova Crysta AC

*FARE DETAILS*
Base (250 km × ₹22): ₹5,500
Hill Charge: ₹1,000
GST (5%): ₹325
*Total Fare: ₹6,825*
Extra: ₹22/km`;

  const { parsed } = parseWhatsAppBookingText(airportQuote);
  assert.equal(parsed.tripCategory, TRIP_CATEGORY.AIRPORT_TRANSFER);
  assert.equal(parsed.flightNumber, 'EK 544');
  assert.equal(parsed.terminal, 'T2 Intl');
  assert.equal(parsed.hillCharge, 1000);
  assert.equal(parsed.gstApplicable, true);
  assert.equal(parsed.gstAmount, 325);
  assert.equal(parsed.agreedRate, 6825);
  assert.equal(parsed.extraKmRate, 22);
});

test('Route display never duplicates origin or leaks raw Maps URLs, and icon stripping preserves → arrows', () => {
  assert.equal(
    formatTripRouteDisplay({
      tripCategory: TRIP_CATEGORY.OUTSTATION_ROUND,
      pickupLocation: 'Chennai',
      dropLocation: 'Chennai -> Tirupati'
    }),
    'Chennai → Tirupati'
  );
  assert.equal(
    formatTripRouteDisplay({
      tripCategory: TRIP_CATEGORY.LOCAL_PACKAGE,
      pickupLocation: 'https://maps.app.goo.gl/abc',
      dropLocation: 'Outstation Round Trip',
      includedHrs: 5,
      includedKm: 50
    }),
    'Local: 5 Hr / 50 km'
  );
  assert.equal(stripWhatsAppIcons('Chennai ➔ Tirupati 🚕'), 'Chennai → Tirupati');
  assert.equal(cleanWhatsAppText('#KT-101\nChennai ➔ Madurai'), '#KT-101\nChennai → Madurai');
});
