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
  stripWhatsAppIcons,
  shouldAutoMoveToOnTrip,
  isOverdueWithoutDriver,
  getTodayIsoIST,
  isTripActiveOnDate
} from '../src/utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  formatTripRouteDisplay,
  buildCanonicalRouteString,
  isLocalPackageTrip
} from '../src/utils/tripSchema.js';
import { cleanWhatsAppText } from '../src/utils/cleanWhatsAppText.js';
import {
  computeTripClosingMath,
  getTripClosingDateIso,
  matchesOperationsDateFilter,
  groupTripsByOperationsColumn
} from '../src/components/admin/dispatch/dispatchStore.js';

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

test('4-column operations bucketing separates Action, Assigned, On Trip, and Closed cleanly', () => {
  const sampleTrips = [
    { id: 'KT-1', manifestStatus: 'Quotation', pickupDate: '2026-12-26', pickupTime: '11:00 AM' },
    { id: 'KT-2', manifestStatus: 'Confirmed', pickupDate: '2026-12-26', pickupTime: '09:00 AM' }, // no car -> Action
    { id: 'KT-3', manifestStatus: 'Confirmed', driverName: 'Vinoth', vehicleNumber: 'TN 09 DF 9308', pickupDate: '2026-12-26', pickupTime: '10:00 AM' }, // -> Assigned
    { id: 'KT-4', manifestStatus: 'Confirmed', vehicleNumber: 'TN 11 BR 8553', pickupDate: '2026-12-26', pickupTime: '10:30 AM' }, // plate-only -> Assigned
    { id: 'KT-5', manifestStatus: 'On Trip', driverName: 'Manikandan', vehicleNumber: 'TN 09 DQ 7988', pickupDate: '2026-12-26', pickupTime: '06:00 AM' }, // -> On Trip
    { id: 'KT-6', manifestStatus: 'On Trip', driverName: 'Hari Ko', pickupDate: '2026-12-26', pickupTime: '05:30 AM' }, // -> On Trip (earlier)
    { id: 'KT-7', manifestStatus: 'Completed', driverSettledOffline: false, reviewSent: false, pickupDate: '2026-12-25', pickupTime: '08:00 AM' },
    { id: 'KT-8', manifestStatus: 'Completed', driverSettledOffline: true, reviewSent: true, pickupDate: '2026-12-25', pickupTime: '09:00 AM' }
  ];

  const grouped = groupTripsByOperationsColumn(sampleTrips);
  assert.deepEqual(grouped.action.map((t) => t.id), ['KT-2', 'KT-1']);
  assert.deepEqual(grouped.assigned.map((t) => t.id), ['KT-3', 'KT-4']);
  assert.deepEqual(grouped.ontrip.map((t) => t.id), ['KT-6', 'KT-5']);
  assert.deepEqual(grouped.closed.map((t) => t.id), ['KT-7', 'KT-8']);

  const groupedHideSettled = groupTripsByOperationsColumn(sampleTrips, { hideClosed: true });
  assert.deepEqual(groupedHideSettled.closed.map((t) => t.id), ['KT-7']);
});

test('shouldAutoMoveToOnTrip auto-promotes assigned Confirmed trips at IST pickup time while respecting guards', () => {
  const nowAt0725IST = Date.parse('2026-12-26T07:25:00+05:30');
  const createdBefore = '2026-12-25T10:00:00+05:30';

  // Past pickup + driver -> auto-moves to On Trip
  assert.equal(
    shouldAutoMoveToOnTrip(
      { manifestStatus: 'Confirmed', driverName: 'Manikandan', pickupDate: '2026-12-26', pickupTime: '06:00 AM', createdAt: createdBefore },
      nowAt0725IST
    ),
    true
  );

  // Past pickup + plate-only company car -> auto-moves to On Trip
  assert.equal(
    shouldAutoMoveToOnTrip(
      { manifestStatus: 'Confirmed', vehicleNumber: 'TN 14 AM 6796', pickupDate: '2026-12-26', pickupTime: '06:00 AM', createdAt: createdBefore },
      nowAt0725IST
    ),
    true
  );

  // Future pickup (10:00 AM vs 07:25 AM) -> stays in Assigned
  assert.equal(
    shouldAutoMoveToOnTrip(
      { manifestStatus: 'Confirmed', driverName: 'Vinoth', pickupDate: '2026-12-26', pickupTime: '10:00 AM', createdAt: createdBefore },
      nowAt0725IST
    ),
    false
  );

  // Unassigned trip -> stays in Action (and flagged overdue)
  const unassignedPast = { manifestStatus: 'Confirmed', pickupDate: '2026-12-26', pickupTime: '06:00 AM', createdAt: createdBefore };
  assert.equal(shouldAutoMoveToOnTrip(unassignedPast, nowAt0725IST), false);
  assert.equal(isOverdueWithoutDriver(unassignedPast, nowAt0725IST), true);

  // Service block -> never auto-moves or flagged overdue
  const serviceBlock = { manifestStatus: 'Confirmed', isServiceBlock: true, vehicleNumber: 'TN 14 AM 6796', pickupDate: '2026-12-26', pickupTime: '06:00 AM', createdAt: createdBefore };
  assert.equal(shouldAutoMoveToOnTrip(serviceBlock, nowAt0725IST), false);
  assert.equal(isOverdueWithoutDriver(serviceBlock, nowAt0725IST), false);

  // Manually disabled auto-start -> stays in Assigned
  assert.equal(
    shouldAutoMoveToOnTrip(
      { manifestStatus: 'Confirmed', driverName: 'Vinoth', disableAutoStart: true, pickupDate: '2026-12-26', pickupTime: '06:00 AM', createdAt: createdBefore },
      nowAt0725IST
    ),
    false
  );

  // Created after listed pickup time had already passed -> does not prematurely promote
  assert.equal(
    shouldAutoMoveToOnTrip(
      { manifestStatus: 'Confirmed', driverName: 'Vinoth', pickupDate: '2026-12-26', pickupTime: '06:00 AM', createdAt: '2026-12-26T07:10:00+05:30' },
      nowAt0725IST
    ),
    false
  );
});

test('Fail-safe dispatch audit: multi-day trips without returnDate, IST midnight rollover, and overdue Confirmed visibility', () => {
  // 1. Multi-day trip with days: 3 and blank returnDate derives end date = pickupDate + 2
  const multiDayNoReturn = {
    id: 'KT/02JAN/01',
    manifestStatus: 'On Trip',
    tripCategory: TRIP_CATEGORY.OUTSTATION_ROUND_TRIP,
    pickupDate: '2027-01-02',
    returnDate: '',
    days: 3,
    driverName: 'Mani'
  };
  assert.equal(getTripClosingDateIso(multiDayNoReturn), '2027-01-04');
  assert.equal(isTripActiveOnDate(multiDayNoReturn, '2027-01-02'), true);
  assert.equal(isTripActiveOnDate(multiDayNoReturn, '2027-01-03'), true);
  assert.equal(isTripActiveOnDate(multiDayNoReturn, '2027-01-04'), true);
  assert.equal(isTripActiveOnDate(multiDayNoReturn, '2027-01-05'), false);

  // Stays in On Trip on Day 1 (not prematurely pushed to Closing)
  const groupedDay1 = groupTripsByOperationsColumn([multiDayNoReturn], { closingDateIso: '2027-01-02' });
  assert.deepEqual(groupedDay1.ontrip.map((t) => t.id), ['KT/02JAN/01']);
  assert.deepEqual(groupedDay1.closing.map((t) => t.id), []);

  // Moves to Closing on Day 3 (2027-01-04)
  const groupedDay3 = groupTripsByOperationsColumn([multiDayNoReturn], { closingDateIso: '2027-01-04' });
  assert.deepEqual(groupedDay3.ontrip.map((t) => t.id), []);
  assert.deepEqual(groupedDay3.closing.map((t) => t.id), ['KT/02JAN/01']);

  // Inverted returnDate (< pickupDate) safely clamps to pickupDate
  assert.equal(
    getTripClosingDateIso({ pickupDate: '2027-01-05', returnDate: '2027-01-03', days: 1 }),
    '2027-01-05'
  );

  // 2. IST midnight rollover via explicit nowMs
  const beforeMidnightIST = Date.parse('2027-01-02T23:59:30+05:30');
  const afterMidnightIST = Date.parse('2027-01-03T00:00:30+05:30');
  assert.equal(getTodayIsoIST(0, beforeMidnightIST), '2027-01-02');
  assert.equal(getTodayIsoIST(0, afterMidnightIST), '2027-01-03');
  assert.equal(getTodayIsoIST(1, afterMidnightIST), '2027-01-04');

  // 3. Overdue unstarted Confirmed trip stays visible on Today filter, while past Completed/Quotation stay hidden
  const dateCtx = { todayIso: '2027-01-02', tomorrowIso: '2027-01-03' };
  const overdueConfirmed = {
    id: 'KT/01JAN/09',
    manifestStatus: 'Confirmed',
    pickupDate: '2027-01-01',
    pickupTime: '',
    driverName: 'Gokul'
  };
  const pastCompleted = {
    id: 'KT/01JAN/08',
    manifestStatus: 'Completed',
    pickupDate: '2027-01-01'
  };
  const pastQuotation = {
    id: 'KT/01JAN/07',
    manifestStatus: 'Quotation',
    pickupDate: '2027-01-01'
  };
  assert.equal(matchesOperationsDateFilter(overdueConfirmed, 'today', dateCtx), true);
  assert.equal(matchesOperationsDateFilter(pastCompleted, 'today', dateCtx), false);
  assert.equal(matchesOperationsDateFilter(pastQuotation, 'today', dateCtx), false);
});
