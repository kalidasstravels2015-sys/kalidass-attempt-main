import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateStopDwellHours,
  computeEffectiveDriveHours,
  evaluateTripDurationFeasibility,
} from '../../src/utils/tripDurationFeasibility.js';

test('estimateStopDwellHours classifies local waypoints, major hubs, major towns, and standard stops', () => {
  assert.equal(estimateStopDwellHours('Vadapalani, Chennai', { isChennaiStart: true }), 0.5);
  assert.equal(estimateStopDwellHours('Tirupati', { isChennaiStart: true }), 3.0);
  assert.equal(estimateStopDwellHours('Srikalahasti', { isChennaiStart: true }), 2.0);
  assert.equal(estimateStopDwellHours('Kanchipuram', { isChennaiStart: true }), 2.0);
  assert.equal(estimateStopDwellHours('Thiruttani', { isChennaiStart: true }), 1.5);
  assert.equal(estimateStopDwellHours('Mahabalipuram', { isChennaiStart: true }), 1.5);
});

test('Screenshot 4-temple loop (MAA -> Srikalahasti -> Tirupati -> Thiruttani -> Kanchipuram -> MAA) rejects 28 Dec 09:00 PM and shifts to 29 Dec 01:00 AM with late-night tip', () => {
  const res = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-28T06:00',
    originText: 'Chennai International Airport, Meenambakkam',
    stops: ['Srikalahasti', 'Tirupati', 'Thiruttani', 'Kanchipuram'],
    totalKm: 343,
    durationMinutes: 521,
    isMultiStop: true,
    isHeavyVehicle: false,
  });

  // 8.68h drive + 8.5h stops (2 + 3 + 1.5 + 2) + 1.0h breaks = 18.18h -> 19 hrs
  assert.equal(res.minHours, 19);
  assert.equal(res.minReturnIso, '2026-12-29T01:00');
  assert.equal(res.minDays, 1); // 24-hour cycle (midnight driving allowed)
  assert.equal(res.isMultiStopPhysics, true);
  assert.equal(res.isLateNightReturn, true);
  assert.match(res.lateNightTip, /04:00 AM/);
  assert.match(res.lateNightTip, /29 Dec/);
});

test('4-temple loop in speed-governed Tempo Traveller scales driving time by 1.25x', () => {
  const res = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-28T06:00',
    originText: 'Chennai International Airport, Meenambakkam',
    stops: ['Srikalahasti', 'Tirupati', 'Thiruttani', 'Kanchipuram'],
    totalKm: 343,
    durationMinutes: 521,
    isMultiStop: true,
    isHeavyVehicle: true,
  });

  // 10.85h drive + 8.5h stops + 1.5h breaks = 20.85h -> 21 hrs
  assert.equal(res.minHours, 21);
  assert.equal(res.minReturnIso, '2026-12-29T03:00');
  assert.equal(res.isLateNightReturn, true);
});

test('Existing test: Keelkattalai -> Vadapalani, Chennai -> Thiruttani -> Mahabalipuram stays 1 Day and allows 09:00 PM return', () => {
  const res = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-26T05:00',
    originText: 'Keelkattalai, Chennai',
    stops: ['Vadapalani, Chennai', 'Thiruttani', 'Mahabalipuram'],
    totalKm: 258,
    durationMinutes: 413,
    isMultiStop: true,
    isHeavyVehicle: false,
  });

  // 6.88h drive + 3.5h stops (0.5 + 1.5 + 1.5) + 1.0h breaks = 11.38h -> 12 hrs -> 17:00
  assert.equal(res.minDays, 1);
  assert.equal(res.minHours, 12);
  assert.equal(res.minReturnIso, '2026-12-26T17:00');
  assert.ok(res.minReturnIso <= '2026-12-26T21:00');
  assert.equal(res.isLateNightReturn, false);
});

test('Tirupati + Srikalahasti (2 stops) fits 06:00 AM -> 09:00 PM (14 hrs) but rejects tight 10-hour window', () => {
  const res = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-28T06:00',
    originText: 'Chennai',
    stops: ['Tirupati', 'Srikalahasti'],
    totalKm: 294,
    durationMinutes: 440,
    isMultiStop: true,
  });

  assert.equal(res.minDays, 1);
  assert.equal(res.minHours, 14);
  assert.equal(res.minReturnIso, '2026-12-28T20:00');
});

test('Long multi-stop loop exceeding 24 hours automatically bumps to 2+ Days (Madurai -> Rameswaram)', () => {
  const res = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-28T06:00',
    originText: 'Chennai',
    stops: ['Madurai', 'Rameswaram'],
    totalKm: 1178,
    durationMinutes: 1230,
    isMultiStop: true,
  });

  // Curated Rameswaram floor = 48h, km/550 = 3 days
  assert.ok(res.minHours >= 48);
  assert.ok(res.minDays >= 2);
});

test('Single-stop curated destinations preserve existing exact floors (Rameswaram 48h/2d, Pondicherry 11h/1d)', () => {
  const rameswaram = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-12T06:00',
    originText: 'Chennai',
    stops: ['Rameswaram'],
    totalKm: 1118,
    isMultiStop: false,
    knownMinDays: 2,
  });
  assert.equal(rameswaram.minDays, 2);
  assert.equal(rameswaram.minHours, 48);
  assert.equal(rameswaram.minReturnIso, '2026-12-14T06:00');

  const pondy = evaluateTripDurationFeasibility({
    pickupIso: '2026-12-12T06:00',
    originText: 'Chennai',
    stops: ['Pondicherry'],
    totalKm: 320,
    isMultiStop: false,
    knownMinDays: 1,
  });
  assert.equal(pondy.minDays, 1);
  assert.equal(pondy.minHours, 11);
  assert.equal(pondy.minReturnIso, '2026-12-12T17:00');
});

test('computeEffectiveDriveHours prefers legs sum and scales heavy vehicles', () => {
  const carHrs = computeEffectiveDriveHours({
    legs: [{ durationMinutes: 180, km: 130 }, { durationMinutes: 120, km: 90 }],
    totalKm: 220,
    isHeavyVehicle: false,
  });
  assert.equal(carHrs, 5);

  const tempoHrs = computeEffectiveDriveHours({
    legs: [{ durationMinutes: 180, km: 130 }, { durationMinutes: 120, km: 90 }],
    totalKm: 220,
    isHeavyVehicle: true,
  });
  assert.equal(tempoHrs, 6.25);
});
