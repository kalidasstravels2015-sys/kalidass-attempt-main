/**
 * Automated South India Toll Rate Audit (Google Routes IN_FASTAG vs nhaiTollPlazas.json)
 * Run: npm run audit:tolls
 *
 * Checks 25 primary Chennai outstation corridors against live Google Routes API IN_FASTAG tolls.
 * Excludes known non-FASTag local municipal/forest checkposts and Chennai Bypass / NICE Road plazas
 * that Google IN_FASTAG omits, so only real NHAI/TNRDC rate drifts are flagged.
 */

import { computeGoogleRoute } from '../src/lib/googleRoutes.js';

const CORRIDORS = [
  'Tiruttani Murugan Temple',
  'Tirupati',
  'Srikalahasti',
  'Nellore',
  'Mahabalipuram',
  'Pondicherry',
  'Kanchipuram',
  'Vellore',
  'Yelagiri',
  'Tiruvannamalai',
  'Bangalore',
  'Mysore',
  'Salem',
  'Yercaud',
  'Coimbatore',
  'Ooty',
  'Trichy',
  'Thanjavur',
  'Kumbakonam',
  'Velankanni',
  'Madurai',
  'Rameswaram',
  'Kodaikanal',
  'Kanyakumari',
  'Chidambaram',
];

const isExcludedPlaza = (id = '') => {
  const low = String(id).toLowerCase();
  return (
    low === 'vanagaram' ||
    low === 'surapattu' ||
    low === 'nice-road-blr' ||
    /(munc|municipal|forest|check-post|entry)/.test(low)
  );
};

async function main() {
  if (!process.env.GOOGLE_ROUTES_API_KEY) {
    console.error('❌ Missing GOOGLE_ROUTES_API_KEY in environment (.env).');
    process.exit(1);
  }

  let driftCount = 0;
  console.log('=== KALIDASS TRAVELS — LIVE GOOGLE IN_FASTAG TOLL AUDIT ===\n');

  for (const dest of CORRIDORS) {
    try {
      const r = await computeGoogleRoute({
        origin: 'Keelkattalai, Chennai',
        stops: [dest],
        tripType: 'oneway',
      });
      const leg = r.legs[0];
      const fastagPlazas = (leg.plazas || []).filter((p) => !isExcludedPlaza(p.id));
      const jsonFastagCar = fastagPlazas.reduce((s, p) => s + (Number(p?.rates?.car?.single) || 0), 0);
      const googleCar = leg.googleFastagCarToll || 0;
      const diff = jsonFastagCar - googleCar;
      const isDrift = googleCar > 0 && Math.abs(diff) > 15;
      if (isDrift) driftCount++;

      const tag = isDrift ? (diff > 0 ? '[OVER]' : '[UNDER]') : '[OK]';
      const plazaStr = (leg.plazas || []).map((p) => `${p.id}:${p.rates?.car?.single}`).join(', ');
      console.log(
        `${tag.padEnd(7)} ${dest.padEnd(25)} Google=₹${String(googleCar).padEnd(4)} JSON(FASTag)=₹${String(jsonFastagCar).padEnd(4)} diff=${diff >= 0 ? '+' : ''}${diff} | ${plazaStr}`
      );
    } catch (err) {
      console.error(`[ERR]   ${dest}: ${err.message}`);
      driftCount++;
    }
  }

  console.log(`\nAudit complete: ${CORRIDORS.length} corridors checked, ${driftCount} drift(s) > ₹15.`);
  if (driftCount > 0) {
    process.exitCode = 1;
  }
}

main();
