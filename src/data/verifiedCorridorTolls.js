/**
 * Verified FASTag Corridor Ledger — Kalidass Travels (Single Source of Truth)
 *
 * Ground-truth plaza lists verified against real driver FASTag receipts and
 * Google Routes API (HIGH_QUALITY + IN_FASTAG). Used by:
 *   1. scripts/verify-corridor-tolls.mjs (automated live regression gate)
 *   2. src/utils/routeDistanceAndToll.js (non-FASTag local gate notes & corridor lookup)
 *
 * How to update from driver FASTag statements:
 *   - Add or update a corridor's `expectedPlazaIds` (matching IDs in nhaiTollPlazas.json)
 *   - Update `verifiedDate` and `source` (e.g. 'Driver FASTag Statement')
 *   - Run `npm run verify:corridor-tolls` to confirm 0 drift against Google Routes API.
 */

export const VERIFIED_CORRIDOR_TOLLS = [
  {
    id: 'airport-srikalahasti-tirupati-tiruttani-kanchipuram',
    label: 'Chennai Airport → Srikalahasti → Tirupati → Tiruttani → Kanchipuram → Airport (3D)',
    origin: 'Chennai International Airport, Chennai, Tamil Nadu, India',
    stops: [
      'Srikalahasti, Andhra Pradesh, India',
      'Tirupati, Andhra Pradesh, India',
      'Tiruttani, Tamil Nadu, India',
      'Kanchipuram, Tamil Nadu, India',
    ],
    tripType: 'round',
    days: 3,
    expectedPlazaIds: ['surapattu', 'nallur', 'merlapaka-fee-plaza', 'sv-puram-tirupati'],
    forbiddenPlazaIds: ['vanagaram', 'sullurpeta'],
    localGates: [{ name: 'Alipiri Ghat Toll (if visiting Tirumala)', car: 50 }],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG + NHAI TIS Verified',
  },
  {
    id: 'tambaram-madhavaram-bypass',
    label: 'Tambaram → Madhavaram (Chennai Bypass)',
    origin: 'Tambaram, Chennai, India',
    stops: ['Madhavaram, Chennai, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: ['vanagaram', 'surapattu'],
    forbiddenPlazaIds: [],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG Verified (₹55 + ₹75 = ₹130)',
  },
  {
    id: 'chennai-central-tirupati',
    label: 'Chennai Central → Tirupati (1-Way via NH-16 / NH-716)',
    origin: 'Chennai Central, Chennai, India',
    stops: ['Tirupati, Andhra Pradesh, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: ['nallur', 'sv-puram-tirupati'],
    forbiddenPlazaIds: ['vanagaram', 'surapattu'],
    localGates: [{ name: 'Alipiri Ghat Toll (if visiting Tirumala)', car: 50 }],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG Verified (₹85 + ₹75 = ₹160)',
  },
  {
    id: 'chennai-airport-pondicherry',
    label: 'Chennai Airport → Pondicherry (1-Way via NH-32 / GST)',
    origin: 'Chennai International Airport, Chennai, India',
    stops: ['Pondicherry, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: ['paranur', 'athur', 'morattandi'],
    forbiddenPlazaIds: [],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG Verified (₹75 + ₹75 + ₹70 = ₹220)',
  },
  {
    id: 'chennai-central-vellore',
    label: 'Chennai Central → Vellore (1-Way via NH-48)',
    origin: 'Chennai Central, Chennai, India',
    stops: ['Vellore, Tamil Nadu, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: ['nemili-sriperumbudur', 'chennasamudram'],
    forbiddenPlazaIds: ['vanagaram'],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG Verified',
  },
  {
    id: 'chennai-central-bengaluru',
    label: 'Chennai Central → Bengaluru (1-Way via NH-48 / NH-44)',
    origin: 'Chennai Central, Chennai, India',
    stops: ['Bengaluru, Karnataka, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: [
      'nemili-sriperumbudur',
      'chennasamudram',
      'pallikonda',
      'vaniyambadi',
      'krishnagiri',
      'attibele',
      'elevated-section-electronic-city',
    ],
    forbiddenPlazaIds: ['vanagaram'],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG + BETL Verified',
  },
  {
    id: 'chennai-airport-madurai',
    label: 'Chennai Airport → Madurai (1-Way via NH-32 / NH-38)',
    origin: 'Chennai International Airport, Chennai, India',
    stops: ['Madurai, Tamil Nadu, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: [
      'paranur',
      'athur',
      'vikravandi',
      'sengurichi',
      'thirumandurai',
      'samayapuram',
      'boothakudi',
      'pudur-nh785',
    ],
    forbiddenPlazaIds: [],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'Google Routes IN_FASTAG Verified',
  },
  {
    id: 'chennai-central-kanchipuram',
    label: 'Chennai Central → Kanchipuram (1-Way via NH-48)',
    origin: 'Chennai Central, Chennai, India',
    stops: ['Kanchipuram, Tamil Nadu, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: ['nemili-sriperumbudur'],
    forbiddenPlazaIds: ['vanagaram'],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'IDFC FASTag Statement TN14AV9837 (₹50 Nemili)',
  },
  {
    id: 'chennai-airport-dindigul-nh38',
    label: 'Chennai Airport → Dindigul (1-Way via NH-32 / NH-38 Ponnambalapatti)',
    origin: 'Chennai International Airport, Chennai, India',
    stops: ['Dindigul, Tamil Nadu, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: [
      'paranur',
      'athur',
      'vikravandi',
      'sengurichi',
      'thirumandurai',
      'samayapuram',
      'ponnambalapatti',
    ],
    forbiddenPlazaIds: [],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'IDFC FASTag Statement TN14AV9837 (21–23 Nov 2026: ₹585/way)',
  },
  {
    id: 'chennai-airport-chidambaram-nh32',
    label: 'Chennai Airport → Chidambaram (1-Way via Tindivanam / Kothattai)',
    origin: 'Chennai International Airport, Chennai, India',
    stops: ['Chidambaram, Tamil Nadu, India'],
    tripType: 'oneway',
    days: 1,
    expectedPlazaIds: ['paranur', 'athur', 'morattandi', 'kothattai'],
    forbiddenPlazaIds: [],
    localGates: [],
    verifiedDate: '2026-12-20',
    source: 'IDFC FASTag Statement TN14AV9837 (29–30 Nov 2026: Kothattai ₹135)',
  },
];

/**
 * Known non-NHAI local / municipal / ghat entry gates that Google IN_FASTAG never prices.
 */
export const NON_FASTAG_LOCAL_GATES = [
  { pattern: /\b(tirumala)\b/i, name: 'Alipiri Ghat Toll', car: 50, note: 'Alipiri Ghat Toll: ₹50 (actuals)' },
  { pattern: /\b(ooty|udhagamandalam|coonoor|kotagiri)\b/i, name: 'Nilgiris E-Pass / Municipal Entry', car: 50, note: 'Municipal / Forest Entry: Actuals' },
  { pattern: /\b(kodaikanal|kodai)\b/i, name: 'Kodaikanal Municipal Entry', car: 50, note: 'Municipal Entry: Actuals' },
  { pattern: /\b(yercaud)\b/i, name: 'Yercaud Municipal Entry', car: 30, note: 'Municipal Entry: Actuals' },
];

export function detectLocalNonFastagGates(stops = []) {
  const combined = (Array.isArray(stops) ? stops : [stops]).filter(Boolean).join(' | ');
  if (!combined) return [];
  return NON_FASTAG_LOCAL_GATES.filter((g) => g.pattern.test(combined)).map(({ name, car, note }) => ({
    name,
    car,
    note,
  }));
}
