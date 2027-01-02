/**
 * Verified High-Intent Programmatic SEO Route Catalog — Kalidass Travels
 *
 * Built strictly on top of our Single Source of Truth:
 *   - src/lib/tollCorridors.js (64 verified NHAI FASTag + Google Routes corridors)
 *   - src/data/tariffConfig.generated.js (Master SSOT Tariffs & Policies)
 *
 * Generates 192 verified, non-spam, high-intent pages across 3 search intents:
 *   1. /routes/chennai-to-<dest>-drop-taxi/         (64 One-Way Drop & Outstation routes)
 *   2. /routes/<dest>-to-chennai-drop-taxi/         (64 Reverse Return-Leg Drop routes)
 *   3. /routes/chennai-airport-to-<dest>-taxi/      (64 Chennai Airport MAA Outstation transfers)
 */

import { getAllTollCorridors } from './tollCorridors.js';
import tariffConfig from '../data/tariffConfig.generated.js';

const VEHICLES = tariffConfig.vehicles || {};
const POLICIES = tariffConfig.policies || {};

function slugifyPart(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function estimateDriveDuration(km) {
  const hrsFloat = Math.max(1, Number(km || 0) / 56);
  const hrs = Math.floor(hrsFloat);
  const mins = Math.round((hrsFloat - hrs) * 60 / 15) * 15;
  if (mins >= 60) return `${hrs + 1} hrs`;
  if (mins === 0) return `${hrs} hrs`;
  return `${hrs} hr ${mins} min`;
}

function computeOneWayCars(km) {
  const minDropKm = Number(VEHICLES['Swift Dzire']?.min_drop_km || 130);
  const billableKm = Math.max(Math.round(Number(km) || 0), minDropKm);

  const specs = [
    { key: 'Swift Dzire', name: 'Sedan (Dzire / Etios)', seats: '4 Passengers', bags: '2 Bags', rate: Number(VEHICLES['Swift Dzire']?.one_way_rate || 16), bata: Number(VEHICLES['Swift Dzire']?.driver_bata || 500), permitKey: 'sedan' },
    { key: 'Maruti Ertiga', name: 'SUV (Maruti Ertiga)', seats: '6 Passengers', bags: '3 Bags', rate: Number(VEHICLES['Maruti Ertiga']?.one_way_rate || 19), bata: Number(VEHICLES['Maruti Ertiga']?.driver_bata || 700), permitKey: 'suv' },
    { key: 'Kia Carens', name: 'SUV (Kia Carens)', seats: '6 Passengers', bags: '3 Bags', rate: Number(VEHICLES['Kia Carens']?.one_way_rate || 21), bata: Number(VEHICLES['Kia Carens']?.driver_bata || 700), permitKey: 'suv' },
    { key: 'Innova', name: 'Toyota Innova', seats: '7 Passengers', bags: '4 Bags', rate: Number(VEHICLES['Innova']?.one_way_rate || 22), bata: Number(VEHICLES['Innova']?.driver_bata || 700), permitKey: 'muv' },
    { key: 'Innova Crysta', name: 'Toyota Innova Crysta', seats: '7 Passengers', bags: '4 Bags', rate: Number(VEHICLES['Innova Crysta']?.one_way_rate || 25), bata: Number(VEHICLES['Innova Crysta']?.driver_bata || 700), permitKey: 'muv' }
  ];

  return specs.map((v) => ({
    ...v,
    billableKm,
    baseFare: billableKm * v.rate + v.bata,
    advance: Number(POLICIES.advance || 500)
  }));
}

function computeRoundTripFleet(oneWayKm) {
  const km = Math.round(Number(oneWayKm) || 0);
  const roundKm = km * 2;
  const recommendedDays = km <= 190 ? 1 : km <= 380 ? 2 : 3;

  const specs = [
    { name: 'Sedan (Dzire / Etios)', seats: '4 Passengers', bags: '2 Bags', rate: Number(VEHICLES['Swift Dzire']?.round_trip_rate || 14), bata: Number(VEHICLES['Swift Dzire']?.driver_bata || 500), minDayKm: 250, advance: Number(POLICIES.advance || 500), isTempo: false, permitKey: 'sedan' },
    { name: 'SUV (Maruti Ertiga)', seats: '6 Passengers', bags: '3 Bags', rate: Number(VEHICLES['Maruti Ertiga']?.round_trip_rate || 17), bata: Number(VEHICLES['Maruti Ertiga']?.driver_bata || 700), minDayKm: 250, advance: Number(POLICIES.advance || 500), isTempo: false, permitKey: 'suv' },
    { name: 'Toyota Innova Crysta', seats: '7 Passengers', bags: '4 Bags', rate: Number(VEHICLES['Innova Crysta']?.round_trip_rate || 22), bata: Number(VEHICLES['Innova Crysta']?.driver_bata || 700), minDayKm: 250, advance: Number(POLICIES.advance || 500), isTempo: false, permitKey: 'muv' },
    { name: '12-Seater Tempo Traveller', seats: '12 Passengers', bags: '10 Bags', rate: Number(VEHICLES['12-Seater Luxury Force Tempo']?.round_trip_rate || 24), bata: Number(VEHICLES['12-Seater Luxury Force Tempo']?.driver_bata || 800), minDayKm: 300, advance: Number(POLICIES.tempo_advance || 1000), isTempo: true, permitKey: 'tempo' },
    { name: '17-Seater Tempo Traveller', seats: '17 Passengers', bags: '15 Bags', rate: Number(VEHICLES['17-Seater Executive Force Tempo']?.round_trip_rate || 26), bata: Number(VEHICLES['17-Seater Executive Force Tempo']?.driver_bata || 900), minDayKm: 300, advance: Number(POLICIES.tempo_advance || 1000), isTempo: true, permitKey: 'tempo' },
    { name: 'Force Urbania VIP (16+1)', seats: '16 Passengers', bags: '16 Bags', rate: Number(VEHICLES['Force Urbania']?.round_trip_rate || 38), bata: Number(VEHICLES['Force Urbania']?.driver_bata || 1100), minDayKm: 300, advance: Number(POLICIES.tempo_advance || 1000), isTempo: true, permitKey: 'tempo' }
  ];

  return {
    recommendedDays,
    roundKm,
    vehicles: specs.map((v) => {
      const billableKm = Math.max(roundKm, recommendedDays * v.minDayKm);
      const totalBata = recommendedDays * v.bata;
      return {
        ...v,
        billableKm,
        totalBata,
        baseFare: billableKm * v.rate + totalBata
      };
    })
  };
}

let cachedRoutes = null;

export function getAllSeoRoutes() {
  if (cachedRoutes) return cachedRoutes;

  const corridors = getAllTollCorridors();
  const routes = [];
  const seenSlugs = new Set();

  for (const c of corridors) {
    const destName = String(c.destination || '').trim();
    if (!destName) continue;

    // Derive clean destination slug from corridor slug ("chennai-to-madurai" -> "madurai")
    const destSlug = String(c.slug || '')
      .replace(/^chennai-to-/i, '')
      .trim() || slugifyPart(destName);

    if (!destSlug || destSlug === 'chennai') continue;

    const km = Math.round(Number(c.oneWayKm) || 0);
    if (km < 40) continue;

    const driveTime = estimateDriveDuration(km);
    const oneWayCars = computeOneWayCars(km);
    const roundTrip = computeRoundTripFleet(km);
    const sedanOneWayFare = oneWayCars[0]?.baseFare || 0;
    const sedanRoundFare = roundTrip.vehicles[0]?.baseFare || 0;

    const dropSlug = `chennai-to-${destSlug}-drop-taxi`;
    const reverseSlug = `${destSlug}-to-chennai-drop-taxi`;
    const airportSlug = `chennai-airport-to-${destSlug}-taxi`;

    const baseShared = {
      destSlug,
      destName,
      oneWayKm: km,
      driveTime,
      highwayLabel: c.highwayLabel || 'NH Highway Corridor',
      plazaCount: Number(c.plazaCount || 0),
      plazas: Array.isArray(c.plazas) ? c.plazas : [],
      totals: c.totals || { carOneWay: 0, carReturn24h: 0, carRoundTripMultiDay: 0, tempoOneWay: 0, tempoReturn24h: 0, tempoRoundTripMultiDay: 0 },
      permits: c.permits || { sedan: { totalPermit: 0, stateCodeLabel: '' }, suv: { totalPermit: 0 }, muv: { totalPermit: 0 }, tempo: { totalPermit: 0 } },
      crossesStates: Array.isArray(c.crossesStates) ? c.crossesStates : [],
      tollPageUrl: `/toll-charges/${c.slug}/`,
      servicePageUrl: c.serviceSlug ? `/services/${c.serviceSlug}/` : '',
      oneWayCars,
      roundTrip,
      sedanOneWayFare,
      sedanRoundFare,
      dropSlug,
      reverseSlug,
      airportSlug
    };

    // 1. Chennai -> Dest Drop Taxi
    if (!seenSlugs.has(dropSlug)) {
      seenSlugs.add(dropSlug);
      routes.push({
        ...baseShared,
        slug: dropSlug,
        intent: 'drop',
        originName: 'Chennai',
        targetName: destName,
        h1: `Chennai to ${destName} Drop Taxi & Outstation Cab`,
        metaTitle: `Chennai to ${destName} Drop Taxi ₹${sedanOneWayFare.toLocaleString('en-IN')} | One-Way & Round Trip`,
        metaDesc: `Book Chennai to ${destName} one-way drop taxi (${km} km, ~${driveTime}) from ₹${sedanOneWayFare.toLocaleString('en-IN')}. Exact ${baseShared.plazaCount} NHAI FASTag tolls, Sedan/Ertiga/Crysta/Tempo Traveller. 24/7 Dispatch.`
      });
    }

    // 2. Dest -> Chennai Reverse Drop Taxi
    if (!seenSlugs.has(reverseSlug)) {
      seenSlugs.add(reverseSlug);
      routes.push({
        ...baseShared,
        slug: reverseSlug,
        intent: 'reverse',
        originName: destName,
        targetName: 'Chennai & MAA Airport',
        h1: `${destName} to Chennai Drop Taxi & Airport Cab`,
        metaTitle: `${destName} to Chennai Drop Taxi ₹${sedanOneWayFare.toLocaleString('en-IN')} | One-Way & Airport Drop`,
        metaDesc: `Book ${destName} to Chennai or Chennai Airport (MAA) one-way drop taxi (${km} km, ~${driveTime}) from ₹${sedanOneWayFare.toLocaleString('en-IN')}. Doorstep pickup, verified FASTag tolls & 24/7 dispatch.`
      });
    }

    // 3. Chennai Airport (MAA) -> Dest Outstation Taxi
    if (!seenSlugs.has(airportSlug)) {
      seenSlugs.add(airportSlug);
      routes.push({
        ...baseShared,
        slug: airportSlug,
        intent: 'airport',
        originName: 'Chennai Airport (MAA)',
        targetName: destName,
        h1: `Chennai Airport (MAA) to ${destName} Taxi`,
        metaTitle: `Chennai Airport to ${destName} Taxi ₹${sedanOneWayFare.toLocaleString('en-IN')} | Flight-Tracked Pickup`,
        metaDesc: `Direct Chennai International Airport (MAA) to ${destName} cab (${km} km, ~${driveTime}) from ₹${sedanOneWayFare.toLocaleString('en-IN')}. Chauffeur details sent before takeoff, zero flight-delay waiting fee.`
      });
    }
  }

  cachedRoutes = routes;
  return routes;
}
