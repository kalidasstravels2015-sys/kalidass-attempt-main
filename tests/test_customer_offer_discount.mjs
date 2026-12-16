import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCustomerDiscount,
  findLastCustomerOffer,
  encodeTripForSheet,
  decodeTripFromSheet,
  buildCustomerConfirmationWA,
  buildCustomerBookingSummaryWA,
  buildCustomerFinalBillAndReviewWA
} from '../src/utils/adminBookingHelper.js';
import { computeTripClosingMath } from '../src/components/admin/dispatch/dispatchStore.js';

test('computeCustomerDiscount calculates 5% Local, ₹1/km Outstation, 1% Outstation, and flat offers', () => {
  const local5 = computeCustomerDiscount({
    baseFare: 2600,
    discountType: 'percent',
    discountValue: 5
  });
  assert.equal(local5.discountAmount, 130);
  assert.equal(local5.finalFare, 2470);
  assert.equal(local5.discountLabel, 'Regular Customer Offer (5% Off)');

  const out1Km = computeCustomerDiscount({
    baseFare: 4000,
    discountType: 'per_km',
    discountValue: 1,
    kmBasis: 250
  });
  assert.equal(out1Km.discountAmount, 250);
  assert.equal(out1Km.finalFare, 3750);
  assert.equal(out1Km.discountLabel, 'Regular Customer Offer (₹1/km × 250 km)');

  const out1Pct = computeCustomerDiscount({
    baseFare: 5000,
    discountType: 'percent',
    discountValue: 1
  });
  assert.equal(out1Pct.discountAmount, 50);
  assert.equal(out1Pct.finalFare, 4950);

  const flat = computeCustomerDiscount({
    baseFare: 3000,
    discountType: 'flat',
    discountValue: 300
  });
  assert.equal(flat.discountAmount, 300);
  assert.equal(flat.finalFare, 2700);
});

test('encodeTripForSheet and decodeTripFromSheet preserve discount metadata', () => {
  const trip = {
    id: 'KT/15DEC/03',
    customerName: 'Nobuhito AOKI',
    phone: '9840012345',
    vehicle: 'Sedan AC',
    tripCategory: 'Chennai Local (8h / 80 km)',
    pickupDate: '2026-12-19',
    pickupTime: '05:00 AM',
    pickupLocation: 'Prestige Bella Vista, Iyyappanthangal',
    dropLocation: 'Chennai Local',
    quotedFare: 2600,
    agreedRate: 2470,
    advance: 500,
    discountType: 'percent',
    discountValue: 5,
    discountAmount: 130,
    discountLabel: 'Regular Customer Offer (5% Off)',
    manifestStatus: 'Confirmed'
  };

  const encoded = encodeTripForSheet(trip);
  const decoded = decodeTripFromSheet(encoded);

  assert.equal(decoded.quotedFare, 2600);
  assert.equal(decoded.agreedRate, 2470);
  assert.equal(decoded.discountType, 'percent');
  assert.equal(decoded.discountValue, 5);
  assert.equal(decoded.discountAmount, 130);
  assert.equal(decoded.discountLabel, 'Regular Customer Offer (5% Off)');
});

test('WhatsApp confirmation, summary, and final bill display applied regular customer offer', () => {
  const trip = {
    id: 'KT/15DEC/03',
    customerName: 'Nobuhito AOKI',
    phone: '9840012345',
    vehicle: 'Sedan AC',
    tripCategory: 'Chennai Local (8h / 80 km)',
    pickupDate: '2026-12-19',
    pickupTime: '05:00 AM',
    pickupLocation: 'Prestige Bella Vista, Iyyappanthangal',
    dropLocation: 'Chennai Local',
    quotedFare: 2600,
    agreedRate: 2470,
    advance: 500,
    tollPolicy: 'Extra at Actuals',
    discountType: 'percent',
    discountValue: 5,
    discountAmount: 130,
    discountLabel: 'Regular Customer Offer (5% Off)'
  };

  const confirmWA = buildCustomerConfirmationWA(trip);
  assert.match(confirmWA, /Standard Fare: ₹2,600/);
  assert.match(confirmWA, /Regular Customer Offer \(5% Off\): -₹130/);
  assert.match(confirmWA, /Total Fare: \*₹2,470\*/);
  assert.match(confirmWA, /Balance: \*₹1,970 \+ Toll & Parking\*/);

  const summaryWA = buildCustomerBookingSummaryWA(trip);
  assert.match(summaryWA, /Standard Fare: ₹2,600/);
  assert.match(summaryWA, /Regular Customer Offer \(5% Off\): -₹130/);
  assert.match(summaryWA, /Total Fare: \*₹2,470\*/);

  const math = computeTripClosingMath(trip);
  const billWA = buildCustomerFinalBillAndReviewWA(trip, math, '');
  assert.match(billWA, /Standard Fare: ₹2,600/);
  assert.match(billWA, /Regular Customer Offer \(5% Off\): -₹130/);
  assert.match(billWA, /Discounted Fare: ₹2,470/);
});

test('findLastCustomerOffer detects repeat customer previous offer by phone or name', () => {
  const pastTrips = [
    {
      id: 'KT-1',
      customerName: 'Nobuhito AOKI',
      phone: '+91 98400 12345',
      discountType: 'percent',
      discountValue: 5,
      discountLabel: 'Regular Customer Offer (5% Off)',
      updatedAt: '2026-12-15T10:00:00.000Z'
    }
  ];

  const byPhone = findLastCustomerOffer(pastTrips, '9840012345', '');
  assert.equal(byPhone?.discountType, 'percent');
  assert.equal(byPhone?.discountValue, 5);

  const byName = findLastCustomerOffer(pastTrips, '', 'nobuhito aoki');
  assert.equal(byName?.discountType, 'percent');
  assert.equal(byName?.discountValue, 5);
});
