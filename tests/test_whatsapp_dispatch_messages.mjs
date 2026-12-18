import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerConfirmationWA,
  buildCustomerBookingSummaryWA,
  buildEnhancedDriverDutySlipWA,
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

test('Customer Info uses aligned section headers, short Date, left-aligned Balance, clean Notes, and no auto Map URL', () => {
  const msg = buildCustomerConfirmationWA(jayaTrip);

  assert.match(msg, /^\*KALIDASS TRAVELS — CONFIRMED\*$/m);
  assert.match(msg, /^Date: Wed, 09 Dec, 06:00 AM$/m);
  assert.match(msg, /^Pickup: Korattur, Chennai$/m);
  assert.match(msg, /^Route: Nagalapuram$/m);
  assert.doesNotMatch(msg, /^Map:/m);
  assert.match(msg, /^\*FARE DETAILS\*$/m);
  assert.match(msg, /^\*Total Fare: ₹18,315\*$/m);
  assert.match(msg, /^Included: 350 km$/m);
  assert.match(msg, /^Extra: ₹36\/km$/m);
  assert.match(msg, /^\*NOTES\*$/m);
  assert.match(msg, /^1\. Sri Pallikondeswara swami temple, Surutapalli\.$/m);
  assert.match(msg, /^2\. Sri Vedanarayana swami temple, Nagalapuram\.$/m);
  assert.match(msg, /^3\. Vaaleswaran temple, Nagalapuram\.$/m);
  assert.match(msg, /^\*PAYMENT\*$/m);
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
