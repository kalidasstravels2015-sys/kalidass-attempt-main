/**
 * Authoritative NHAI FASTag Toll & Parivahan State Permit Corridor Catalog
 *
 * Single Source of Truth powering:
 *   - /toll-and-permit/ (Interactive Any-Origin -> Any-Destination Hub)
 *   - /toll-charges/[slug]/ (45+ Static AEO / SEO / LLM-ready Corridor Pages)
 *   - /state-permit-charges-from-chennai/ (Parivahan Interstate Tax Guide)
 *   - /api/tolls.json (Machine-readable JSON endpoint for AI bots & crawlers)
 */

import nhaiTollData from '../data/nhaiTollPlazas.generated.js';
import tariffConfig from '../data/tariffConfig.generated.js';
import { KNOWN_DESTINATIONS } from '../utils/routeDistanceAndToll.js';
import { getMultiStatePermitBreakdown } from '../utils/masterTariff.js';

const PLAZA_BY_ID = new Map((nhaiTollData?.plazas || []).map((p) => [p.id, p]));

const DEST_TO_SERVICE_SLUG = {
  tirupati: 'tirupati-package',
  tirumala: 'tirupati-package',
  srikalahasti: 'chennai-to-srikalahasti',
  kanipakam: 'chennai-to-kanipakam',
  pondicherry: 'pondicherry-one-day-trip',
  auroville: 'pondicherry-one-day-trip',
  thiruvannamalai: 'thiruvannamalai-girivalam-trip',
  kanchipuram: 'kanchipuram-temple-trip',
  vellore: 'vellore-golden-temple',
  mahabalipuram: 'mahabalipuram-ecr-temple-route',
  hogenakkal: 'chennai-to-hogenakkal',
  yelagiri: 'chennai-to-yelagiri-hills',
  yercaud: 'yercaud-hills-weekend',
  salem: 'chennai-to-salem',
  'kolli hills': 'chennai-to-kolli-hills',
  chidambaram: 'chidambaram-temple-trip',
  thirukadaiyur: 'chennai-to-thirukadaiyur',
  kumbakonam: 'navagraha-tour',
  thanjavur: 'chennai-to-thanjavur',
  velankanni: 'chennai-to-velankanni',
  trichy: 'chennai-to-trichy-taxi',
  madurai: 'chennai-to-madurai-taxi',
  palani: 'chennai-to-palani',
  rameswaram: 'rameswaram-2-days',
  kanyakumari: 'chennai-to-kanyakumari',
  tirunelveli: 'chennai-to-tirunelveli',
  tiruchendur: 'tiruchendur-temple-tour',
  courtallam: 'chennai-to-courtallam',
  karaikudi: 'chennai-to-karaikudi',
  coimbatore: 'chennai-to-coimbatore',
  erode: 'chennai-to-erode',
  pollachi: 'chennai-to-pollachi',
  valparai: 'chennai-to-valparai',
  ooty: 'chennai-to-ooty-taxi',
  kodaikanal: 'chennai-to-kodaikanal-taxi',
  bangalore: 'chennai-to-bangalore-taxi',
  mysore: 'chennai-to-mysore-taxi',
  coorg: 'chennai-to-coorg',
  munnar: 'chennai-to-munnar',
  thekkady: 'chennai-to-thekkady',
  kochi: 'chennai-to-kochi',
  wayanad: 'chennai-to-wayanad',
  alleppey: 'chennai-to-alleppey',
  sabarimala: 'sabarimala-trip',
  nellore: 'chennai-to-nellore',
  vijayawada: 'chennai-to-vijayawada',
  hyderabad: 'chennai-to-hyderabad',
};

const CANONICAL_KEYS = [
  'madurai',
  'bangalore',
  'tirupati',
  'pondicherry',
  'rameswaram',
  'kanyakumari',
  'trichy',
  'coimbatore',
  'ooty',
  'kodaikanal',
  'munnar',
  'coorg',
  'sabarimala',
  'kumbakonam',
  'thanjavur',
  'velankanni',
  'thiruvannamalai',
  'kanchipuram',
  'vellore',
  'mahabalipuram',
  'chidambaram',
  'thirukadaiyur',
  'yelagiri',
  'yercaud',
  'salem',
  'erode',
  'tirupur',
  'karur',
  'dindigul',
  'theni',
  'palani',
  'karaikudi',
  'tiruchendur',
  'tirunelveli',
  'thoothukudi',
  'nagercoil',
  'courtallam',
  'hogenakkal',
  'kolli hills',
  'pollachi',
  'valparai',
  'mysore',
  'kochi',
  'wayanad',
  'thekkady',
  'alleppey',
  'srikalahasti',
  'kanipakam',
  'nellore',
  'vijayawada',
  'hyderabad',
  'hosur',
  'krishnagiri',
  'dharmapuri',
  'nagapattinam',
  'karaikal',
];

const DISPLAY_CITY_NAME = {
  madurai: 'Madurai',
  bangalore: 'Bangalore',
  tirupati: 'Tirupati',
  pondicherry: 'Pondicherry',
  rameswaram: 'Rameswaram',
  kanyakumari: 'Kanyakumari',
  trichy: 'Trichy',
  coimbatore: 'Coimbatore',
  ooty: 'Ooty',
  kodaikanal: 'Kodaikanal',
  munnar: 'Munnar',
  coorg: 'Coorg',
  sabarimala: 'Sabarimala',
  kumbakonam: 'Kumbakonam',
  thanjavur: 'Thanjavur',
  velankanni: 'Velankanni',
  thiruvannamalai: 'Thiruvannamalai',
  kanchipuram: 'Kanchipuram',
  vellore: 'Vellore',
  mahabalipuram: 'Mahabalipuram',
  chidambaram: 'Chidambaram',
  thirukadaiyur: 'Thirukadaiyur',
  yelagiri: 'Yelagiri Hills',
  yercaud: 'Yercaud',
  salem: 'Salem',
  erode: 'Erode',
  tirupur: 'Tiruppur',
  karur: 'Karur',
  dindigul: 'Dindigul',
  theni: 'Theni',
  palani: 'Palani',
  karaikudi: 'Karaikudi',
  tiruchendur: 'Tiruchendur',
  tirunelveli: 'Tirunelveli',
  thoothukudi: 'Thoothukudi',
  nagercoil: 'Nagercoil',
  courtallam: 'Courtallam',
  hogenakkal: 'Hogenakkal',
  'kolli hills': 'Kolli Hills',
  pollachi: 'Pollachi',
  valparai: 'Valparai',
  mysore: 'Mysore',
  kochi: 'Kochi',
  wayanad: 'Wayanad',
  thekkady: 'Thekkady',
  alleppey: 'Alleppey',
  srikalahasti: 'Srikalahasti',
  kanipakam: 'Kanipakam',
  nellore: 'Nellore',
  vijayawada: 'Vijayawada',
  hyderabad: 'Hyderabad',
  hosur: 'Hosur',
  krishnagiri: 'Krishnagiri',
  dharmapuri: 'Dharmapuri',
  nagapattinam: 'Nagapattinam',
  karaikal: 'Karaikal',
};

const CORRIDOR_LABELS = {
  nh32_madurai: 'NH-32 / NH-38 (GST Road via Villupuram & Trichy)',
  nh32_trichy: 'NH-32 / NH-38 (GST Road via Villupuram & Ulundurpet)',
  nh32_tindivanam: 'NH-32 / NH-66 (GST Road via Chengalpattu & Tindivanam)',
  nh32_kanyakumari: 'NH-32 / NH-38 / NH-44 (via Trichy & Madurai)',
  nh32_salem: 'NH-32 / NH-79 (via Tindivanam, Ulundurpet & Kallakurichi)',
  nh32_coimbatore: 'NH-32 / NH-79 / NH-544 (via Ulundurpet & Salem)',
  nh48_dharmapuri: 'NH-48 / NH-44 (via Sriperumbudur, Vellore & Krishnagiri)',
  nh48_vellore: 'NH-48 (Bangalore Highway via Sriperumbudur)',
  nh48_kanchi: 'NH-48 (Chennai-Bangalore Highway)',
  ecr_coastal: 'NH-32 / NH-66 via Tindivanam & Pondicherry',
  ecr_short: 'SH-49 ECR (East Coast Road)',
  nh16_tirupati: 'NH-16 / NH-716 (via Redhills / Thiruvallur)',
};

const CITY_COORDS = {
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Madurai: { lat: 9.9252, lng: 78.1198 },
  Trichy: { lat: 10.7905, lng: 78.7047 },
  Coimbatore: { lat: 11.0168, lng: 76.9558 },
  Bangalore: { lat: 12.9716, lng: 77.5946 },
};

const ALTERNATE_ROUTE_SPECS = {
  madurai: [
    {
      label: 'Via NH-785 (Natham Express Bypass)',
      note: 'Splits at Thuvarankurichi after Boothakudi and crosses Pudur (NH-785) instead of Chittampatti (NH-38).',
      oneWayKm: 451,
      plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'boothakudi', 'pudur-nh785'],
    },
  ],
  pondicherry: [
    {
      label: 'Via SH-49 ECR (East Coast Scenic Route)',
      note: 'Single toll plaza at Akkarai (ECR); Puducherry border tax applies for commercial cabs.',
      oneWayKm: 151,
      plazaIds: ['akkarai-ecr'],
    },
  ],
  rameswaram: [
    {
      label: 'Via NH-536 (Trichy – Karaikudi – Devakottai)',
      note: 'Crosses Lembalakudi toll near Karaikudi instead of Madurai NH-38 plazas.',
      oneWayKm: 554,
      plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'thirumandurai', 'samayapuram', 'lembalakudi-nh536'],
    },
  ],
  velankanni: [
    {
      label: 'Via SH-49 ECR (Coastal Highway)',
      note: 'Crosses Akkarai (ECR) gate and coastal Puducherry checkpost.',
      oneWayKm: 340,
      plazaIds: ['akkarai-ecr'],
    },
  ],
  chidambaram: [
    {
      label: 'Via SH-49 ECR (Coastal Highway)',
      note: 'Crosses Akkarai (ECR) gate via Mahabalipuram & Pondicherry.',
      oneWayKm: 230,
      plazaIds: ['akkarai-ecr'],
    },
  ],
  bangalore: [
    {
      label: 'Via Chittoor – Kolar Highway (NH-716 / NH-75)',
      note: 'Alternate corridor entering Karnataka via Nangli & Hoskote.',
      oneWayKm: 338,
      plazaIds: ['kolappancheri-orr', 'gadanki-nh140', 'nangli-nh75', 'mulbagal-nh75', 'hoskote-nh75'],
    },
  ],
  yercaud: [
    {
      label: 'Via NH-32 / NH-79 (Tindivanam & Attur)',
      note: 'Alternate 4-lane corridor passing Ulundurpet & Salem.',
      oneWayKm: 365,
      plazaIds: ['paranur', 'athur', 'vikravandi', 'sengurichi', 'nathakkarai', 'mettupatti'],
    },
  ],
};

const REGIONAL_CORRIDORS = [
  {
    key: 'madurai-to-rameswaram',
    slug: 'madurai-to-rameswaram',
    origin: 'Madurai',
    destination: 'Rameswaram',
    fullTitle: 'Madurai to Rameswaram',
    oneWayKm: 173,
    roundTripKm: 346,
    defaultDays: 1,
    highwayLabel: 'NH-87 (via Manamadurai, Paramakudi & Ramanathapuram)',
    stateCode: 'TN',
    crossesStates: [],
    entryCheckpost: null,
    plazaIds: ['paramakudi-bogalur'],
    bookingUrl: '/services/rameswaram-2-days/',
  },
  {
    key: 'trichy-to-rameswaram',
    slug: 'trichy-to-rameswaram',
    origin: 'Trichy',
    destination: 'Rameswaram',
    fullTitle: 'Trichy to Rameswaram',
    oneWayKm: 230,
    roundTripKm: 460,
    defaultDays: 2,
    highwayLabel: 'NH-536 / NH-87 (via Pudukkottai, Karaikudi & Ramanathapuram)',
    stateCode: 'TN',
    crossesStates: [],
    entryCheckpost: null,
    plazaIds: ['lembalakudi-nh536'],
    bookingUrl: '/services/outstation-cabs/?dest=Rameswaram',
  },
  {
    key: 'madurai-to-kanyakumari',
    slug: 'madurai-to-kanyakumari',
    origin: 'Madurai',
    destination: 'Kanyakumari',
    fullTitle: 'Madurai to Kanyakumari',
    oneWayKm: 246,
    roundTripKm: 492,
    defaultDays: 2,
    highwayLabel: 'NH-44 (via Virudhunagar, Kovilpatti & Tirunelveli)',
    stateCode: 'TN',
    crossesStates: [],
    entryCheckpost: null,
    plazaIds: ['kappalur', 'etturvattam', 'salaipudur', 'nanguneri'],
    bookingUrl: '/services/chennai-to-kanyakumari/',
  },
  {
    key: 'coimbatore-to-ooty',
    slug: 'coimbatore-to-ooty',
    origin: 'Coimbatore',
    destination: 'Ooty',
    fullTitle: 'Coimbatore to Ooty',
    oneWayKm: 87,
    roundTripKm: 174,
    defaultDays: 2,
    highwayLabel: 'NH-181 (via Mettupalayam & Coonoor Ghat — 0 NHAI Tolls)',
    stateCode: 'TN',
    crossesStates: [],
    entryCheckpost: null,
    plazaIds: [],
    bookingUrl: '/services/chennai-to-ooty-taxi/',
  },
  {
    key: 'coimbatore-to-munnar',
    slug: 'coimbatore-to-munnar',
    origin: 'Coimbatore',
    destination: 'Munnar',
    fullTitle: 'Coimbatore to Munnar',
    oneWayKm: 152,
    roundTripKm: 304,
    defaultDays: 2,
    highwayLabel: 'NH-83 / SH-17 (via Pollachi, Udumalpet & Chinnar — 0 NHAI Tolls)',
    stateCode: 'KL',
    crossesStates: ['KL'],
    entryCheckpost: 'Chinnar / Marayoor CheckPost (KL)',
    plazaIds: [],
    bookingUrl: '/services/chennai-to-munnar/',
  },
  {
    key: 'bangalore-to-mysore',
    slug: 'bangalore-to-mysore',
    origin: 'Bangalore',
    destination: 'Mysore',
    fullTitle: 'Bangalore to Mysore',
    oneWayKm: 146,
    roundTripKm: 292,
    defaultDays: 1,
    highwayLabel: 'NH-275 (Bengaluru–Mysuru Expressway)',
    stateCode: 'KA',
    crossesStates: [],
    entryCheckpost: null,
    plazaIds: ['kaniminike', 'ganangur'],
    bookingUrl: '/services/chennai-to-mysore-taxi/',
  },
  {
    key: 'bangalore-to-tirupati',
    slug: 'bangalore-to-tirupati',
    origin: 'Bangalore',
    destination: 'Tirupati',
    fullTitle: 'Bangalore to Tirupati',
    oneWayKm: 262,
    roundTripKm: 524,
    defaultDays: 1,
    highwayLabel: 'NH-75 / NH-69 / NH-140 (via Hoskote, Mulbagal & Chittoor)',
    stateCode: 'AP',
    crossesStates: ['AP'],
    entryCheckpost: 'Nangli / Palamaner Border (AP)',
    plazaIds: ['hoskote-nh75', 'mulbagal-nh75', 'nangli-nh75', 'gadanki-nh140'],
    bookingUrl: '/services/tirupati-package/',
  },
  {
    key: 'bangalore-to-coorg',
    slug: 'bangalore-to-coorg',
    origin: 'Bangalore',
    destination: 'Coorg',
    fullTitle: 'Bangalore to Coorg',
    oneWayKm: 252,
    roundTripKm: 504,
    defaultDays: 2,
    highwayLabel: 'NH-275 (via Kaniminike, Ramanagara & Kushalnagar)',
    stateCode: 'KA',
    crossesStates: [],
    entryCheckpost: null,
    plazaIds: ['kaniminike'],
    bookingUrl: '/services/chennai-to-coorg/',
  },
];

function calcApproxKm(originCity, plazaLat, plazaLng, oneWayKm) {
  const o = CITY_COORDS[originCity];
  if (!o || !Number.isFinite(plazaLat) || !Number.isFinite(plazaLng)) return null;
  const R = 6371;
  const dLat = ((plazaLat - o.lat) * Math.PI) / 180;
  const dLng = ((plazaLng - o.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((o.lat * Math.PI) / 180) * Math.cos((plazaLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  const straightKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(10, Math.min(Math.max(15, oneWayKm - 5), Math.round(straightKm * 1.15)));
}

function summarizePlazas(plazaIds, originCity, oneWayKm) {
  const plazas = (plazaIds || []).map((id) => PLAZA_BY_ID.get(id)).filter(Boolean);
  const mappedPlazas = plazas.map((p) => ({
    id: p.id,
    name: p.name,
    highway: p.highway,
    state: p.state,
    approxKmFromStart: calcApproxKm(originCity, p.lat, p.lng, oneWayKm),
    carSingle: p.rates?.car?.single || 0,
    carReturn24h: p.rates?.car?.return24h || 0,
    tempoSingle: p.rates?.lcv?.single || 0,
    tempoReturn24h: p.rates?.lcv?.return24h || 0,
    busSingle: p.rates?.bus?.single || 0,
    busReturn24h: p.rates?.bus?.return24h || 0,
  }));

  const carOneWay = mappedPlazas.reduce((s, p) => s + p.carSingle, 0);
  const carReturn24h = mappedPlazas.reduce((s, p) => s + p.carReturn24h, 0);
  const tempoOneWay = mappedPlazas.reduce((s, p) => s + p.tempoSingle, 0);
  const tempoReturn24h = mappedPlazas.reduce((s, p) => s + p.tempoReturn24h, 0);
  const busOneWay = mappedPlazas.reduce((s, p) => s + p.busSingle, 0);
  const busReturn24h = mappedPlazas.reduce((s, p) => s + p.busReturn24h, 0);

  return {
    plazas: mappedPlazas,
    totals: {
      carOneWay,
      carReturn24h,
      carRoundTripMultiDay: carOneWay * 2,
      tempoOneWay,
      tempoReturn24h,
      tempoRoundTripMultiDay: tempoOneWay * 2,
      busOneWay,
      busReturn24h,
      busRoundTripMultiDay: busOneWay * 2,
    },
  };
}

function buildCorridorRecord({
  key,
  slug,
  origin,
  destination,
  fullTitle,
  oneWayKm,
  roundTripKm,
  defaultDays,
  highwayLabel,
  stateCode,
  crossesStates,
  entryCheckpost,
  plazaIds,
  bookingUrl,
  alternateSpecs = [],
}) {
  const { plazas, totals } = summarizePlazas(plazaIds, origin, oneWayKm);
  const days = Number(defaultDays) || 1;
  const permits = {
    sedan: getMultiStatePermitBreakdown(crossesStates, 'sedan', days, tariffConfig),
    suv: getMultiStatePermitBreakdown(crossesStates, 'suv', days, tariffConfig),
    muv: getMultiStatePermitBreakdown(crossesStates, 'muv', days, tariffConfig),
    tempo: getMultiStatePermitBreakdown(crossesStates, 'tempo', days, tariffConfig),
    coach: getMultiStatePermitBreakdown(crossesStates, 'coach', days, tariffConfig),
  };

  const alternateRoutes = (alternateSpecs || []).map((alt) => {
    const altSummary = summarizePlazas(alt.plazaIds, origin, alt.oneWayKm || oneWayKm);
    return {
      label: alt.label,
      note: alt.note || '',
      oneWayKm: alt.oneWayKm || oneWayKm,
      plazaCount: altSummary.plazas.length,
      plazas: altSummary.plazas,
      totals: altSummary.totals,
    };
  });

  return {
    key,
    slug,
    origin,
    destination,
    fullTitle,
    title: `${origin} to ${destination}`,
    oneWayKm,
    roundTripKm,
    defaultDays: days,
    highwayLabel,
    stateCode,
    crossesStates,
    entryCheckpost: entryCheckpost || null,
    plazaCount: plazas.length,
    plazas,
    totals,
    permits,
    alternateRoutes,
    bookingUrl,
    url: `/toll-charges/${slug}/`,
    distanceKm: oneWayKm,
    carOneWay: totals.carOneWay,
    canonicalUrl: `https://kalidasstravels.in/toll-charges/${slug}/`,
  };
}

export function getAllTollCorridors() {
  const chennaiCorridors = CANONICAL_KEYS.filter((k) => KNOWN_DESTINATIONS[k]).map((key) => {
    const d = KNOWN_DESTINATIONS[key];
    const destLabel = DISPLAY_CITY_NAME[key] || d.name;
    const slug = `chennai-to-${key.replace(/\s+/g, '-')}`;
    const stateCodes = Array.isArray(d.crossesStates) && d.crossesStates.length > 0
      ? d.crossesStates
      : (d.stateCode && d.stateCode !== 'TN' ? [d.stateCode] : []);
    const serviceSlug = DEST_TO_SERVICE_SLUG[key];
    const bookingUrl = serviceSlug
      ? `/services/${serviceSlug}/`
      : `/services/outstation-cabs/?dest=${encodeURIComponent(destLabel)}`;

    return buildCorridorRecord({
      key,
      slug,
      origin: 'Chennai',
      destination: destLabel,
      fullTitle: d.name,
      oneWayKm: d.oneWayKm,
      roundTripKm: d.roundTripKm,
      defaultDays: d.defaultDays,
      highwayLabel: d.routeLabel || CORRIDOR_LABELS[d.corridor] || 'National Highway',
      stateCode: d.stateCode || 'TN',
      crossesStates: stateCodes,
      entryCheckpost: d.entryCheckpost,
      plazaIds: d.plazaIds || [],
      bookingUrl,
      alternateSpecs: ALTERNATE_ROUTE_SPECS[key] || [],
    });
  });

  const nonChennaiCorridors = REGIONAL_CORRIDORS.map((rc) => buildCorridorRecord(rc));
  return [...chennaiCorridors, ...nonChennaiCorridors];
}

export function getAllStatePermitSchedules() {
  const permits = tariffConfig.state_permits || {};
  return Object.entries(permits).map(([code, data]) => ({
    code,
    stateName: data.stateName,
    taxMode: data.taxMode || (code === 'PY' ? 'DAYS' : code === 'TN' ? 'HOME' : 'WEEKLY'),
    validityDays: data.validityDays ?? (code === 'PY' ? 1 : code === 'TN' ? 0 : 7),
    statutoryBasis: data.statutoryBasis,
    keywords: data.keywords || [],
    rates: data.rates || {},
    breakdowns: data.breakdowns || {},
  }));
}

export function getNhaiDatasetMeta() {
  return {
    updatedAt: nhaiTollData?.updatedAt || '2026-11-25',
    source: nhaiTollData?.source || 'NHAI TIS & TNRDC Official Gazette Rates',
    totalPlazas: (nhaiTollData?.plazas || []).length,
    plazas: nhaiTollData?.plazas || [],
  };
}
