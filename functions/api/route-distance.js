import nhaiTollData from '../../src/data/nhaiTollPlazas.json';

/**
 * Free-tier driving distance & exact NHAI plaza matching endpoint (Zero API Billing).
 * Uses free OSRM (router.project-osrm.org) route geometry to find exact toll plazas
 * crossed along the driving route.
 */

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Minimum distance (km) from a point (pLat, pLng) to a segment (a -> b).
 * GeoJSON coordinates are [lng, lat].
 */
function pointToSegmentKm(pLat, pLng, a, b) {
  const [aLng, aLat] = a;
  const [bLng, bLat] = b;
  const dx = bLng - aLng;
  const dy = bLat - aLat;
  if (dx === 0 && dy === 0) return haversineKm(pLat, pLng, aLat, aLng);

  const t = Math.max(0, Math.min(1, ((pLng - aLng) * dx + (pLat - aLat) * dy) / (dx * dx + dy * dy)));
  const projLng = aLng + t * dx;
  const projLat = aLat + t * dy;
  return haversineKm(pLat, pLng, projLat, projLng);
}

/**
 * Matches NHAI toll plazas within 0.6 km (600 m) of the OSRM route polyline.
 */
function matchPlazasOnPolyline(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return [];
  const plazas = nhaiTollData?.plazas || [];
  const matched = [];

  for (const plaza of plazas) {
    let minKm = Infinity;
    let firstIdx = Infinity;
    for (let i = 0; i < coords.length - 1; i++) {
      const d = pointToSegmentKm(plaza.lat, plaza.lng, coords[i], coords[i + 1]);
      if (d < minKm) {
        minKm = d;
        firstIdx = i;
      }
      if (minKm <= 0.15) break;
    }
    if (minKm <= 0.6) {
      matched.push({ ...plaza, _order: firstIdx });
    }
  }

  matched.sort((a, b) => a._order - b._order);
  return matched.map(({ _order, ...rest }) => rest);
}

async function geocodePlace(text) {
  const q = String(text || '').trim();
  if (!q) return null;

  const query = q.toLowerCase().includes('india') ? q : `${q}, India`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'KalidassTravels/1.0 (https://kalidasstravels.in)',
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;

  const lat = parseFloat(data[0].lat);
  const lng = parseFloat(data[0].lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

const MEDAVAKKAM_GARAGE = { lat: 12.9171, lng: 80.1923 };
const MAA_AIRPORT = { lat: 12.9941, lng: 80.1709 };
const MAX_MULTI_STOPS = 5;

const STATE_CHECKPOST_ANCHORS = [
  { state: 'PY', name: 'Kalapet / Kanagachettykulam (ECR)', lat: 12.0355, lng: 79.858, radiusKm: 3.0 },
  { state: 'PY', name: 'Gorimedu (Tindivanam Rd)', lat: 11.9645, lng: 79.796, radiusKm: 2.5 },
  { state: 'PY', name: 'Madagadipet (Villupuram Rd)', lat: 11.926, lng: 79.631, radiusKm: 2.5 },
  { state: 'PY', name: 'Kanniyakoil / Mullodai (Cuddalore Rd)', lat: 11.8165, lng: 79.787, radiusKm: 2.5 },
  { state: 'PY', name: 'Puducherry (Kalapet / Gorimedu)', lat: 11.935, lng: 79.83, radiusKm: 5.0 },
  { state: 'PY', name: 'Karaikal Border', lat: 10.9254, lng: 79.838, radiusKm: 4.5 },
  { state: 'AP', name: 'Tada / Sullurpeta Border (NH 16)', lat: 13.536, lng: 80.025, radiusKm: 4.0 },
  { state: 'AP', name: 'Chittoor / Palamaner Border', lat: 13.217, lng: 79.1, radiusKm: 6.0 },
  { state: 'AP', name: 'V. Kota / NE-7 Border (AP)', lat: 12.9896, lng: 78.5007, radiusKm: 8.0 },
  { state: 'AP', name: 'Renigunta / Tirupati Border', lat: 13.38, lng: 79.58, radiusKm: 5.0 },
  { state: 'KA', name: 'Attibele / Hosur Border (NH 44)', lat: 12.778, lng: 77.77, radiusKm: 3.5 },
  { state: 'KA', name: 'Nangali / Kolar Border (NH 75)', lat: 13.2006, lng: 78.5152, radiusKm: 6.0 },
  { state: 'KA', name: 'Bangarpet / Hoskote Border (NE-7)', lat: 12.9992, lng: 78.3256, radiusKm: 8.0 },
  { state: 'KL', name: 'Walayar Border (NH 544)', lat: 10.838, lng: 76.846, radiusKm: 4.0 },
  { state: 'KL', name: 'Kumily / Thekkady Border', lat: 9.61, lng: 77.16, radiusKm: 4.5 },
];

function detectLegStates(coords) {
  if (!Array.isArray(coords) || coords.length < 2) {
    return { crossesStates: [], entryCheckpost: null };
  }
  const hits = [];
  for (const anchor of STATE_CHECKPOST_ANCHORS) {
    let firstIdx = -1;
    for (let i = 0; i < coords.length - 1; i++) {
      const d = pointToSegmentKm(anchor.lat, anchor.lng, coords[i], coords[i + 1]);
      if (d <= anchor.radiusKm) {
        firstIdx = i;
        break;
      }
    }
    if (firstIdx >= 0) {
      hits.push({ state: anchor.state, name: anchor.name, idx: firstIdx });
    }
  }
  hits.sort((a, b) => a.idx - b.idx);
  const crossesStates = Array.from(new Set(hits.map((h) => h.state)));
  const namedHit =
    hits.find((h) => h.name && !h.name.startsWith('Puducherry (')) ||
    hits.find((h) => h.name);
  return { crossesStates, entryCheckpost: namedHit?.name || null };
}

function extractLegPolyline(leg) {
  const coords = [];
  const steps = Array.isArray(leg?.steps) ? leg.steps : [];
  for (const step of steps) {
    const stepCoords = step?.geometry?.coordinates;
    if (!Array.isArray(stepCoords)) continue;
    for (const pt of stepCoords) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const last = coords[coords.length - 1];
      if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
        coords.push(pt);
      }
    }
  }
  return coords;
}

function sampleTailApproachCoords(coords, maxPoints = 10) {
  if (!Array.isArray(coords) || coords.length < 2) return [];
  const n = coords.length;
  const tailStart = Math.max(0, n - Math.max(2, Math.ceil(n * 0.25)));
  const tailLen = n - tailStart;
  const step = Math.max(1, Math.floor(tailLen / (maxPoints - 1)));
  const sampled = [];
  for (let i = tailStart; i < n; i += step) {
    sampled.push(coords[i]);
    if (sampled.length >= maxPoints - 1) break;
  }
  const finalPt = coords[n - 1];
  const lastSampled = sampled[sampled.length - 1];
  if (!lastSampled || lastSampled[0] !== finalPt[0] || lastSampled[1] !== finalPt[1]) {
    sampled.push(finalPt);
  }
  return sampled;
}

function getPermutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const result = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const perm of getPermutations(rest)) {
      result.push([arr[i], ...perm]);
    }
  }
  return result;
}

function findOptimalStopOrder(distanceMatrix, stopCount, isRound) {
  if (!Array.isArray(distanceMatrix) || stopCount < 2) return null;
  // Indices in matrix: 0 = origin, 1..stopCount = stops
  const isOneWay = !isRound;
  if (isOneWay && stopCount < 3) return null; // Only 1 intermediate stop -> nothing to reorder

  const evalPathMeters = (stopOrder1Based) => {
    let total = 0;
    let prev = 0;
    for (const idx of stopOrder1Based) {
      const d = distanceMatrix[prev]?.[idx];
      if (!Number.isFinite(d)) return Infinity;
      total += d;
      prev = idx;
    }
    if (isRound) {
      const ret = distanceMatrix[prev]?.[0];
      if (!Number.isFinite(ret)) return Infinity;
      total += ret;
    }
    return total;
  };

  const currentOrder = Array.from({ length: stopCount }, (_, i) => i + 1);
  const currentMeters = evalPathMeters(currentOrder);
  if (!Number.isFinite(currentMeters)) return null;

  const permPool = isRound
    ? currentOrder
    : currentOrder.slice(0, -1); // Keep final drop fixed on One-Way
  const fixedTail = isRound ? [] : [currentOrder[currentOrder.length - 1]];

  let bestOrder = currentOrder;
  let bestMeters = currentMeters;

  for (const perm of getPermutations(permPool)) {
    const candidate = [...perm, ...fixedTail];
    const meters = evalPathMeters(candidate);
    if (meters < bestMeters) {
      bestMeters = meters;
      bestOrder = candidate;
    }
  }

  const savedKm = Math.round((currentMeters - bestMeters) / 1000);
  if (savedKm < 20) return null;

  return {
    optimalStopIndices: bestOrder.map((i) => i - 1), // 0-based into stops[]
    currentKm: Math.round(currentMeters / 1000),
    optimalKm: Math.round(bestMeters / 1000),
    savedKm,
  };
}

export async function onRequestPost({ request }) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const tripType = String(body.tripType || 'round').toLowerCase().includes('one') ? 'oneway' : 'round';
    const isRound = tripType === 'round';
    const rawOrigin = body.origin || { text: 'Chennai' };
    const rawStops = Array.isArray(body.stops) ? body.stops.slice(0, MAX_MULTI_STOPS) : [];

    if (rawStops.length === 0) {
      return new Response(JSON.stringify({ error: 'At least one destination stop is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const resolvePoint = async (pt, fallbackText = '') => {
      const text = String(pt?.text || fallbackText || '').trim();
      let lat = Number(pt?.lat);
      let lng = Number(pt?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        const geo = await geocodePlace(text);
        if (geo) {
          lat = geo.lat;
          lng = geo.lng;
        }
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return { text: text || fallbackText, lat, lng };
    };

    const origin = await resolvePoint(rawOrigin, 'Chennai');
    if (!origin) {
      return new Response(JSON.stringify({ error: 'Unable to resolve pickup coordinates' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const resolvedStops = [];
    for (const s of rawStops) {
      const pt = await resolvePoint(s);
      if (!pt) {
        return new Response(JSON.stringify({ error: `Unable to resolve coordinates for "${s?.text || 'stop'}"` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      resolvedStops.push(pt);
    }

    const waypoints = isRound ? [origin, ...resolvedStops, origin] : [origin, ...resolvedStops];
    const coordsStr = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=false&steps=true&geometries=geojson`;

    const osrmRes = await fetch(osrmUrl, {
      headers: { 'User-Agent': 'KalidassTravels/1.0' },
    });
    if (!osrmRes.ok) {
      return new Response(JSON.stringify({ error: 'Routing service unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const osrmData = await osrmRes.json();
    const route = osrmData?.routes?.[0];
    const rawLegs = Array.isArray(route?.legs) ? route.legs : [];
    if (!route || !(route.distance > 0) || rawLegs.length < waypoints.length - 1) {
      return new Response(JSON.stringify({ error: 'No driving route found for these stops' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const legs = [];
    const allPlazas = [];
    const uniqueStatesSet = new Set();
    const checkposts = [];

    for (let i = 0; i < rawLegs.length; i++) {
      const leg = rawLegs[i];
      const fromPt = waypoints[i];
      const toPt = waypoints[i + 1];
      const legCoords = extractLegPolyline(leg);
      const legPlazas = matchPlazasOnPolyline(legCoords);
      const { crossesStates, entryCheckpost } = detectLegStates(legCoords);

      for (const p of legPlazas) allPlazas.push(p);
      for (const st of crossesStates) uniqueStatesSet.add(st);
      if (entryCheckpost && !checkposts.includes(entryCheckpost)) {
        checkposts.push(entryCheckpost);
      }

      legs.push({
        legIndex: i,
        fromText: fromPt.text,
        toText: toPt.text,
        toCoords: { lat: toPt.lat, lng: toPt.lng },
        km: Math.max(1, Math.round((leg.distance || 0) / 1000)),
        durationMinutes: Math.max(1, Math.round((leg.duration || 0) / 60)),
        summary: String(leg.summary || '').trim(),
        plazas: legPlazas,
        crossesStates,
        entryCheckpost,
        approachCoords: sampleTailApproachCoords(legCoords, 10),
      });
    }

    // Optional free OSRM matrix check for shortest-order suggestion (>= 2 stops)
    let optimizationSuggestion = null;
    if (resolvedStops.length >= 2 && (isRound || resolvedStops.length >= 3)) {
      try {
        const uniquePts = [origin, ...resolvedStops];
        const tableCoords = uniquePts.map((w) => `${w.lng},${w.lat}`).join(';');
        const tableUrl = `https://router.project-osrm.org/table/v1/driving/${tableCoords}?annotations=distance`;
        const tableRes = await fetch(tableUrl, {
          headers: { 'User-Agent': 'KalidassTravels/1.0' },
        });
        if (tableRes.ok) {
          const tableData = await tableRes.json();
          optimizationSuggestion = findOptimalStopOrder(tableData?.distances, resolvedStops.length, isRound);
        }
      } catch (_) {
        optimizationSuggestion = null;
      }
    }

    const totalKm = Math.round(route.distance / 1000);
    const totalDurationMinutes = Math.round((route.duration || 0) / 60);

    return new Response(
      JSON.stringify({
        isMultiStop: resolvedStops.length >= 2,
        tripType,
        totalKm,
        oneWayKm: isRound ? Math.round(totalKm / 2) : totalKm,
        totalDurationMinutes,
        origin,
        stops: resolvedStops,
        legs,
        plazas: allPlazas,
        plazaCount: allPlazas.length,
        crossesStates: Array.from(uniqueStatesSet),
        entryCheckpost: checkposts.length > 0 ? checkposts.join(' • ') : null,
        optimizationSuggestion,
        verified: legs.every((l) => Array.isArray(l.approachCoords) && l.approachCoords.length >= 2),
        source: 'osrm-multistop',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=43200',
        },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || 'Multi-stop route error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function onRequestGet({ request }) {
  try {
    const url = new URL(request.url);
    const isAirportLoop = url.searchParams.get('airportLoop') === '1';
    let originLat = parseFloat(url.searchParams.get('originLat') || '');
    let originLng = parseFloat(url.searchParams.get('originLng') || '');
    let destLat = parseFloat(url.searchParams.get('destLat') || '');
    let destLng = parseFloat(url.searchParams.get('destLng') || '');

    if (isAirportLoop) {
      originLat = MAA_AIRPORT.lat;
      originLng = MAA_AIRPORT.lng;
    } else if (!Number.isFinite(originLat) || !Number.isFinite(originLng)) {
      const originText = url.searchParams.get('originText') || 'Chennai';
      const geoOrigin = await geocodePlace(originText);
      if (geoOrigin) {
        originLat = geoOrigin.lat;
        originLng = geoOrigin.lng;
      }
    }

    if (!Number.isFinite(destLat) || !Number.isFinite(destLng)) {
      const destText = url.searchParams.get('destText') || '';
      const geoDest = await geocodePlace(destText);
      if (geoDest) {
        destLat = geoDest.lat;
        destLng = geoDest.lng;
      }
    }

    if (
      !Number.isFinite(originLat) || !Number.isFinite(originLng) ||
      !Number.isFinite(destLat) || !Number.isFinite(destLng)
    ) {
      return new Response(JSON.stringify({ error: 'Unable to resolve coordinates' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (isAirportLoop) {
      // Single FREE OSRM 3-leg request: Medavakkam Office -> MAA Airport -> Destination -> Medavakkam Office
      const loopCoordsStr = [
        `${MEDAVAKKAM_GARAGE.lng},${MEDAVAKKAM_GARAGE.lat}`,
        `${MAA_AIRPORT.lng},${MAA_AIRPORT.lat}`,
        `${destLng},${destLat}`,
        `${MEDAVAKKAM_GARAGE.lng},${MEDAVAKKAM_GARAGE.lat}`,
      ].join(';');
      const loopUrl = `https://router.project-osrm.org/route/v1/driving/${loopCoordsStr}?overview=simplified&geometries=geojson`;
      const loopRes = await fetch(loopUrl, {
        headers: { 'User-Agent': 'KalidassTravels/1.0' },
      });

      if (!loopRes.ok) {
        return new Response(JSON.stringify({ error: 'Routing service unavailable' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const loopData = await loopRes.json();
      const route = loopData?.routes?.[0];
      const legs = Array.isArray(route?.legs) ? route.legs : [];
      if (!route || !(route.distance > 0) || legs.length < 3) {
        return new Response(JSON.stringify({ error: 'No driving loop found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const leg1GarageToAirportKm = Math.max(1, Math.round((legs[0]?.distance || 0) / 1000));
      const leg2PassengerKm = Math.max(1, Math.round((legs[1]?.distance || 0) / 1000));
      const leg3DropToGarageKm = Math.max(1, Math.round((legs[2]?.distance || 0) / 1000));
      const totalGarageLoopKm = leg1GarageToAirportKm + leg2PassengerKm + leg3DropToGarageKm;
      const polyCoords = route.geometry?.coordinates || [];
      const plazas = matchPlazasOnPolyline(polyCoords);

      return new Response(
        JSON.stringify({
          oneWayKm: leg2PassengerKm,
          leg1GarageToAirportKm,
          leg2PassengerKm,
          leg3DropToGarageKm,
          totalGarageLoopKm,
          durationMinutes: Math.round((legs[1]?.duration || 0) / 60),
          destCoords: { lat: destLat, lng: destLng },
          plazas,
          verified: polyCoords.length >= 2,
          source: 'osrm-loop',
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=86400',
          },
        }
      );
    }

    // Free public OSRM routing with simplified GeoJSON geometry for plaza matching
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=simplified&geometries=geojson`;
    const osrmRes = await fetch(osrmUrl, {
      headers: { 'User-Agent': 'KalidassTravels/1.0' },
    });

    if (!osrmRes.ok) {
      return new Response(JSON.stringify({ error: 'Routing service unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const osrmData = await osrmRes.json();
    const route = osrmData?.routes?.[0];
    if (!route || !(route.distance > 0)) {
      return new Response(JSON.stringify({ error: 'No driving route found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const polyCoords = route.geometry?.coordinates || [];
    const plazas = matchPlazasOnPolyline(polyCoords);

    return new Response(
      JSON.stringify({
        oneWayKm: Math.round(route.distance / 1000),
        durationMinutes: Math.round((route.duration || 0) / 60),
        destCoords: { lat: destLat, lng: destLng },
        plazas,
        verified: polyCoords.length >= 2,
        source: 'osrm',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=86400',
        },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || 'Route distance error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
