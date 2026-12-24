import {
  matchKnownDestination,
  computeRoundTripPackageKm,
  calculateExactRouteToll,
} from './routeDistanceAndToll.js';
import { getStatePermitBreakdown, getHillChargeForRoute } from './masterTariff.js';

const ENGINE_VEHICLE_MAP = {
  sedan: { configKey: 'Swift Dzire', category: 'sedan' },
  ertiga: { configKey: 'Maruti Ertiga', category: 'suv' },
  carens: { configKey: 'Kia Carens', category: 'suv' },
  innova: { configKey: 'Innova', category: 'muv' },
  crysta: { configKey: 'Innova Crysta', category: 'muv' },
  hycross: { configKey: 'Innova Hycross', category: 'muv' },
  tempo: { configKey: 'Tempo Traveller', category: 'tempo' },
  '12-seater': { configKey: '12-Seater Luxury Force Tempo', category: 'tempo' },
  '14-seater': { configKey: '14-Seater Executive Force Tempo', category: 'tempo' },
  '17-seater': { configKey: '17-Seater Executive Force Tempo', category: 'coach' },
  urbania: { configKey: 'Force Urbania', category: 'coach' },
  '20-seater': { configKey: '20-Seater Grand Force Tempo', category: 'coach' },
  '26-seater': { configKey: '26-Seater Mini Bus / Force Tempo', category: 'coach' },
};

/**
 * Maps a display vehicle name (e.g. from serviceDetails.json) to its canonical engine vehicle key.
 */
export function resolveEngineVehicleKey(vehicleName = '') {
  const vLower = String(vehicleName).toLowerCase();
  if (vLower.includes('26-seater') || vLower.includes('mini bus')) return '26-seater';
  if (vLower.includes('20-seater')) return '20-seater';
  if (vLower.includes('urbania')) return 'urbania';
  if (vLower.includes('17-seater')) return '17-seater';
  if (vLower.includes('14-seater')) return '14-seater';
  if (vLower.includes('tempo') || vLower.includes('traveller') || vLower.includes('bus')) return 'tempo';
  if (vLower.includes('hycross')) return 'hycross';
  if (vLower.includes('crysta')) return 'crysta';
  if (vLower.includes('innova')) return 'innova';
  if (vLower.includes('carens')) return 'carens';
  if (vLower.includes('ertiga') || vLower.includes('xl6')) return 'ertiga';
  return 'sedan';
}

/**
 * Resolves a local hourly package rate (e.g. local_12hr_pkg) from tariff_config.json.
 */
export function getLocalPackageEstimate({
  vehicleKey = 'sedan',
  packageKey = 'local_12hr_pkg',
  tariffConfig,
}) {
  if (!tariffConfig) return null;
  const normKey = String(vehicleKey).toLowerCase().trim();
  const mapped = ENGINE_VEHICLE_MAP[normKey] || { configKey: vehicleKey, category: 'sedan' };
  const vConfig =
    tariffConfig.tempo_fleet?.[mapped.configKey] ||
    tariffConfig.vehicles?.[mapped.configKey] ||
    tariffConfig.vehicles?.['Swift Dzire'] ||
    {};
  const totalFare = Number(vConfig[packageKey] || 0);
  if (!totalFare) return null;
  return {
    totalFare,
    extraKmRate: vConfig.extra_km_rate || 15,
    extraHrRate: vConfig.extra_hr_rate || 150,
  };
}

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
    return Math.max(Number(vehicleMinDailyKm) || 300, 300);
  }
  return Math.max(Number(destMinDailyKm) || 0, Number(vehicleMinDailyKm) || 0, 250);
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
  const isMultiDay = effectiveDays > 1;
  const estimatedToll = tollResult.verified ? tollResult.exactToll : 0;
  const includedToll = estimatedToll;

  const isInterstate = Boolean(dest.stateCode && dest.stateCode !== 'TN');
  const permitDetails = isInterstate
    ? getStatePermitBreakdown(dest.stateCode, vehicleCategory, effectiveDays, tariffConfig)
    : null;
  const statePermit = permitDetails?.statePermit || 0;

  const hillInfo = getHillChargeForRoute(dest.name, mapped.configKey, tariffConfig);
  const hillCharge = hillInfo.hillCharge || 0;

  const totalFare = kmCost + driverBata + statePermit + includedToll + hillCharge;

  return {
    destName: dest.name,
    stateCode: dest.stateCode,
    isInterstate,
    isHillStation: hillInfo.isHillStation,
    hillCharge,
    days: effectiveDays,
    billedKm,
    ratePerKm,
    kmCost,
    driverBata,
    includedToll,
    estimatedToll,
    statePermit,
    totalFare,
  };
}
