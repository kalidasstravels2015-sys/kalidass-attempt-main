import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTripTimeWindow,
  checkVehicleConflict,
  checkDriverConflict,
  getVehicleTripsForDate,
  getDriverTripsForDate,
  getUnassignedTripsForDate,
  buildVehicleRoster,
  buildDriverRoster,
  suggestNextStartTime
} from '../src/utils/vehicleCalendarHelper.js';
import { encodeTripForSheet, decodeTripFromSheet } from '../src/utils/adminBookingHelper.js';

const BASE_TRIPS = [
  {
    id: 'KT-101',
    customerName: 'Ramesh',
    pickupDate: '2026-12-22',
    pickupTime: '06:00 AM',
    returnDate: '2026-12-24',
    returnTime: '11:00 AM',
    vehicle: 'Innova Crysta',
    vehicleNumber: 'TN 09 AB 1234',
    driverName: 'Murugan',
    driverPhone: '9840011111',
    tripCategory: 'Outstation Round Trip',
    manifestStatus: 'Confirmed',
    bookedBy: 'Admin 1'
  },
  {
    id: 'KT-102',
    customerName: 'Unassigned Quote Guest',
    pickupDate: '2026-12-24',
    pickupTime: '05:00 PM',
    vehicle: 'Swift Dzire',
    vehicleNumber: '',
    driverName: '',
    tripCategory: 'Airport Transfer',
    manifestStatus: 'Confirmed',
    bookedBy: 'Admin 2'
  }
];

test('same-day back-to-back trip with 4h gap is CLEAR (no conflict)', () => {
  const candidate = {
    id: 'KT-103',
    customerName: 'Priya Airport',
    pickupDate: '2026-12-24',
    pickupTime: '03:00 PM',
    vehicleNumber: 'TN09AB1234', // normalized without spaces should still match
    tripCategory: 'Airport Transfer',
    manifestStatus: 'Confirmed'
  };
  const res = checkVehicleConflict(candidate, BASE_TRIPS, { bufferMinutes: 120 });
  assert.equal(res.level, 'clear');
  assert.equal(res.conflicts.length, 0);
});

test('same-day tight turnaround (45m gap < 2h buffer) triggers TIGHT warning', () => {
  const candidate = {
    id: 'KT-104',
    customerName: 'Tight Pickup',
    pickupDate: '2026-12-24',
    pickupTime: '11:45 AM',
    vehicleNumber: 'TN 09 AB 1234',
    tripCategory: 'Airport Transfer',
    manifestStatus: 'Confirmed'
  };
  const res = checkVehicleConflict(candidate, BASE_TRIPS, { bufferMinutes: 120 });
  assert.equal(res.level, 'tight');
  assert.equal(res.conflicts[0].gapMinutes, 45);
  assert.equal(res.conflicts[0].direction, 'after_closing');
});

test('overlapping time on closing day triggers OVERLAP conflict', () => {
  const candidate = {
    id: 'KT-105',
    customerName: 'Double Book Attempt',
    pickupDate: '2026-12-24',
    pickupTime: '09:30 AM',
    vehicleNumber: 'TN 09 AB 1234',
    tripCategory: 'Airport Transfer',
    manifestStatus: 'Confirmed'
  };
  const res = checkVehicleConflict(candidate, BASE_TRIPS, { bufferMinutes: 120 });
  assert.equal(res.level, 'overlap');
  assert.equal(res.conflicts[0].trip.id, 'KT-101');
  assert.equal(res.conflicts[0].direction, 'overlapping');
});

test('split-day cell lists closing trip and starting trip with safe gap annotation', () => {
  const tripsWithSecond = [
    ...BASE_TRIPS,
    {
      id: 'KT-103',
      customerName: 'Priya Airport',
      pickupDate: '2026-12-24',
      pickupTime: '03:00 PM',
      vehicleNumber: 'TN 09 AB 1234',
      driverName: 'Murugan',
      tripCategory: 'Airport Transfer',
      manifestStatus: 'Confirmed',
      bookedBy: 'Admin 2'
    }
  ];
  const roster = buildVehicleRoster([], tripsWithSecond);
  assert.equal(roster.length, 1);

  const dayItems = getVehicleTripsForDate(roster[0].key, '2026-12-24', tripsWithSecond, 120);
  assert.equal(dayItems.length, 2);
  assert.equal(dayItems[0].trip.id, 'KT-101');
  assert.equal(dayItems[0].role, 'end');
  assert.equal(dayItems[1].trip.id, 'KT-103');
  assert.equal(dayItems[1].role, 'single');
  assert.equal(dayItems[1].gapBeforeMinutes, 240);
  assert.equal(dayItems[1].gapStatus, 'safe');
});

test('unassigned pasted quote appears in unassigned queue on its date', () => {
  const unassigned = getUnassignedTripsForDate('2026-12-24', BASE_TRIPS);
  assert.equal(unassigned.length, 1);
  assert.equal(unassigned[0].trip.id, 'KT-102');
});

test('suggestNextStartTime adds buffer after closing trip', () => {
  const suggested = suggestNextStartTime(BASE_TRIPS[0], 120);
  assert.equal(suggested, '01:00 PM');
});

test('encodeTripForSheet / decodeTripFromSheet preserves bookedBy, updatedBy, and isServiceBlock', () => {
  const encoded = encodeTripForSheet({
    id: 'KT-201',
    customerName: 'Test Guest',
    pickupDate: '2026-12-25',
    pickupTime: '07:00 AM',
    bookedBy: 'Admin 2',
    updatedBy: 'Admin 3',
    isServiceBlock: true,
    notes: 'Oil change'
  });
  const decoded = decodeTripFromSheet(encoded);
  assert.equal(decoded.bookedBy, 'Admin 2');
  assert.equal(decoded.updatedBy, 'Admin 3');
  assert.equal(decoded.isServiceBlock, true);
  assert.equal(decoded.notes, 'Oil change');
});

test('buildVehicleRoster pins Own Company Vehicles first in priorityRank order', () => {
  const drivers = [
    { id: 'D1', name: 'Attached A', vehicle: 'Innova', plate: 'TN 18 BU 2385', isOwnVehicle: false },
    { id: 'D2', name: 'Company Car 2', vehicle: 'Swift Dzire', plate: 'TN 01 AA 2222', isOwnVehicle: true, priorityRank: 2 },
    { id: 'D3', name: 'Attached B', vehicle: 'Ertiga', plate: 'TN 09 CD 0243', isOwnVehicle: false },
    { id: 'D4', name: 'Company Car 1', vehicle: 'Innova Crysta', plate: 'TN 01 AA 1111', isOwnVehicle: true, priorityRank: 1 }
  ];
  const roster = buildVehicleRoster(drivers, []);
  assert.equal(roster[0].driverId, 'D4');
  assert.equal(roster[0].isOwnVehicle, true);
  assert.equal(roster[0].driverName, ''); // Company car must NOT hard-lock a single driver
  assert.equal(roster[1].driverId, 'D2');
  assert.equal(roster[1].isOwnVehicle, true);
  assert.equal(roster[2].isOwnVehicle, false);
  assert.equal(roster[3].isOwnVehicle, false);
});

test('rotating drivers on same Company Tempo: Hari busy on Tempo blocks Acting Duty for Hari AND blocks Karthik on Tempo at same time', () => {
  const companyTempoTrip = {
    id: 'KT-301',
    customerName: 'Group Tirupati',
    pickupDate: '2026-12-23',
    pickupTime: '06:00 AM',
    returnDate: '2026-12-23',
    returnTime: '08:00 PM',
    vehicle: '12-Seater Force Tempo',
    vehicleNumber: 'TN 14 AV 9837',
    driverName: 'Hari',
    driverPhone: '9597705482',
    tripCategory: 'Outstation Round Trip',
    manifestStatus: 'Confirmed'
  };

  // 1. Trying to book Tempo TN 14 AV 9837 with Karthik at 10:00 AM -> VEHICLE OVERLAP!
  const vehConf = checkVehicleConflict(
    {
      id: 'KT-302',
      pickupDate: '2026-12-23',
      pickupTime: '10:00 AM',
      vehicleNumber: 'TN 14 AV 9837',
      driverName: 'Karthik',
      driverPhone: '9000011111',
      tripCategory: 'Outstation Round Trip'
    },
    [companyTempoTrip]
  );
  assert.equal(vehConf.level, 'overlap');

  // 2. Trying to assign Hari to an Acting Driver duty (no plate) at 10:00 AM -> DRIVER OVERLAP!
  const drvConf = checkDriverConflict(
    {
      id: 'ACT-303',
      pickupDate: '2026-12-23',
      pickupTime: '10:00 AM',
      vehicleNumber: '',
      driverName: 'Hari',
      driverPhone: '9597705482',
      tripCategory: 'Acting Driver'
    },
    [companyTempoTrip]
  );
  assert.equal(drvConf.level, 'overlap');

  // 3. Acting Driver record (no plate) appears in Driver roster, NOT Vehicle roster
  const actingOnly = {
    id: 'D-ACT',
    name: 'Karthik',
    phone: '9000011111',
    category: 'Acting Driver',
    partnerType: 'Acting Driver',
    vehicle: 'Acting Driver',
    plate: ''
  };
  const vRoster = buildVehicleRoster([actingOnly], []);
  const dRoster = buildDriverRoster([actingOnly], [companyTempoTrip]);
  assert.equal(vRoster.length, 0);
  assert.equal(dRoster.length, 2); // Karthik + Hari from trip
  const hariDuties = getDriverTripsForDate('DRV_PHONE:9597705482', '2026-12-23', [companyTempoTrip]);
  assert.equal(hariDuties.length, 1);
});

test('past trip closed administratively on a later day does NOT bleed into today or trigger OVERLAP', () => {
  const closedYesterdayTrip = {
    id: 'KT-401',
    customerName: 'Mr Deepak',
    pickupDate: '2026-12-21',
    pickupTime: '06:00 AM',
    returnDate: '2026-12-21',
    vehicle: 'Swift Dzire',
    vehicleNumber: 'TN 14 AM 6796',
    tripCategory: 'Outstation Round Trip',
    manifestStatus: 'Completed',
    // Admin clicked "Complete" the next day at 12:11 PM IST (06:41 UTC)
    completedAt: '2026-12-22T06:41:00.000Z'
  };
  const todayTrip = {
    id: 'KT-402',
    customerName: 'Mr Carlos Rubio',
    pickupDate: '2026-12-22',
    pickupTime: '11:00 AM',
    vehicle: 'Swift Dzire',
    vehicleNumber: 'TN 14 AM 6796',
    tripCategory: 'Outstation Round Trip',
    manifestStatus: 'Confirmed'
  };

  const win = getTripTimeWindow(closedYesterdayTrip);
  assert.equal(win.startIso, '2026-12-21');
  assert.equal(win.endIso, '2026-12-21');
  assert.equal(win.isMultiDay, false);

  const todayItems = getVehicleTripsForDate('PLATE:TN14AM6796', '2026-12-22', [closedYesterdayTrip, todayTrip], 120);
  assert.equal(todayItems.length, 1);
  assert.equal(todayItems[0].trip.id, 'KT-402');

  const yesterdayItems = getVehicleTripsForDate('PLATE:TN14AM6796', '2026-12-21', [closedYesterdayTrip, todayTrip], 120);
  assert.equal(yesterdayItems.length, 1);
  assert.equal(yesterdayItems[0].trip.id, 'KT-401');
});

test('same-day trip closed early shortens its window to free the vehicle sooner', () => {
  const earlyClosedTrip = {
    id: 'KT-403',
    customerName: 'Early Return',
    pickupDate: '2026-12-22',
    pickupTime: '06:00 AM',
    vehicle: 'Swift Dzire',
    vehicleNumber: 'TN 14 AM 6796',
    tripCategory: 'Outstation Round Trip',
    manifestStatus: 'Completed',
    // Closed at 02:00 PM IST (08:30 UTC) on the same day
    completedAt: '2026-12-22T08:30:00.000Z'
  };

  const win = getTripTimeWindow(earlyClosedTrip);
  assert.equal(win.startIso, '2026-12-22');
  assert.equal(win.endIso, '2026-12-22');
  assert.equal(win.endTimeLabel, '02:00 PM');
  assert.equal(win.isEstimatedEnd, false);
});
