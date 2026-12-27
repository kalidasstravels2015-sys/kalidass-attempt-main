import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAdminSessionActive,
  parseDriverPasteText,
  parseContactPasteText,
  extractMapsPinFromText,
  pruneQuoteVault,
  mergeQuoteVaults,
  buildBrokerAssignUrl,
  buildBrokerAssignLinkWA,
  QUOTE_VAULT_TTL_MS
} from '../src/utils/fastDispatchHelpers.js';
import { sanitizeTripForBroker } from '../functions/api/broker-assign.js';
import { cleanCustomerDisplayName, buildEnhancedDriverDutySlipWA } from '../src/utils/adminBookingHelper.js';
import { groupTripsByOperationsColumn } from '../src/components/admin/dispatch/dispatchStore.js';

test('parseDriverPasteText parses compact single-line broker WhatsApp message', () => {
  const res = parseDriverPasteText('TN09DQ7988 Manikandan 9840998877 Crysta');
  assert.equal(res.plate, 'TN 09 DQ 7988');
  assert.equal(res.driverName, 'Manikandan');
  assert.equal(res.phone, '9840998877');
  assert.equal(res.vehicle, 'Innova Crysta');
  assert.equal(res.category, 'Innova Crysta');
  assert.equal(res.hasAny, true);
});

test('parseDriverPasteText parses multi-line labeled vendor details with spaced phone and hyphenated plate', () => {
  const raw = `
    Vehicle No: TN-06-Q-9389
    Car: White AC Ertiga
    Driver Name: LOGANATHAN K
    Mobile: +91 98407 76655
  `;
  const res = parseDriverPasteText(raw);
  assert.equal(res.plate, 'TN 06 Q 9389');
  assert.equal(res.driverName, 'Loganathan K');
  assert.equal(res.phone, '9840776655');
  assert.equal(res.vehicle, 'Maruti Ertiga');
});

test('parseDriverPasteText parses vCard contact payload', () => {
  const vcard = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Senthil Kumar',
    'TEL;TYPE=CELL:+91 98401 55443',
    'END:VCARD'
  ].join('\n');
  const res = parseDriverPasteText(vcard);
  assert.equal(res.driverName, 'Senthil Kumar');
  assert.equal(res.phone, '9840155443');
  assert.equal(res.hasAny, true);
});

test('parseContactPasteText splits customer name and Indian or international phone', () => {
  const r1 = parseContactPasteText('Mr Vincent Manoj +91 98401 23456');
  assert.equal(r1.name, 'Mr Vincent Manoj');
  assert.match(r1.phone, /98401\s?23456/);

  const r2 = parseContactPasteText('9840654321 Sanath Jatadharan');
  assert.equal(r2.name, 'Sanath Jatadharan');
  assert.match(r2.phone, /98406\s?54321/);
});

test('extractMapsPinFromText detects maps.app.goo.gl and preserves address', () => {
  const r1 = extractMapsPinFromText('12/4 Gandhi Rd Porur https://maps.app.goo.gl/abc123XYZ');
  assert.equal(r1.hasMap, true);
  assert.equal(r1.mapUrl, 'https://maps.app.goo.gl/abc123XYZ');
  assert.equal(r1.cleanAddress, '12/4 Gandhi Rd Porur');

  const r2 = extractMapsPinFromText('Just plain text without any link');
  assert.equal(r2.hasMap, false);
  assert.equal(r2.mapUrl, '');
});

test('pruneQuoteVault enforces 7-day TTL, deduplication, and dismissed exclusions', () => {
  const now = Date.parse('2026-12-27T01:00:00.000Z');
  const expiredIso = new Date(now - QUOTE_VAULT_TTL_MS - 60_000).toISOString();
  const freshIso = new Date(now - 5 * 60_000).toISOString();
  const newerIso = new Date(now - 60_000).toISOString();

  const pruned = pruneQuoteVault(
    [
      { quoteRef: 'Q-OLD-1', agreedRate: 1800, createdAt: expiredIso },
      { quoteRef: '#Q-271226-1', agreedRate: 3000, createdAt: freshIso, updatedAt: freshIso },
      { quoteRef: 'Q-271226-1', agreedRate: 3200, createdAt: freshIso, updatedAt: newerIso },
      { quoteRef: 'Q-271226-2', agreedRate: 5000, createdAt: newerIso }
    ],
    now,
    ['q-271226-2']
  );

  assert.equal(pruned.length, 1);
  assert.equal(pruned[0].quoteRef, 'Q-271226-1');
  assert.equal(pruned[0].agreedRate, 3200);

  const merged = mergeQuoteVaults(
    [{ quoteRef: 'Q-A', agreedRate: 2100, createdAt: new Date().toISOString() }],
    [{ quoteRef: 'Q-B', agreedRate: 4500, createdAt: new Date().toISOString() }],
    []
  );
  assert.equal(merged.length, 2);
});

test('Broker allotment link & sanitized payload NEVER expose customer fare, advance, phone, or name', () => {
  const sensitiveRow = {
    id: 'KT/23DEC/03',
    manifest_status: 'Confirmed',
    pickup_date: '2026-12-26',
    customer_name: 'Mr Vincent Manoj',
    phone: '+91 98401 23456',
    driver_name: '',
    vehicle_number: '',
    data: {
      id: 'KT/23DEC/03',
      customerName: 'Mr Vincent Manoj',
      phone: '+91 98401 23456',
      pickupDate: '2026-12-26',
      returnDate: '2026-12-29',
      pickupTime: '06:00 AM',
      pickupLocation: 'Porur, Chennai',
      dropLocation: 'Madurai',
      route: 'Porur, Chennai → Madurai',
      vehicle: 'Innova Crysta',
      agreedRate: 24888,
      advance: 500,
      balance: 24388,
      notes: 'VIP corporate guest'
    }
  };

  const sanitized = sanitizeTripForBroker(sensitiveRow);
  const serialized = JSON.stringify(sanitized);
  assert.equal(sanitized.id, 'KT/23DEC/03');
  assert.equal(sanitized.vehicle, 'Innova Crysta');
  assert.equal(serialized.includes('24888'), false);
  assert.equal(serialized.includes('24388'), false);
  assert.equal(serialized.includes('98401'), false);
  assert.equal(serialized.includes('Vincent'), false);
  assert.equal(serialized.includes('VIP'), false);

  const url = buildBrokerAssignUrl('KT/23DEC/03', 'tok123456789', 'https://kalidasstravels.in');
  assert.equal(url, 'https://kalidasstravels.in/trip-assign/?id=KT%2F23DEC%2F03&k=tok123456789');

  const wa = buildBrokerAssignLinkWA(sensitiveRow.data, url);
  assert.equal(wa.includes('24888'), false);
  assert.equal(wa.includes('98401'), false);
  assert.equal(wa.includes('Vincent'), false);
  assert.equal(wa.includes('Innova Crysta'), true);
  assert.equal(wa.includes(url), true);
});

test('isAdminSessionActive matches CleanOperationsDesk real unlock storage (kt_admin_pin_verified_until only)', () => {
  const prevWindow = globalThis.window;
  try {
    const makeStorage = (initial = {}) => {
      const map = new Map(Object.entries(initial));
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
      };
    };

    // Public visitor: empty storage
    globalThis.window = { localStorage: makeStorage(), sessionStorage: makeStorage() };
    assert.equal(isAdminSessionActive(), false);

    // Real CleanOperationsDesk unlock: ONLY kt_admin_pin_verified_until in localStorage
    globalThis.window = {
      localStorage: makeStorage({ kt_admin_pin_verified_until: String(Date.now() + 86400000) }),
      sessionStorage: makeStorage()
    };
    assert.equal(isAdminSessionActive(), true);

    // Expired localStorage unlock
    globalThis.window = {
      localStorage: makeStorage({ kt_admin_pin_verified_until: String(Date.now() - 60000) }),
      sessionStorage: makeStorage()
    };
    assert.equal(isAdminSessionActive(), false);

    // Active sessionStorage unlock (same tab)
    globalThis.window = {
      localStorage: makeStorage(),
      sessionStorage: makeStorage({ kt_admin_pin_verified: 'true' })
    };
    assert.equal(isAdminSessionActive(), true);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('cleanCustomerDisplayName strips Android contact underscores and trailing Cus/Cust tags in Duty Slips', () => {
  assert.equal(cleanCustomerDisplayName('Krishna_Bhattaru Cus'), 'Krishna Bhattaru');
  assert.equal(cleanCustomerDisplayName('Suresh_Kumar cust.'), 'Suresh Kumar');
  assert.equal(cleanCustomerDisplayName('Mr Vincent Manoj'), 'Mr Vincent Manoj');

  const slip = buildEnhancedDriverDutySlipWA({
    id: 'KT/13DEC/06',
    customerName: 'Krishna_Bhattaru Cus',
    phone: '+17316142463',
    pickupDate: '2026-12-15',
    pickupTime: '04:00 AM',
    pickupLocation: 'Chennai Airport',
    dropLocation: 'Vellore',
    vehicle: 'Maruti Ertiga',
    vehicleNumber: 'TN 85 W 4093',
    driverName: 'Moorthy',
    agreedRate: 6886,
    advance: 500
  });
  assert.equal(slip.includes('Name: Krishna Bhattaru'), true);
  assert.equal(slip.includes('Krishna_Bhattaru Cus'), false);
});

test('groupTripsByOperationsColumn separates daily Closing trips (overdue + ending today) from multi-day On Trip', () => {
  const trips = [
    { id: 'T-OVERDUE', manifestStatus: 'On Trip', pickupDate: '2026-12-24', returnDate: '2026-12-26', pickupTime: '06:00 AM' },
    { id: 'T-TODAY-1D', manifestStatus: 'On Trip', pickupDate: '2026-12-27', returnDate: '', pickupTime: '07:00 AM' },
    { id: 'T-TODAY-MD', manifestStatus: 'On Trip', pickupDate: '2026-12-25', returnDate: '2026-12-27', pickupTime: '06:00 AM' },
    { id: 'T-RUNNING', manifestStatus: 'On Trip', pickupDate: '2026-12-26', returnDate: '2026-12-29', pickupTime: '06:00 AM' },
    { id: 'T-TOMORROW', manifestStatus: 'On Trip', pickupDate: '2026-12-26', returnDate: '2026-12-28', pickupTime: '06:00 AM' }
  ];

  const todayGrouped = groupTripsByOperationsColumn(trips, { closingDateIso: '2026-12-27' });
  assert.deepEqual(
    todayGrouped.closing.map((t) => t.id),
    ['T-OVERDUE', 'T-TODAY-MD', 'T-TODAY-1D']
  );
  assert.deepEqual(
    todayGrouped.ontrip.map((t) => t.id),
    ['T-RUNNING', 'T-TOMORROW']
  );

  const tomorrowGrouped = groupTripsByOperationsColumn(trips, {
    closingDateIso: '2026-12-28',
    exactClosingOnly: true
  });
  assert.deepEqual(
    tomorrowGrouped.closing.map((t) => t.id),
    ['T-TOMORROW']
  );
});
