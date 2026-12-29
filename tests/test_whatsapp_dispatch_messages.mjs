import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerConfirmationWA,
  buildCustomerBookingSummaryWA,
  buildEnhancedDriverDutySlipWA,
  buildCustomerOdoCheckWA,
  buildCustomerFinalBillWA,
  parseDriverClosingText,
  formatStructuredNoteLines,
  splitPickupAndMap
} from '../src/utils/adminBookingHelper.js';
import { computeTripClosingMath } from '../src/components/admin/dispatch/dispatchStore.js';

const jayaTrip = {
  id: 'KT/08DEC/07',
  customerName: 'Ms. Jaya Nagalapuram',
  phone: '+91 9840816784',
  vehicle: '26-Seater AC',
  vehicleNumber: 'TN 57 AB 1234',
  driverName: 'Selvam 26 Seater',
  driverPhone: '9876543210',
  pickupDate: '2026-12-09',
  pickupTime: '06:00 AM',
  pickupLocation: 'Korattur, Chennai',
  dropLocation: 'Nagalapuram',
  agreedRate: 18315,
  advance: 500,
  tollPolicy: 'Toll Included, Parking Extra',
  includedKm: 350,
  extraKmRate: 36,
  notes:
    '1. Sri Pallikondeswara swami temple, Surutapalli. 2. Sri Vedanarayana swami temple, Nagalapuram. 3. Vaaleswaran temple, Nagalapuram.'
};

test('Customer Info sends only confirmation + cab/driver + balance (no duplicate fare terms)', () => {
  const msg = buildCustomerConfirmationWA(jayaTrip);

  assert.match(msg, /^\*KALIDASS TRAVELS — CONFIRMED\*$/m);
  assert.match(msg, /^\*TRIP\*$/m);
  assert.match(msg, /^Date: Wed, 09 Dec, 06:00 AM$/m);
  assert.match(msg, /^Pickup: Korattur, Chennai$/m);
  assert.match(msg, /^Route: Nagalapuram$/m);
  assert.match(msg, /^\*CAB & DRIVER\*$/m);
  assert.doesNotMatch(msg, /^Map:/m);
  assert.doesNotMatch(msg, /^\*FARE DETAILS\*$/m);
  assert.match(msg, /^\*NOTES\*$/m);
  assert.match(msg, /^1\. Sri Pallikondeswara swami temple, Surutapalli\.$/m);
  assert.match(msg, /^2\. Sri Vedanarayana swami temple, Nagalapuram\.$/m);
  assert.match(msg, /^3\. Vaaleswaran temple, Nagalapuram\.$/m);
  assert.match(msg, /^\*PAYMENT\*$/m);
  assert.match(msg, /^Advance Paid: ₹500$/m);
  assert.match(msg, /^Balance: \*₹17,815 \+ Parking\*$/m);
  assert.doesNotMatch(msg, /^\*Balance:/m);
  assert.doesNotMatch(msg, /Mode: UPI/);
});

test('Driver Duty Slip uses aligned section headers, Map, GUEST block, left-aligned Collect, and respects customerFuelAdvance', () => {
  const tripWithFuel = { ...jayaTrip, customerFuelAdvance: 2000 };
  const math = computeTripClosingMath(tripWithFuel);
  const msg = buildEnhancedDriverDutySlipWA(tripWithFuel, math);

  assert.match(msg, /^\*KALIDASS TRAVELS — DUTY SLIP\*$/m);
  assert.match(msg, /^Date: Wed, 09 Dec, 06:00 AM$/m);
  assert.match(msg, /^Route: Nagalapuram$/m);
  assert.match(msg, /^Map: https:\/\/maps\.google\.com\/\?q=Korattur/m);
  assert.match(msg, /^Driver: Selvam 26 Seater$/m);
  assert.match(msg, /^\*GUEST\*$/m);
  assert.match(msg, /^Name: Ms\. Jaya Nagalapuram$/m);
  assert.match(msg, /^\*FARE DETAILS\*$/m);
  assert.match(msg, /^\*PAYMENT\*$/m);
  assert.match(msg, /^Collect: \*₹15,815 \+ Parking\*$/m);
  assert.doesNotMatch(msg, /^\*Collect:/m);
  assert.doesNotMatch(msg, /Mode: UPI/);
});

test('Driver Duty Slip handles prepaid (₹0) and Office collector cleanly', () => {
  const prepaidTrip = { ...jayaTrip, agreedRate: 5000, advance: 5000, tollPolicy: 'All-Inclusive' };
  const msgPrepaid = buildEnhancedDriverDutySlipWA(prepaidTrip, computeTripClosingMath(prepaidTrip));
  assert.match(msgPrepaid, /^Collect: \*₹0 \(Prepaid\) \(All-Inclusive\)\*$/m);

  const officeTrip = { ...jayaTrip, agreedRate: 5000, advance: 500, paymentCollector: 'Office' };
  const msgOffice = buildEnhancedDriverDutySlipWA(officeTrip, computeTripClosingMath(officeTrip));
  assert.match(msgOffice, /^Collect: \*₹4,500 \+ Parking \(Pay to Office\)\*$/m);
});

test('Driver Duty Slip auto-adds WhatsApp-only note for foreign phone numbers', () => {
  const usaTrip = {
    id: 'KT/08DEC/09',
    customerName: 'Babu USA',
    phone: '+1 8980828629',
    vehicle: 'Swift Dzire',
    pickupDate: '2026-12-10',
    pickupTime: '02:00 AM',
    pickupLocation: 'Chennai Airport T2',
    dropLocation: 'Adyar, Chennai',
    flightNumber: 'EK 544',
    terminal: 'T2',
    agreedRate: 3700,
    advance: 500
  };
  const msg = buildEnhancedDriverDutySlipWA(usaTrip);
  assert.match(msg, /Foreign no: WhatsApp only/);
  assert.match(msg, /Name board: BABU USA/);
});

test('Customer Info keeps explicit Google Maps URL when pickup is a Maps link', () => {
  const mapsTrip = {
    ...jayaTrip,
    pickupLocation: 'https://maps.app.goo.gl/rhYwJVDeD23AFH123'
  };
  const parsed = splitPickupAndMap(mapsTrip.pickupLocation);
  assert.equal(parsed.hasExplicitMap, true);
  assert.equal(parsed.pickupText, 'Google Maps Pin');

  const msg = buildCustomerConfirmationWA(mapsTrip);
  assert.match(msg, /^Pickup: Google Maps Pin$/m);
  assert.match(msg, /^Map: https:\/\/maps\.app\.goo\.gl\/rhYwJVDeD23AFH123$/m);
});

test('Customer Booking Summary matches Customer Confirmation format', () => {
  const msg = buildCustomerBookingSummaryWA({
    ...jayaTrip,
    tripCategory: 'Outstation Round Trip',
    paxCount: '24'
  });
  assert.match(msg, /^Route: Nagalapuram$/m);
  assert.match(msg, /^Balance: \*₹17,815 \+ Parking\*$/m);
});

test('formatStructuredNoteLines preserves decimals and does not false-split single numbered item', () => {
  const lines = formatStructuredNoteLines('Wait 1.5 hrs at temple. Rs. 500 parking.');
  assert.deepEqual(lines, ['Wait 1.5 hrs at temple. Rs. 500 parking.']);
});

test('Driver Duty Slip includes compact TRIP CLOSE instructions with separate lines (≤ 36 chars/line)', () => {
  const msg = buildEnhancedDriverDutySlipWA(jayaTrip);
  assert.match(msg, /^\*TRIP CLOSE \(REPLY FORMAT\)\*$/m);
  assert.match(msg, /^Send Start & Close ODO photo \+ slips$/m);
  assert.match(msg, /^St Km:$/m);
  assert.match(msg, /^Cl Km:$/m);
  assert.match(msg, /^Toll:$/m);
  assert.match(msg, /^Permit:$/m);
  assert.match(msg, /^Parking:$/m);

  const closeBlock = msg.slice(msg.indexOf('*TRIP CLOSE'));
  for (const line of closeBlock.split('\n')) {
    assert.ok(line.length <= 36, `Line exceeds 36 chars (${line.length}): ${line}`);
  }
});

test('parseDriverClosingText handles messy real-world driver text and standardized 5-line format', () => {
  const messy = `St kms 377 299
Cl kms : 378 331
Total 1032
St 05:30 am 26.12. 26
Cl pm 05:30pm 28.12.26
Total: 3 days`;
  const parsedMessy = parseDriverClosingText(messy);
  assert.equal(parsedMessy.startKm, 377299);
  assert.equal(parsedMessy.closeKm, 378331);
  assert.equal(parsedMessy.totalKm, 1032);
  assert.equal(parsedMessy.actualDays, 3);
  assert.match(parsedMessy.startDateTime, /05:30 am/i);
  assert.match(parsedMessy.closeDateTime, /05:30pm/i);

  const std = `St Km: 377299
Cl Km: 378331
St Time: 26 Dec 05:30 AM
Cl Time: 28 Dec 05:30 PM
Toll: 1015
Permit: 900
Parking: 150`;
  const parsedStd = parseDriverClosingText(std);
  assert.equal(parsedStd.startKm, 377299);
  assert.equal(parsedStd.closeKm, 378331);
  assert.equal(parsedStd.totalKm, 1032);
  assert.equal(parsedStd.tollCharges, 1015);
  assert.equal(parsedStd.parkingCharges, 150);
  assert.equal(parsedStd.permitCharges, 900);

  // Empty fields must not bleed across lines
  const partial = `St Km: 12000
Cl Km: 12450
St Time:
Cl Time:
Toll:
Permit: 900
Parking:`;
  const parsedPartial = parseDriverClosingText(partial);
  assert.equal(parsedPartial.startKm, 12000);
  assert.equal(parsedPartial.closeKm, 12450);
  assert.equal(parsedPartial.totalKm, 450);
  assert.equal(parsedPartial.tollCharges, undefined);
  assert.equal(parsedPartial.permitCharges, 900);
  assert.equal(parsedPartial.parkingCharges, undefined);
});

test('computeTripClosingMath + ODO Check + Final Bill match real KT/23DEC/19 Innova closing (exact Quotation FARE DETAILS parity)', () => {
  const sanathTrip = {
    id: 'KT/23DEC/19',
    customerName: 'Sanath K Jatadharan',
    phone: '+91 9840012345',
    vehicle: 'Innova AC',
    vehicleNumber: 'TN 06 Q 9389',
    agreedRate: 19015,
    advance: 500,
    includedKm: 750,
    extraKmRate: 20,
    driverBata: 2100,
    statePermit: 900,
    tollPolicy: 'Toll Included, Parking Extra',
    days: 3
  };
  const closing = {
    startKm: 377299,
    closeKm: 378331,
    startDateTime: '26 Dec, 05:30 AM',
    closeDateTime: '28 Dec, 05:30 PM',
    actualDays: 3,
    tollCharges: 1015,
    permitCharges: 900
  };
  const math = computeTripClosingMath(sanathTrip, closing);
  assert.equal(math.isItemizedOutstation, true);
  assert.equal(math.actualKm, 1032);
  assert.equal(math.billableKm, 1032);
  assert.equal(math.kmBaseAmount, 20640);
  assert.equal(math.driverBata, 2100);
  assert.equal(math.tollCharges, 1015);
  assert.equal(math.permitCharges, 900);
  assert.equal(math.grossCustomerBill, 24655);
  assert.equal(math.customerBalanceToCollect, 24155);

  const dutyMsg = buildEnhancedDriverDutySlipWA(sanathTrip);
  assert.match(dutyMsg, /^Base \(750 km × ₹20\): ₹15,000$/m);
  assert.match(dutyMsg, /^Driver Bata: ₹2,100$/m);
  assert.match(dutyMsg, /^Tolls: ₹1,015$/m);
  assert.match(dutyMsg, /^Permit: ₹900$/m);
  assert.match(dutyMsg, /^\*Total Fare: ₹19,015\*$/m);

  const odoMsg = buildCustomerOdoCheckWA(sanathTrip, closing);
  assert.match(odoMsg, /^\*KALIDASS TRAVELS — TRIP READING\*$/m);
  assert.match(odoMsg, /^Start Km: 3,77,299$/m);
  assert.match(odoMsg, /^Close Km: 3,78,331$/m);
  assert.match(odoMsg, /^\*Total: 1,032 km\*$/m);
  assert.match(odoMsg, /^Please confirm reading\.$/m);

  const billMsg = buildCustomerFinalBillWA(sanathTrip, math, closing);
  assert.match(billMsg, /^\*KALIDASS TRAVELS — FINAL BILL\*$/m);
  assert.match(billMsg, /^\*TRIP\*$/m);
  assert.match(billMsg, /^\*FARE DETAILS\*$/m);
  assert.match(billMsg, /^Base \(1,032 km × ₹20\): ₹20,640$/m);
  assert.match(billMsg, /^Driver Bata: ₹2,100$/m);
  assert.match(billMsg, /^Tolls: ₹1,015$/m);
  assert.match(billMsg, /^Permit: ₹900$/m);
  assert.match(billMsg, /^\*Total Fare: ₹24,655\*$/m);
  assert.match(billMsg, /^\*PAYMENT\*$/m);
  assert.match(billMsg, /^Advance Paid: -₹500$/m);
  assert.match(billMsg, /^UPI: saravn\.appu@okhdfcbank$/m);
  assert.match(billMsg, /^Balance: \*₹24,155\*$/m);
});
