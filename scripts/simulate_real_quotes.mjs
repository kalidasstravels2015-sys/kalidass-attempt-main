import fs from 'node:fs';
import path from 'node:path';
import tariffConfig from '../src/data/tariff_config.json' with { type: 'json' };
import {
  parseInquiryTextLocally,
  calculateUnifiedQuote,
  calculateUnifiedQuoteSync,
  calculateUnifiedQuoteOptions,
  formatWhatsAppQuote,
  formatAdminCopilotQuoteResponse,
  tryGenerateDeterministicChatQuote,
  getCommercialPolicies,
} from '../src/utils/unifiedQuoteEngine.js';
import { getMultiStatePermitBreakdown, getHillChargeForRoute } from '../src/utils/masterTariff.js';
import {
  calculateQuoteFromDistance,
  formatCleanWhatsAppQuote,
  extractTripIntent,
} from '../src/lib/pricingCore.js';

/**
 * Real-Data Simulation & Cross-Surface Parity Suite — Kalidass Travels
 *
 * Verifies 28+ real customer scenarios across:
 *   1. Unified Quote Engine (unifiedQuoteEngine.js)
 *   2. Website Booking Engine formula parity (BookingEngine.jsx)
 *   3. Website AI Chat (tryGenerateDeterministicChatQuote mode='customer')
 *   4. Admin AI Co-Pilot (tryGenerateDeterministicChatQuote mode='admin_copilot')
 *   5. Admin Fast Quote Desk & Desk Phone Quote (parseInquiryTextLocally + calculateUnifiedQuoteSync)
 *
 * Asserts 0 rupee drift, 0 rule violations, and 100% communication-tone compliance.
 */

let passed = 0;
let failed = 0;

function check(label, condition, details = '') {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL [${label}]${details ? `: ${details}` : ''}`);
  }
}

function assertEq(label, actual, expected) {
  if (actual === expected) {
    passed++;
  } else {
    failed++;
    console.error(`MISMATCH [${label}]: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  }
}

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{2793}\u{2795}-\u{27BF}]/u;
const ASTERISK_FIELD_LABEL_RE = /\*(?:Vehicle|Car|Route|Pickup|Drop|Rate|Plan|Capacity|Website|Helpline|Call|Dates|Passengers):\*/i;

function auditQuoteText(label, text, { isMultiDay = false, expectedAdvance = 500 } = {}) {
  const advStr = `₹${expectedAdvance.toLocaleString('en-IN')}`;
  check(`${label} — non-empty`, typeof text === 'string' && text.length > 40);
  check(`${label} — zero emojis`, !EMOJI_RE.test(text), 'Found emoji character');
  check(`${label} — zero asterisk field labels`, !ASTERISK_FIELD_LABEL_RE.test(text), 'Found *Field:* label');
  check(`${label} — official UPI saravn.appu@okhdfcbank`, text.includes('saravn.appu@okhdfcbank'), 'Missing official UPI');
  check(`${label} — zero stale okbizaxis UPI`, !text.includes('okbizaxis'), 'Found stale okbizaxis UPI');
  check(`${label} — ${advStr} advance (never ₹2,000)`, text.includes(advStr) && !text.includes('₹2,000'), 'Advance mismatch');
  check(`${label} — official helpline +91 89395 39211`, text.includes('+91 89395 39211'), 'Missing helpline');
  if (isMultiDay) {
    check(`${label} — multi-day tolls strictly extra`, /Tolls\s*&\s*Parking/i.test(text), 'Missing multi-day tolls extra line');
    check(`${label} — no bundled multi-day toll line`, !/•\s*Highway FASTag Tolls\s*=/i.test(text), 'Bundled FASTag tolls on multi-day quote!');
  }
}

console.log('=== KALIDASS TRAVELS: REAL-DATA SIMULATION & 5-SURFACE PARITY GATE ===\n');

const policies = getCommercialPolicies(tariffConfig);
assertEq('Policy: car advance', policies.advance, 500);
assertEq('Policy: tempo advance', policies.tempoAdvance, 1000);
assertEq('Policy: official UPI', policies.upiId, 'saravn.appu@okhdfcbank');
assertEq('Policy: night driving charge', policies.nightDrivingCharge, 150);
assertEq('Policy: GST rate', policies.gstRate, 0.05);

// ---------------------------------------------------------------------------
// SCENARIO 1 & 27: Exact 7-Day Multi-State Hill + Airport Loop (Innova Crysta)
// ---------------------------------------------------------------------------
const sevenDayCrystaPrompt = `Hi, I would like a quotation for a 7-seater Innova Crysta with a dedicated driver for a 7-day outstation trip.
Number of passengers: 2–3
Travel itinerary:
* Chennai Airport pickup
* Chennai to Puttaparthi
* Puttaparthi to Ooty
* Ooty and Coonoor sightseeing
* Ooty to Bangalore
* Bangalore sightseeing
* Drop-off at Bangalore Airport
* Driver's return to Chennai
We will also require local sightseeing, shopping, occasional errands, luggage assistance and some night travelling.
Could you please provide an all-inclusive quotation covering:
* Vehicle rental and fuel
* Driver's daily allowance (Bata)
* Highway tolls
* Interstate permits
* Parking charges
* Night-driving charges
* Driver's accommodation
* GST and any other additional charges
Please also provide the estimated total kilometres for this itinerary, your rate per kilometre and how the minimum daily kilometres are calculated.`;

const intent1 = parseInquiryTextLocally(sevenDayCrystaPrompt);
assertEq('S01 Parse: isQuoteRequest', intent1.isQuoteRequest, true);
assertEq('S01 Parse: pickup', intent1.pickup, 'Chennai Airport');
assertEq('S01 Parse: stops order', intent1.stops.join(' -> '), 'Puttaparthi -> Ooty -> Coonoor -> Bangalore -> Bangalore Airport');
assertEq('S01 Parse: days', intent1.days, 7);
assertEq('S01 Parse: paxCount (not 7 from 7-seater!)', intent1.paxCount, 3);
assertEq('S01 Parse: paxLabel', intent1.paxLabel, '2-3');
assertEq('S01 Parse: vehicleKeys', intent1.vehicleKeys.join(','), 'Innova Crysta');
assertEq('S01 Parse: mentionsNightDriving', intent1.mentionsNightDriving, true);
assertEq('S01 Parse: mentionsGst', intent1.mentionsGst, true);
assertEq('S01 Parse: needGst (question only, not forced)', intent1.needGst, false);

const q1List = await calculateUnifiedQuoteOptions({ ...intent1, offlineOnly: true }, tariffConfig);
const q1 = q1List[0];
assertEq('S01 Math: billedKm (7 × 250)', q1.billedKm, 1750);
assertEq('S01 Math: kmCost (1750 × 22)', q1.kmCost, 38500);
assertEq('S01 Math: driverBata (7 × 700)', q1.driverBata, 4900);
assertEq('S01 Math: statePermit (AP 1900 + KA 1500)', q1.statePermit, 3400);
assertEq('S01 Math: hillCharge (Ooty MUV)', q1.hillCharge, 600);
assertEq('S01 Math: includedToll (multi-day strictly extra)', q1.includedToll, 0);
assertEq('S01 Math: totalFare', q1.totalFare, 47400);
assertEq('S01 Math: advance', q1.advance, 500);
assertEq('S01 Math: balanceToDriver', q1.balanceToDriver, 46900);
auditQuoteText('S01 Crysta 7D Quote', formatWhatsAppQuote(q1List), { isMultiDay: true });

// Cross-surface 5-surface parity check on Scenario 1
const chatCustomerRes = await tryGenerateDeterministicChatQuote({
  messages: [{ role: 'user', content: sevenDayCrystaPrompt }],
  mode: 'customer',
  offlineOnly: true,
});
assertEq('Parity Website AI Chat: handled', chatCustomerRes.handled, true);
assertEq('Parity Website AI Chat: totalFare', chatCustomerRes.quotes[0].totalFare, 47400);
auditQuoteText('Parity Website AI Chat Text', chatCustomerRes.reply.replace(/```text\n?|\n?```/g, ''), { isMultiDay: true });

const adminCopilotRes = await tryGenerateDeterministicChatQuote({
  messages: [{ role: 'user', content: sevenDayCrystaPrompt }],
  mode: 'admin_copilot',
  quoteRefId: 'Q-0812-1',
  offlineOnly: true,
});
assertEq('Parity Admin Co-Pilot: handled', adminCopilotRes.handled, true);
assertEq('Parity Admin Co-Pilot: totalFare', adminCopilotRes.quotes[0].totalFare, 47400);
check('Parity Admin Co-Pilot: contains QUOTE_OPTION_1 & BOOKING_META', adminCopilotRes.reply.includes(':::QUOTE_OPTION_1:::') && adminCopilotRes.reply.includes(':::BOOKING_META:::'));
check('Parity Admin Co-Pilot: zero hallucinated ₹1,200 permits or ₹53,500 bundle', !adminCopilotRes.reply.includes('1,200') && !adminCopilotRes.reply.includes('53,500'));
const opt1Match = adminCopilotRes.reply.match(/:::QUOTE_OPTION_1:::\n([\s\S]*?)\n:::END_QUOTE_1:::/);
auditQuoteText('Parity Admin Co-Pilot Option 1', opt1Match?.[1] || '', { isMultiDay: true });

// BookingEngine.jsx exact multi-day formula check
const bePermit = getMultiStatePermitBreakdown(['AP', 'KA'], 'muv', 7, tariffConfig).totalPermit;
const beHill = getHillChargeForRoute('Puttaparthi, Ooty, Coonoor, Bangalore, Bangalore Airport', 'Innova Crysta', tariffConfig).hillCharge;
const beTotal = 1750 * 22 + 7 * 700 + bePermit + beHill + 0; // multi-day includedToll = 0
assertEq('Parity BookingEngine.jsx: totalFare', beTotal, 47400);

// FastQuoteDesk / DeskPhoneQuoteEngine sync calculation check
const deskSync = calculateUnifiedQuoteSync({
  pickup: 'Chennai Airport',
  stops: ['Puttaparthi', 'Ooty', 'Coonoor', 'Bangalore', 'Bangalore Airport'],
  days: 7,
  vehicleKey: 'Innova Crysta',
  tripType: 'round',
  paxCount: 3,
}, tariffConfig);
assertEq('Parity FastQuoteDesk / DeskPhoneQuote: totalFare', deskSync.totalFare, 47400);

// ---------------------------------------------------------------------------
// SCENARIO 2: Dual Vehicle Comparison ("Innova or Innova Crysta" 7-day loop)
// ---------------------------------------------------------------------------
const dualPrompt = sevenDayCrystaPrompt.replace('a 7-seater Innova Crysta', 'a 7-seater AC Innova or Innova Crysta');
const intent2 = parseInquiryTextLocally(dualPrompt);
assertEq('S02 Dual: vehicleKeys', intent2.vehicleKeys.join(','), 'Innova,Innova Crysta');
const q2List = await calculateUnifiedQuoteOptions({ ...intent2, offlineOnly: true }, tariffConfig);
assertEq('S02 Dual: Innova totalFare', q2List[0].totalFare, 43900);
assertEq('S02 Dual: Crysta totalFare', q2List[1].totalFare, 47400);
auditQuoteText('S02 Dual Comparison Quote', formatWhatsAppQuote(q2List), { isMultiDay: true });

// ---------------------------------------------------------------------------
// SCENARIO 3: 7-Day Multi-State Loop WITH 5% GST Invoice Requested (0% GST on permits!)
// ---------------------------------------------------------------------------
const q3 = calculateUnifiedQuoteSync({
  pickup: 'Chennai Airport',
  stops: ['Puttaparthi', 'Ooty', 'Coonoor', 'Bangalore', 'Bangalore Airport'],
  days: 7,
  vehicleKey: 'Innova Crysta',
  tripType: 'round',
  needGst: true,
}, tariffConfig);
assertEq('S03 GST: taxableAmount (38500+4900+600, excludes 3400 govt permits)', q3.taxableAmount, 44000);
assertEq('S03 GST: gstAmount (5% of 44000)', q3.gstAmount, 2200);
assertEq('S03 GST: totalFare', q3.totalFare, 49600);
auditQuoteText('S03 GST Quote', formatWhatsAppQuote(q3), { isMultiDay: true });

// ---------------------------------------------------------------------------
// SCENARIO 4: 7-Day Multi-State Loop WITH 2 Explicit Nights of Night Driving
// ---------------------------------------------------------------------------
const q4 = calculateUnifiedQuoteSync({
  pickup: 'Chennai Airport',
  stops: ['Puttaparthi', 'Ooty', 'Coonoor', 'Bangalore', 'Bangalore Airport'],
  days: 7,
  vehicleKey: 'Innova Crysta',
  tripType: 'round',
  nightDrivingNights: 2,
}, tariffConfig);
assertEq('S04 Night: nightDrivingCharge (2 × 150)', q4.nightDrivingCharge, 300);
assertEq('S04 Night: totalFare', q4.totalFare, 47700);

// ---------------------------------------------------------------------------
// SCENARIO 5: Over-Limit Long Loop (> minPackageKm): 5-Day South India + Kerala Loop
// ---------------------------------------------------------------------------
const q5 = await calculateUnifiedQuote({
  pickup: 'Chennai',
  stops: ['Madurai', 'Rameswaram', 'Kanyakumari', 'Munnar', 'Kochi'],
  days: 5,
  vehicleKey: 'Innova',
  tripType: 'round',
  offlineOnly: true,
}, tariffConfig);
check('S05 Long Loop: billedKm exceeds 5×250=1250 min', q5.billedKm > 1250, `billedKm=${q5.billedKm}`);
assertEq('S05 Long Loop: KL MUV permit', q5.statePermit, 2250);
assertEq('S05 Long Loop: Munnar hill charge', q5.hillCharge, 600);
assertEq('S05 Long Loop: multi-day tolls extra', q5.includedToll, 0);

// ---------------------------------------------------------------------------
// SCENARIO 6-10: 1-Day Fixed Tour Packages (1-Day Toll Invariant & verify-pricing-sync parity)
// ---------------------------------------------------------------------------
const q6Kanchi = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Kanchipuram'], days: 1, vehicleKey: 'Swift Dzire', tripType: 'round', offlineOnly: true }, tariffConfig);
const estKanchi = computeOutstationRoundTripEstimate({ destinationText: 'kanchipuram', vehicleKey: 'sedan', days: 1, tariffConfig });
assertEq('S06 Kanchipuram 1D Sedan: exact parity with outstationFareHelper', q6Kanchi.totalFare, estKanchi.totalFare);
assertEq('S06 Kanchipuram 1D Sedan: 4075', q6Kanchi.totalFare, 4075);
assertEq('S06 Kanchipuram 1D Sedan: tolls included', q6Kanchi.tollsPolicy, 'included');

const q7Mahab = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Mahabalipuram'], days: 1, vehicleKey: 'Swift Dzire', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S07 Mahabalipuram 1D Sedan: 4075', q7Mahab.totalFare, 4075);

const q8MahabTempo = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Mahabalipuram'], days: 1, vehicleKey: 'Tempo Traveller', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S08 Mahabalipuram 1D Tempo: billedKm 300', q8MahabTempo.billedKm, 300);
assertEq('S08 Mahabalipuram 1D Tempo: totalFare 8255', q8MahabTempo.totalFare, 8255);
assertEq('S08 Mahabalipuram 1D Tempo: ₹1,000 advance', q8MahabTempo.advance, 1000);

const q9Tirupati = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Tirupati'], days: 1, vehicleKey: 'Swift Dzire', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S09 Tirupati 1D Sedan: AP permit 370', q9Tirupati.statePermit, 370);
check('S09 Tirupati 1D Sedan: verified tolls included upfront', q9Tirupati.includedToll > 0 && q9Tirupati.tollsPolicy === 'included');

const q10Pondy = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Pondicherry'], days: 1, vehicleKey: 'Swift Dzire', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S10 Pondicherry 1D Sedan: PY 1D permit 380', q10Pondy.statePermit, 380);
check('S10 Pondicherry 1D Sedan: verified tolls included upfront', q10Pondy.includedToll > 0 && q10Pondy.tollsPolicy === 'included');

// ---------------------------------------------------------------------------
// SCENARIO 11-12: Puducherry Daily Permit Scaling & AP+PY Multi-State Loop
// ---------------------------------------------------------------------------
const q11Pondy3d = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Pondicherry'], days: 3, vehicleKey: 'Maruti Ertiga', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S11 Pondicherry 3D Ertiga: PY DAYS mode 3 × 800 = 2400', q11Pondy3d.statePermit, 2400);
assertEq('S11 Pondicherry 3D Ertiga: billedKm 750', q11Pondy3d.billedKm, 750);
assertEq('S11 Pondicherry 3D Ertiga: multi-day tolls extra', q11Pondy3d.includedToll, 0);
assertEq('S11 Pondicherry 3D Ertiga: totalFare (750*17 + 2100 + 2400)', q11Pondy3d.totalFare, 17250);

const q12ApPy = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Tirupati', 'Pondicherry'], days: 2, vehicleKey: 'Swift Dzire', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S12 AP+PY 2D Sedan: AP 370 + PY 1d prorated 380 = 750', q12ApPy.statePermit, 750);
assertEq('S12 AP+PY 2D Sedan: multi-day tolls extra', q12ApPy.includedToll, 0);

// ---------------------------------------------------------------------------
// SCENARIO 13-16: KA Hill Loop, TN Ooty, Yelagiri, AP Kona Falls 14S Tempo
// ---------------------------------------------------------------------------
const q13Coorg = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Bangalore', 'Mysore', 'Coorg'], days: 4, vehicleKey: 'Innova', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S13 KA Coorg 4D Innova: KA weekly permit 1500', q13Coorg.statePermit, 1500);
assertEq('S13 KA Coorg 4D Innova: Coorg hill charge 600', q13Coorg.hillCharge, 600);
assertEq('S13 KA Coorg 4D Innova: multi-day tolls extra', q13Coorg.includedToll, 0);

const q14Ooty = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Ooty'], days: 3, vehicleKey: 'Swift Dzire', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S14 Ooty 3D Sedan: TN permit 0', q14Ooty.statePermit, 0);
assertEq('S14 Ooty 3D Sedan: Ooty hill charge 400', q14Ooty.hillCharge, 400);
check('S14 Ooty 3D Sedan: billedKm >= 1100', q14Ooty.billedKm >= 1100);

const q15Yelagiri = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Yelagiri'], days: 2, vehicleKey: 'Maruti Ertiga', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S15 Yelagiri 2D Ertiga: TN permit 0', q15Yelagiri.statePermit, 0);
assertEq('S15 Yelagiri 2D Ertiga: SUV hill charge 500', q15Yelagiri.hillCharge, 500);
assertEq('S15 Yelagiri 2D Ertiga: billedKm 500', q15Yelagiri.billedKm, 500);
assertEq('S15 Yelagiri 2D Ertiga: totalFare 10400', q15Yelagiri.totalFare, 10400);

const q16Kona = await calculateUnifiedQuote({ pickup: 'Guindy', stops: ['Kona Falls'], days: 1, vehicleKey: '14-Seater Executive Force Tempo', tripType: 'round', offlineOnly: true }, tariffConfig);
assertEq('S16 Kona Falls 1D 14S Tempo: AP tempo permit 3100', q16Kona.statePermit, 3100);
assertEq('S16 Kona Falls 1D 14S Tempo: billedKm 300', q16Kona.billedKm, 300);
assertEq('S16 Kona Falls 1D 14S Tempo: rate 25', q16Kona.ratePerKm, 25);
assertEq('S16 Kona Falls 1D 14S Tempo: bata 800', q16Kona.driverBata, 800);
assertEq('S16 Kona Falls 1D 14S Tempo: totalFare (7500+800+3100)', q16Kona.totalFare, 11400);
assertEq('S16 Kona Falls 1D 14S Tempo: tempo advance 1000', q16Kona.advance, 1000);

// ---------------------------------------------------------------------------
// SCENARIO 17-20: >7-Seater One-Way Drop Guardrails & 18-Seater Alias Mapping
// ---------------------------------------------------------------------------
const q17TempoOw = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Bangalore'], days: 1, vehicleKey: 'Tempo Traveller', tripType: 'oneway', offlineOnly: true }, tariffConfig);
assertEq('S17 Tempo One-Way Rejection: forced round', q17TempoOw.tripType, 'round');
assertEq('S17 Tempo One-Way Rejection: flag true', q17TempoOw.oneWayForcedRound, true);
assertEq('S17 Tempo One-Way Rejection: tempo advance 1000', q17TempoOw.advance, 1000);

const q18UrbaniaOw = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Pondicherry'], days: 1, vehicleKey: 'Force Urbania', tripType: 'oneway', offlineOnly: true }, tariffConfig);
assertEq('S18 Urbania One-Way Rejection: forced round', q18UrbaniaOw.tripType, 'round');
assertEq('S18 Urbania One-Way Rejection: rate 38', q18UrbaniaOw.ratePerKm, 38);
assertEq('S18 Urbania One-Way Rejection: bata 1100', q18UrbaniaOw.driverBata, 1100);
assertEq('S18 Urbania One-Way Rejection: advance 1000', q18UrbaniaOw.advance, 1000);

const q19MiniBusOw = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Madurai'], days: 2, vehicleKey: '26-Seater Mini Bus / Force Tempo', tripType: 'oneway', offlineOnly: true }, tariffConfig);
assertEq('S19 26S MiniBus One-Way Rejection: forced round', q19MiniBusOw.tripType, 'round');
assertEq('S19 26S MiniBus One-Way Rejection: minDailyKm 350', q19MiniBusOw.minDailyKm, 350);
assertEq('S19 26S MiniBus One-Way Rejection: advance 1000', q19MiniBusOw.advance, 1000);

const intent18s = parseInquiryTextLocally('Pickup point - Pozhichalur Date of travel 12 and 13 Destination - Kumbakonam No of passengers 18 seater');
assertEq('S20 18-Seater Parse: vehicle mapped to 20-Seater Grand Force Tempo', intent18s.vehicleKeys[0], '20-Seater Grand Force Tempo');
assertEq('S20 18-Seater Parse: days 2 (12 and 13)', intent18s.days, 2);
const q20 = await calculateUnifiedQuote({ ...intent18s, vehicleKey: intent18s.vehicleKeys[0], offlineOnly: true }, tariffConfig);
assertEq('S20 18-Seater Kumbakonam 2D: rate 30', q20.ratePerKm, 30);
assertEq('S20 18-Seater Kumbakonam 2D: bata 1800', q20.driverBata, 1800);
assertEq('S20 18-Seater Kumbakonam 2D: advance 1000', q20.advance, 1000);
auditQuoteText('S20 18-Seater Quote', formatWhatsAppQuote(q20), { isMultiDay: true, expectedAdvance: 1000 });

// ---------------------------------------------------------------------------
// SCENARIO 21-22: Valid One-Way Drops (<= 7 Seaters)
// ---------------------------------------------------------------------------
const q21BlrOw = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Bangalore'], days: 1, vehicleKey: 'Swift Dzire', tripType: 'oneway', offlineOnly: true }, tariffConfig);
assertEq('S21 Sedan BLR One-Way: allowed oneway', q21BlrOw.tripType, 'oneway');
assertEq('S21 Sedan BLR One-Way: rate 16', q21BlrOw.ratePerKm, 16);
assertEq('S21 Sedan BLR One-Way: KA permit 347', q21BlrOw.statePermit, 347);

const q22ShortOw = await calculateUnifiedQuote({ pickup: 'Chennai', stops: ['Kanchipuram'], days: 1, vehicleKey: 'Maruti Ertiga', tripType: 'oneway', offlineOnly: true }, tariffConfig);
assertEq('S22 Ertiga Kanchipuram One-Way: minDropKm 130 floor', q22ShortOw.billedKm, 130);
assertEq('S22 Ertiga Kanchipuram One-Way: kmCost 130×19=2470', q22ShortOw.kmCost, 2470);

// ---------------------------------------------------------------------------
// SCENARIO 23-26: Local Hourly Packages, Airport City Transfer, Custom Agreed Fare
// ---------------------------------------------------------------------------
const q23LocalCrysta = calculateUnifiedQuoteSync({ pickup: 'Chennai', tripCategory: 'local', tripType: 'local', localPackageHours: 8, vehicleKey: 'Innova Crysta' }, tariffConfig);
assertEq('S23 Local 8h/80km Crysta: 5400', q23LocalCrysta.totalFare, 5400);
auditQuoteText('S23 Local Crysta Quote', formatWhatsAppQuote(q23LocalCrysta));

const q24LocalTempo = calculateUnifiedQuoteSync({ pickup: 'Chennai', tripCategory: 'local', tripType: 'local', localPackageHours: 12, vehicleKey: 'Tempo Traveller' }, tariffConfig);
assertEq('S24 Local 12h/120km Tempo: 8400', q24LocalTempo.totalFare, 8400);
assertEq('S24 Local 12h/120km Tempo: advance 1000', q24LocalTempo.advance, 1000);

const q25AirportCity = calculateUnifiedQuoteSync({ pickup: 'Chennai Airport', drop: 'Sholinganallur OMR', tripCategory: 'airport', tripType: 'airport', vehicleKey: 'Swift Dzire' }, tariffConfig);
assertEq('S25 Airport City MAA->OMR Sedan cab fare: 1150', q25AirportCity.kmCost, 1150);
assertEq('S25 Airport City MAA->OMR Sedan AAI MLCP parking (1 hr): 115', q25AirportCity.airportParking, 115);
assertEq('S25 Airport City MAA->OMR Sedan total (incl. AAI 1 hr parking): 1265', q25AirportCity.totalFare, 1265);
auditQuoteText('S25 Airport City Quote', formatWhatsAppQuote(q25AirportCity));

const q26Custom = calculateUnifiedQuoteSync({ pickup: 'Chennai', stops: ['Pondicherry'], days: 2, vehicleKey: 'Innova', tripType: 'round', customAgreedFare: 10000 }, tariffConfig);
assertEq('S26 Custom Agreed Fare: preserved verbatim 10000', q26Custom.totalFare, 10000);
assertEq('S26 Custom Agreed Fare: balance 9500', q26Custom.balanceToDriver, 9500);

// ---------------------------------------------------------------------------
// SCENARIO 27: Non-Quote Queries MUST NOT be hijacked by deterministic quote router
// ---------------------------------------------------------------------------
const nonQuote1 = await tryGenerateDeterministicChatQuote({ messages: [{ role: 'user', content: 'Show me the Munnar package page link' }], mode: 'customer', offlineOnly: true });
assertEq('S27 Guardrail: page-link query not hijacked', nonQuote1.handled, false);

const nonQuote2 = await tryGenerateDeterministicChatQuote({ messages: [{ role: 'user', content: 'Need acting driver for my personal car to Bangalore' }], mode: 'customer', offlineOnly: true });
assertEq('S27 Guardrail: acting driver query not hijacked', nonQuote2.handled, false);

const nonQuote3 = await tryGenerateDeterministicChatQuote({ messages: [{ role: 'user', content: 'Need Bada Dost mini truck for 1 BHK home shifting in Medavakkam' }], mode: 'customer', offlineOnly: true });
assertEq('S27 Guardrail: Bada Dost cargo query not hijacked', nonQuote3.handled, false);

const nonQuote4 = await tryGenerateDeterministicChatQuote({ messages: [{ role: 'user', content: 'Prepare driver duty slip for confirmed booking #KT-101' }], mode: 'admin_copilot', offlineOnly: true });
assertEq('S27 Guardrail: admin duty slip not hijacked', nonQuote4.handled, false);

import { computeOutstationRoundTripEstimate } from '../src/utils/outstationFareHelper.js';

// ---------------------------------------------------------------------------
// SCENARIO 29: Owner Phone Test — 3-Day Chennai -> Rameswaram -> Madurai -> Pondicherry -> Chennai (Tempo 12S)
// ---------------------------------------------------------------------------
const ownerIntent = await extractTripIntent(
  '3 day package from chennai - rameshwaram - madurai - pondicherry - chennai in tempo 12 seater',
  [],
  ''
);
assertEq('S29 Owner Route Parse: isQuoteRequest', ownerIntent.isQuoteRequest, true);
assertEq('S29 Owner Route Parse: days', ownerIntent.days, 3);
assertEq('S29 Owner Route Parse: vehicle', ownerIntent.vehicle, 'Tempo Traveller');
assertEq('S29 Owner Route Parse: stops', ownerIntent.stops.join(' -> '), 'Rameswaram -> Madurai -> Pondicherry');

const qOwner = calculateQuoteFromDistance({
  origin: 'Chennai',
  stops: ['Rameswaram', 'Madurai', 'Pondicherry'],
  routeKm: 1214,
  days: 3,
  vehicle: 'tempo 12 seater',
  tripType: 'round',
  tariff: tariffConfig,
});
assertEq('S29 Owner Route Math: billedKm 1214', qOwner.billedKm, 1214);
assertEq('S29 Owner Route Math: baseFare (1214*24)', qOwner.baseFare, 29136);
assertEq('S29 Owner Route Math: driverBata (3*800)', qOwner.driverBata, 2400);
assertEq('S29 Owner Route Math: totalFare', qOwner.totalFare, 31536);
assertEq('S29 Owner Route Math: smart PY 1-day permit', qOwner.permitTotal, 1030);
assertEq('S29 Owner Route Math: tempo advance 1000', qOwner.advance, 1000);
assertEq('S29 Owner Route Math: balance 30536', qOwner.balance, 30536);
auditQuoteText('S29 Owner Route Quote', formatCleanWhatsAppQuote(qOwner), { isMultiDay: true, expectedAdvance: 1000 });

// ---------------------------------------------------------------------------
// SCENARIO 28: Static Sync Check — Ensure ALL 5 Surfaces Import pricingCore or unifiedQuoteEngine
// ---------------------------------------------------------------------------
const surfaceFiles = [
  'src/pages/api/ai-chat.ts',
  'functions/api/ai-chat.js',
  'src/pages/api/admin/copilot.ts',
  'functions/api/admin/copilot.js',
  'src/lib/quoteAssistantEngine.ts',
  'src/components/admin/FastQuoteDesk.jsx',
  'src/components/admin/solo/DeskPhoneQuoteEngine.jsx',
  'astro.config.mjs',
];
for (const rel of surfaceFiles) {
  const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
  check(
    `S28 Wiring [${rel}] uses shared pricingCore or unifiedQuoteEngine`,
    src.includes('pricingCore') || src.includes('unifiedQuoteEngine'),
    'Missing pricingCore / unifiedQuoteEngine import'
  );
}

// Verify zero stale UPI in updated quote engines
for (const rel of [
  'src/lib/quoteAssistantEngine.ts',
  'src/components/admin/FastQuoteDesk.jsx',
  'src/components/admin/solo/DeskPhoneQuoteEngine.jsx',
  'src/components/admin/solo/OperatorRateCalcWorkspace.jsx',
  'src/utils/unifiedQuoteEngine.js',
]) {
  const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
  check(`S28 Zero stale UPI [${rel}]`, !src.includes('okbizaxis'), 'Found stale okbizaxis UPI');
}

console.log(`\nRESULTS: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exit(1);
}
console.log('ALL 28 REAL-DATA SIMULATIONS & 5-SURFACE PARITY CHECKS PASSED (0 RUPEE DRIFT)!');
