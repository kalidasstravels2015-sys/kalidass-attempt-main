import {
  matchKnownDestination,
  computeRoundTripPackageKm,
  calculateExactRouteToll,
} from './routeDistanceAndToll.js';
import { getStatePermitBreakdown } from './masterTariff.js';

const ENGINE_VEHICLE_MAP = {
  sedan: { configKey: 'Swift Dzire', category: 'sedan' },
  ertiga: { configKey: 'Maruti Ertiga', category: 'suv' },
  innova: { configKey: 'Innova', category: 'muv' },
  crysta: { configKey: 'Innova Crysta', category: 'muv' },
  tempo: { configKey: 'Tempo Traveller', category: 'tempo' },
  '12-seater': { configKey: '12-Seater Luxury Force Tempo', category: 'tempo' },
  '14-seater': { configKey: '14-Seater Executive Force Tempo', category: 'tempo' },
  '17-seater': { configKey: '17-Seater Executive Force Tempo', category: 'coach' },
  urbania: { configKey: 'Force Urbania', category: 'coach' },
  '20-seater': { configKey: '20-Seater Grand Force Tempo', category: 'coach' },
  '26-seater': { configKey: '26-Seater Mini Bus / Force Tempo', category: 'coach' },
};

/**
 * Resolves the effective minimum daily km for an outstation round-trip.
 * Standard car/SUV outstation trips use 250 km/day (unless overridden by destMinDailyKm),
 * while Tempo Travellers and Coaches always retain their 300 km minimum.
 */
export function getEffectiveOutstationMinDailyKm({
  destMinDailyKm,
  vehicleMinDailyKm,
  vehicleCategory,
}) {
  const isCoachOrTempo = vehicleCategory === 'tempo' || vehicleCategory === 'coach';
  if (isCoachOrTempo) {
    return vehicleMinDailyKm || 300;
  }
  return destMinDailyKm || vehicleMinDailyKm || 250;
}

/**
 * Computes the exact BookingEngine outstation round-trip estimate for a destination and vehicle.
 */
export function computeOutstationRoundTripEstimate({
  destinationText,
  vehicleKey = 'sedan',
  days,
  tariffConfig,
}) {
  const dest = matchKnownDestination(destinationText || '');
  if (!dest || !tariffConfig) return null;

  const normKey = String(vehicleKey).toLowerCase().trim();
  const mapped = ENGINE_VEHICLE_MAP[normKey] || { configKey: vehicleKey, category: 'sedan' };
  const vConfig =
    tariffConfig.tempo_fleet?.[mapped.configKey] ||
    tariffConfig.vehicles?.[mapped.configKey] ||
    tariffConfig.vehicles?.['Swift Dzire'] ||
    {};

  const vehicleCategory = vConfig.category || mapped.category || 'sedan';
  const effectiveDays = Math.max(1, Number(days || dest.defaultDays || 1));
  const minDailyKm = getEffectiveOutstationMinDailyKm({
    destMinDailyKm: dest.minDailyKm,
    vehicleMinDailyKm: vConfig.min_km_per_day,
    vehicleCategory,
  });

  const pkgKm = computeRoundTripPackageKm(dest.oneWayKm, minDailyKm, effectiveDays);
  const billedKm = Math.max(pkgKm.billedKm, pkgKm.suggestedRoundTripKm || 0);
  const ratePerKm = vConfig.round_trip_rate || 14;
  const kmCost = billedKm * ratePerKm;
  const driverBata = effectiveDays * (vConfig.driver_bata || 500);

  const tollResult = calculateExactRouteToll({
    plazas: dest.plazas,
    verified: true,
    destinationText: dest.name,
    originText: 'Chennai',
    vehicleNameOrId: mapped.configKey,
    tripType: 'round',
    durationHours: effectiveDays * 24,
    days: effectiveDays,
  });
  const includedToll = tollResult.verified ? tollResult.exactToll : 0;

  const isInterstate = Boolean(dest.stateCode && dest.stateCode !== 'TN');
  const permitDetails = isInterstate
    ? getStatePermitBreakdown(dest.stateCode, vehicleCategory, effectiveDays, tariffConfig)
    : null;
  const statePermit = permitDetails?.statePermit || 0;

  const totalFare = kmCost + driverBata + statePermit + includedToll;

  return {
    destName: dest.name,
    stateCode: dest.stateCode,
    isInterstate,
    days: effectiveDays,
    billedKm,
    ratePerKm,
    kmCost,
    driverBata,
    includedToll,
    statePermit,
    totalFare,
  };
}
