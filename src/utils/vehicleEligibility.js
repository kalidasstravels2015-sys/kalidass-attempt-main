/**
 * vehicleEligibility.js
 * Pure helper for checking whether a vehicle is eligible for One-Way Drop trips (<= 7 seats).
 */

/**
 * @param {string | Record<string, any>} vehicleNameOrConfig
 * @param {Record<string, any> | null} [vehicleConfig]
 * @returns {boolean}
 */
export function isVehicleEligibleForOneWay(vehicleNameOrConfig, vehicleConfig = null) {
  const cfg = vehicleConfig || (typeof vehicleNameOrConfig === 'object' ? vehicleNameOrConfig : null);
  const category = String(cfg?.category || '').toLowerCase();
  if (category === 'tempo' || category === 'coach' || category === 'minibus' || category === 'bus') {
    return false;
  }
  if (cfg?.seats !== undefined && cfg?.seats !== null) {
    const baseSeats = parseInt(String(cfg.seats).split('+')[0], 10);
    if (Number.isFinite(baseSeats) && baseSeats > 7) {
      return false;
    }
  }
  const name = (typeof vehicleNameOrConfig === 'string'
    ? vehicleNameOrConfig
    : (cfg?.name || cfg?.fullName || cfg?.key || '')).toLowerCase();
  if (!name) return true;
  if (
    name.includes('tempo') ||
    name.includes('traveller') ||
    name.includes('urbania') ||
    name.includes('mini bus') ||
    name.includes('minibus') ||
    name.includes('coach') ||
    /\bbus\b/.test(name)
  ) {
    return false;
  }
  const seaterMatch = name.match(/\b(\d{1,2})\s*[-–]?\s*seater\b/);
  if (seaterMatch && Number(seaterMatch[1]) > 7) {
    return false;
  }
  return true;
}
