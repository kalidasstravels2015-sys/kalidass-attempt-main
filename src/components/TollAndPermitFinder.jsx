import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  ExternalLink,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Car,
  Clock,
  Receipt,
  Edit2,
  Phone,
  Check,
} from 'lucide-react';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import LocationPicker from './LocationPicker.jsx';
import tariffConfig from '../data/tariffConfig.generated.js';
import {
  calculateMultiStopToll,
  buildGoogleMapsMultiStopUrl,
  resolveExactRouteDistance,
  resolveMultiStopRoute,
} from '../utils/routeDistanceAndToll.js';
import {
  getMultiStatePermitBreakdown,
  detectDestinationStateCode,
} from '../utils/masterTariff.js';
import { buildWhatsAppUrl, WHATSAPP_CONFIG } from '../utils/whatsapp';
import WhatsAppButton from './react/WhatsAppButton.jsx';

class TollFinderErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unable to load toll calculator.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-m3-surface rounded-2xl border border-slate-200/90 shadow-xl p-5 text-sm text-m3-on-surface space-y-2">
          <div className="font-bold">Toll Calculator temporarily unavailable</div>
          <p className="text-xs text-m3-on-surface-variant">{this.state.message}</p>
          <a href="/calculator/" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
            Open Fare Calculator →
          </a>
        </div>
      );
    }
    return this.props.children;
  }
}

const VEHICLE_OPTIONS = [
  {
    id: 'Swift Dzire',
    label: 'Car / Sedan (4+1)',
    short: 'Car / Sedan',
    seatsText: '4 Seats',
    nhaiClass: 'Car / Jeep / Van',
    image: '/images/fleet/swift-dzire.webp',
    cabKey: 'Swift Dzire',
    permitCat: 'sedan',
  },
  {
    id: 'Maruti Ertiga',
    label: 'Ertiga / XL6 SUV (6+1)',
    short: 'Ertiga SUV',
    seatsText: '6 Seats',
    nhaiClass: 'Car / Jeep / Van',
    image: '/images/fleet/maruti-ertiga.webp',
    cabKey: 'Maruti Ertiga',
    permitCat: 'suv',
  },
  {
    id: 'Innova Crysta',
    label: 'Toyota Innova / Crysta (7+1)',
    short: 'Innova / Crysta',
    seatsText: '7 Seats',
    nhaiClass: 'Car / Jeep / Van',
    image: '/images/fleet/innova-crysta.webp',
    cabKey: 'Innova Crysta',
    permitCat: 'muv',
  },
  {
    id: 'Tempo Traveller',
    label: 'Tempo Traveller 12S–17S / Urbania',
    short: 'Tempo Traveller',
    seatsText: '12–17 Seats',
    nhaiClass: 'LCV (Class 2)',
    image: '/images/fleet/tempo-12.webp',
    cabKey: 'Tempo Traveller',
    permitCat: 'tempo',
  },
  {
    id: '26-Seater Mini Bus / Force Tempo',
    label: 'Mini Bus 21S–26S Coach',
    short: 'Mini Bus 26S',
    seatsText: '21–26 Seats',
    nhaiClass: 'Bus (Class 3)',
    image: '/images/fleet/tempo.webp',
    cabKey: '26-Seater Mini Bus / Force Tempo',
    permitCat: 'coach',
  },
];

const FORM_VEHICLE_CLASSES = [
  { id: 'Swift Dzire', label: 'Car / SUV', sub: '4–7 Seats', matchCats: ['sedan', 'suv', 'muv'] },
  { id: 'Tempo Traveller', label: 'Tempo', sub: '12–17 Seats', matchCats: ['tempo'] },
  { id: '26-Seater Mini Bus / Force Tempo', label: 'Mini Bus', sub: '21–26 Seats', matchCats: ['coach'] },
];

const QUICK_ROUTES = [
  { label: 'Madurai', origin: 'Chennai, Tamil Nadu', stops: ['Madurai, Tamil Nadu'], days: 2 },
  { label: 'Pondicherry', origin: 'Chennai, Tamil Nadu', stops: ['Puducherry, India'], days: 1 },
  { label: 'Bangalore', origin: 'Chennai, Tamil Nadu', stops: ['Bengaluru, Karnataka'], days: 2 },
  { label: 'Tirupati', origin: 'Chennai, Tamil Nadu', stops: ['Tirupati, Andhra Pradesh'], days: 1 },
  { label: 'Rameswaram', origin: 'Chennai, Tamil Nadu', stops: ['Rameswaram, Tamil Nadu'], days: 2 },
  { label: 'Coimbatore', origin: 'Chennai, Tamil Nadu', stops: ['Coimbatore, Tamil Nadu'], days: 2 },
];

export default function TollAndPermitFinder(props) {
  return (
    <TollFinderErrorBoundary>
      <TollAndPermitFinderInner {...props} />
    </TollFinderErrorBoundary>
  );
}

function TollAndPermitFinderInner({
  initialOrigin = '',
  initialStops = [''],
  initialDays = 1,
  syncUrl = false,
  initialViewMode = 'form',
}) {
  const [origin, setOrigin] = useState(initialOrigin);
  const [originCoords, setOriginCoords] = useState(null);
  const [stops, setStops] = useState(
    (Array.isArray(initialStops) && initialStops.length > 0 ? initialStops : ['']).map((t, idx) => ({
      id: `stop-${idx + 1}`,
      text: t,
      coords: null,
    }))
  );
  const [tripType, setTripType] = useState('round');
  const [days, setDays] = useState(Math.max(1, Number(initialDays) || 1));
  const [boardType, setBoardType] = useState('commercial');
  const [selectedVehicleId, setSelectedVehicleId] = useState('Swift Dzire');
  const hasInitialRoute =
    String(initialOrigin || '').trim().length > 0 &&
    Array.isArray(initialStops) &&
    initialStops.some((t) => String(t || '').trim().length > 0);
  const [viewMode, setViewMode] = useState(initialViewMode === 'results' && hasInitialRoute ? 'results' : 'form');
  const [expandReturnGates, setExpandReturnGates] = useState(false);
  const [showTollBreakdown, setShowTollBreakdown] = useState(true);
  const [showPermitBreakdown, setShowPermitBreakdown] = useState(false);
  const [loading, setLoading] = useState(initialViewMode === 'results' && hasInitialRoute);
  const [errorMsg, setErrorMsg] = useState('');
  const [routeResult, setRouteResult] = useState(null);
  const [updateFlashKey, setUpdateFlashKey] = useState(0);
  const [mapPickerState, setMapPickerState] = useState({
    open: false,
    target: null,
    initialAddress: '',
  });

  const originInputRef = useRef(null);
  const stopInputRefs = useRef({});
  const resultsVehicleScrollerRef = useRef(null);
  const cardRootRef = useRef(null);
  const resultsRootRef = useRef(null);
  const stopIdCounter = useRef(10);
  const originRef = useRef(origin);
  const originCoordsRef = useRef(originCoords);
  const stopsRef = useRef(stops);
  const tripTypeRef = useRef('round');
  const boardTypeRef = useRef(boardType);
  const daysRef = useRef(days);
  const vehicleIdRef = useRef(selectedVehicleId);
  const runLookupRef = useRef(null);

  const selectedVehicle = VEHICLE_OPTIONS.find((v) => v.id === selectedVehicleId) || VEHICLE_OPTIONS[0];
  const isLargeVehicle = selectedVehicle.permitCat === 'tempo' || selectedVehicle.permitCat === 'coach';
  const effectiveTripType = isLargeVehicle ? 'round' : tripType;
  const effectiveBoardType = isLargeVehicle ? 'commercial' : boardType;

  originRef.current = origin;
  originCoordsRef.current = originCoords;
  stopsRef.current = stops;
  tripTypeRef.current = effectiveTripType;
  boardTypeRef.current = effectiveBoardType;
  daysRef.current = days;
  vehicleIdRef.current = selectedVehicleId;

  const triggerRateFlash = useCallback(() => {
    setUpdateFlashKey((k) => k + 1);
  }, []);

  // Hide global floating Call/WhatsApp FAB while calculator card (form or results) is in viewport to prevent CTA overlap
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const el = cardRootRef.current || resultsRootRef.current;
    if (!el) {
      root.removeAttribute('data-rate-summary-visible');
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < window.innerHeight) {
      root.setAttribute('data-rate-summary-visible', 'true');
    } else {
      root.removeAttribute('data-rate-summary-visible');
    }

    if (typeof IntersectionObserver === 'undefined') {
      return () => root.removeAttribute('data-rate-summary-visible');
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          root.setAttribute('data-rate-summary-visible', 'true');
        } else {
          root.removeAttribute('data-rate-summary-visible');
        }
      },
      { threshold: 0.05 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      root.removeAttribute('data-rate-summary-visible');
    };
  }, [viewMode, Boolean(routeResult)]);

  const updateBrowserUrl = useCallback((oText, stopArr, vId, tType, dCount, bType) => {
    if (!syncUrl || typeof window === 'undefined' || !window.history?.replaceState) return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('from', oText);
      if (stopArr.length === 1) {
        u.searchParams.set('to', stopArr[0]);
        u.searchParams.delete('stops');
      } else {
        u.searchParams.set('to', stopArr[0] || '');
        u.searchParams.set('stops', stopArr.join('|'));
      }
      u.searchParams.set('vehicle', vId);
      u.searchParams.set('trip', tType);
      u.searchParams.set('days', String(dCount));
      u.searchParams.set('board', bType);
      window.history.replaceState(null, '', u.pathname + '?' + u.searchParams.toString());
    } catch (_) {}
  }, [syncUrl]);

  const runLookup = useCallback(async ({
    qOrigin = originRef.current,
    qOriginCoords = originCoordsRef.current,
    qStops = stopsRef.current,
    qTripType = tripTypeRef.current,
    qDays = daysRef.current,
    qVehicleId = vehicleIdRef.current,
    qBoard = boardTypeRef.current,
    switchToResults = false,
  } = {}) => {
    const cleanOrigin = String(qOrigin || '').trim();
    const validStops = (qStops || []).filter((s) => String(s?.text || '').trim().length > 0);
    if (!cleanOrigin || validStops.length === 0) {
      setErrorMsg('Please enter both a starting city and at least one destination.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      let data = null;
      let apiErrorMsg = '';
      try {
        const res = await fetch('/api/route-distance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tripType: qTripType,
            origin: { text: cleanOrigin, ...(qOriginCoords || {}) },
            stops: validStops.map((s) => ({ text: s.text.trim(), ...(s.coords || {}) })),
          }),
        });
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const parsed = await res.json();
          if (res.ok && parsed && Number(parsed.totalKm) > 0) {
            data = parsed;
          } else {
            apiErrorMsg = parsed?.error || '';
          }
        }
      } catch (_) {}

      // Fallback to deterministic known-corridor / client OSRM resolver when /api/route-distance is unavailable (e.g. static preview)
      if (!data) {
        if (validStops.length === 1) {
          const single = await resolveExactRouteDistance({
            originText: cleanOrigin,
            destText: validStops[0].text.trim(),
            originCoords: qOriginCoords,
            destCoords: validStops[0].coords || null,
          });
          if (single && Number(single.oneWayKm) > 0) {
            const oneWayKm = Math.round(Number(single.oneWayKm));
            const oneWayMins = Number(single.durationMinutes) || Math.round((oneWayKm / 55) * 60);
            const outboundPlazas = Array.isArray(single.plazas) ? single.plazas : [];
            const isRound = qTripType === 'round';
            const legs = [
              {
                legIndex: 0,
                fromText: cleanOrigin,
                toText: validStops[0].text.trim(),
                km: oneWayKm,
                durationMinutes: oneWayMins,
                plazas: outboundPlazas,
                crossesStates: single.crossesStates || [],
              },
              ...(isRound
                ? [
                    {
                      legIndex: 1,
                      fromText: validStops[0].text.trim(),
                      toText: cleanOrigin,
                      km: oneWayKm,
                      durationMinutes: oneWayMins,
                      plazas: outboundPlazas.slice().reverse(),
                      crossesStates: single.crossesStates || [],
                    },
                  ]
                : []),
            ];
            data = {
              totalKm: isRound ? oneWayKm * 2 : oneWayKm,
              oneWayKm,
              totalDurationMinutes: isRound ? oneWayMins * 2 : oneWayMins,
              legs,
              crossesStates: single.crossesStates || [],
              entryCheckpost: single.entryCheckpost || null,
              source: single.source || 'fallback',
            };
          }
        } else {
          const multi = await resolveMultiStopRoute({
            originText: cleanOrigin,
            originCoords: qOriginCoords,
            stops: validStops,
            tripType: qTripType,
          });
          if (multi && Number(multi.totalKm) > 0 && Array.isArray(multi.legs) && multi.legs.length > 0) {
            data = multi;
          }
        }
      }

      if (!data || !Number(data.totalKm)) {
        throw new Error(apiErrorMsg || 'Could not compute route distance. Try including city or state name.');
      }
      const stopStrings = validStops.map((s) => s.text.trim());
      setExpandReturnGates(false);
      setRouteResult({
        ...data,
        requestedOrigin: cleanOrigin,
        requestedStops: stopStrings,
        requestedTripType: qTripType,
      });
      if (switchToResults) {
        setViewMode('results');
      }
      updateBrowserUrl(cleanOrigin, stopStrings, qVehicleId, qTripType, qDays, qBoard);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to load route right now.');
    } finally {
      setLoading(false);
    }
  }, [updateBrowserUrl]);

  runLookupRef.current = runLookup;

  const initAutocomplete = useCallback(() => {
    if (typeof window === 'undefined' || !window.google?.maps?.places?.Autocomplete) return;
    const opts = {
      componentRestrictions: { country: 'in' },
      fields: ['name', 'formatted_address', 'geometry'],
    };

    const attach = (el, onSelect) => {
      if (!el || el.dataset.gmTollAttached === 'true') return;
      try {
        const ac = new window.google.maps.places.Autocomplete(el, opts);
        ac.addListener('place_changed', () => {
          const place = ac.getPlace();
          const addr = place?.formatted_address || place?.name || el.value;
          const loc = place?.geometry?.location;
          const coords = loc ? { lat: loc.lat(), lng: loc.lng() } : null;
          if (addr) onSelect(addr, coords);
        });
        el.dataset.gmTollAttached = 'true';
      } catch (_) {}
    };

    attach(originInputRef.current, (addr, coords) => {
      setOrigin(addr);
      setOriginCoords(coords);
      if (stopsRef.current.some((s) => String(s?.text || '').trim().length > 0)) {
        runLookupRef.current?.({
          qOrigin: addr,
          qOriginCoords: coords,
          qStops: stopsRef.current,
          qTripType: tripTypeRef.current,
          switchToResults: true,
        });
      }
    });

    Object.entries(stopInputRefs.current || {}).forEach(([stopId, el]) => {
      attach(el, (addr, coords) => {
        const nextStops = stopsRef.current.map((s) => (s.id === stopId ? { ...s, text: addr, coords } : s));
        setStops(nextStops);
        if (String(originRef.current || '').trim().length > 0) {
          runLookupRef.current?.({
            qOrigin: originRef.current,
            qOriginCoords: originCoordsRef.current,
            qStops: nextStops,
            qTripType: tripTypeRef.current,
            switchToResults: true,
          });
        }
      });
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.google?.maps?.places?.Autocomplete) {
      initAutocomplete();
    } else {
      loadGoogleMaps().then(initAutocomplete).catch(() => {});
    }
  }, [stops.length, viewMode, initAutocomplete]);

  useEffect(() => {
    if (syncUrl && typeof window !== 'undefined' && window.location.search) {
      const p = new URLSearchParams(window.location.search);
      const qFrom = (p.get('from') || p.get('origin') || '').trim();
      const qStopsParam = (p.get('stops') || '').trim();
      const qTo = (p.get('to') || p.get('dest') || '').trim();
      const qTrip = (p.get('trip') || '').trim().toLowerCase();
      const qDaysRaw = parseInt(p.get('days') || '', 10);
      const qBoard = (p.get('board') || '').trim().toLowerCase();
      const qVeh = (p.get('vehicle') || '').trim().toLowerCase();

      const nextOrigin = qFrom || originRef.current;
      const parsedStops = qStopsParam
        ? qStopsParam.split('|').map((s) => s.trim()).filter(Boolean)
        : qTo
          ? [qTo]
          : stopsRef.current.map((s) => s.text).filter(Boolean);
      const nextStops = (parsedStops.length > 0 ? parsedStops : ['']).map((t, idx) => ({ id: `stop-url-${idx + 1}`, text: t, coords: null }));

      let nextVehId = vehicleIdRef.current;
      if (qVeh) {
        if (qVeh.includes('bus') || qVeh.includes('26') || qVeh.includes('coach')) nextVehId = '26-Seater Mini Bus / Force Tempo';
        else if (qVeh.includes('tempo') || qVeh.includes('lcv') || qVeh.includes('12')) nextVehId = 'Tempo Traveller';
        else if (qVeh.includes('innova') || qVeh.includes('crysta')) nextVehId = 'Innova Crysta';
        else if (qVeh.includes('ertiga') || qVeh.includes('suv')) nextVehId = 'Maruti Ertiga';
        else if (qVeh.includes('car') || qVeh.includes('sedan') || qVeh.includes('dzire')) nextVehId = 'Swift Dzire';
      }

      const nextVehObj = VEHICLE_OPTIONS.find((v) => v.id === nextVehId) || VEHICLE_OPTIONS[0];
      const nextLarge = nextVehObj.permitCat === 'tempo' || nextVehObj.permitCat === 'coach';
      const nextTripType = !nextLarge && (qTrip.includes('one') ? 'oneway' : qTrip.includes('24h') || qTrip.includes('round') ? 'round' : tripTypeRef.current);
      const nextDays = qTrip.includes('24h') ? 1 : (Number.isFinite(qDaysRaw) && qDaysRaw > 0 ? Math.min(30, qDaysRaw) : daysRef.current);
      const nextBoard = nextLarge ? 'commercial' : (qBoard.includes('priv') || qBoard.includes('white') ? 'private' : qBoard ? 'commercial' : boardTypeRef.current);

      if (qFrom) setOrigin(nextOrigin);
      if (qTo || qStopsParam) setStops(nextStops);
      if (qVeh) setSelectedVehicleId(nextVehId);
      setTripType(nextTripType);
      setDays(nextDays);
      setBoardType(nextBoard);

      if (String(nextOrigin || '').trim() && parsedStops.length > 0) {
        runLookup({
          qOrigin: nextOrigin,
          qOriginCoords: null,
          qStops: nextStops,
          qTripType: nextTripType,
          qDays: nextDays,
          qVehicleId: nextVehId,
          qBoard: nextBoard,
          switchToResults: true,
        });
      }
      return;
    }
    if (
      initialViewMode === 'results' &&
      String(originRef.current || '').trim().length > 0 &&
      stopsRef.current.some((s) => String(s?.text || '').trim().length > 0)
    ) {
      runLookup();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep browser query params in sync when vehicle, days, or board changes without a new network fetch
  useEffect(() => {
    if (!syncUrl || !routeResult) return;
    const stopStrings =
      Array.isArray(routeResult.requestedStops) && routeResult.requestedStops.length > 0
        ? routeResult.requestedStops
        : stopsRef.current.map((s) => s.text.trim()).filter(Boolean);
    const originStr = routeResult.requestedOrigin || originRef.current;
    updateBrowserUrl(originStr, stopStrings, selectedVehicleId, effectiveTripType, days, effectiveBoardType);
  }, [syncUrl, routeResult, selectedVehicleId, effectiveTripType, days, effectiveBoardType, updateBrowserUrl]);

  const handleAddStop = () => {
    if (stops.length >= 5) return;
    const nextId = `stop-${stopIdCounter.current++}`;
    setStops((prev) => [...prev, { id: nextId, text: '', coords: null }]);
  };

  const handleRemoveStop = (id) => {
    if (stops.length <= 1) return;
    delete stopInputRefs.current[id];
    setStops((prev) => prev.filter((s) => s.id !== id));
  };

  const handleMoveStop = (idx, targetIdx) => {
    if (targetIdx < 0 || targetIdx >= stops.length) return;
    setStops((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleSwapEndpoints = () => {
    if (stops.length !== 1) return;
    const first = stops[0];
    const prevOrigin = origin;
    const prevCoords = originCoords;
    const nextOrigin = first.text;
    const nextStops = [{ ...first, text: prevOrigin, coords: prevCoords }];
    setOrigin(nextOrigin);
    setOriginCoords(first.coords);
    setStops(nextStops);
    if (
      String(nextOrigin || '').trim().length > 0 &&
      String(prevOrigin || '').trim().length > 0 &&
      (viewMode === 'results' || routeResult)
    ) {
      runLookup({
        qOrigin: nextOrigin,
        qOriginCoords: first.coords,
        qStops: nextStops,
        qTripType: effectiveTripType,
        switchToResults: viewMode === 'results',
      });
    }
  };

  const handleQuickRoute = (preset) => {
    const nextStops = preset.stops.map((t, idx) => ({ id: `stop-q-${stopIdCounter.current++}-${idx}`, text: t, coords: null }));
    setOrigin(preset.origin);
    setOriginCoords(null);
    setStops(nextStops);
    setDays(preset.days);
    runLookup({
      qOrigin: preset.origin,
      qOriginCoords: null,
      qStops: nextStops,
      qTripType: effectiveTripType,
      qDays: preset.days,
      switchToResults: true,
    });
  };

  const computed = (() => {
    if (!routeResult) return null;
    const legs = Array.isArray(routeResult.legs) ? routeResult.legs : [];
    const safeDays = effectiveTripType === 'oneway' ? 1 : Math.max(1, Number(days) || 1);

    const isApproxFallback = Boolean(routeResult?.isApproxFallback);
    const tollInfo = calculateMultiStopToll({
      legs,
      vehicleNameOrId: selectedVehicle.cabKey,
      days: safeDays,
      isApproxFallback,
    });

    const toll24hReturn = calculateMultiStopToll({ legs, vehicleNameOrId: selectedVehicle.cabKey, days: 1, isApproxFallback });
    const tollMultiDay = calculateMultiStopToll({ legs, vehicleNameOrId: selectedVehicle.cabKey, days: 2, isApproxFallback });

    const legOffsetsKm = [];
    let accKm = 0;
    for (const lg of legs) {
      legOffsetsKm.push(accKm);
      accKm += Number(lg?.km) || 0;
    }

    const enrichedPlazas = (tollInfo.plazaBreakdown || []).map((p) => ({
      ...p,
      kmFromStart:
        Number.isFinite(Number(p.approxKmInLeg)) && Number(p.approxKmInLeg) > 0
          ? (legOffsetsKm[Number(p.legIndex) || 0] || 0) + Number(p.approxKmInLeg)
          : null,
    }));

    const plazasByLeg = legs.map((lg, idx) => {
      const legItems = enrichedPlazas.filter((p) => Number(p.legIndex) === idx);
      const legTollSum = legItems.reduce((sum, p) => sum + (Number(p.applied ?? p.appliedToll) || 0), 0);
      return {
        legIndex: idx,
        fromShort: String(lg?.fromText || '').split(',')[0].trim() || `Stop ${idx}`,
        toShort: String(lg?.toText || '').split(',')[0].trim() || `Stop ${idx + 1}`,
        km: Number(lg?.km) || 0,
        legToll: legTollSum,
        plazas: legItems,
      };
    });

    const canCollapseReturn =
      effectiveTripType === 'round' &&
      safeDays > 1 &&
      plazasByLeg.length === 2 &&
      plazasByLeg[0].plazas.length > 0 &&
      plazasByLeg[0].plazas.length === plazasByLeg[1].plazas.length &&
      plazasByLeg[1].legToll === plazasByLeg[0].legToll;

    const cleanStopTexts = Array.isArray(routeResult.requestedStops) && routeResult.requestedStops.length > 0
      ? routeResult.requestedStops
      : stops.map((s) => s.text.trim()).filter(Boolean);
    const computedOriginText = routeResult.requestedOrigin || routeResult.origin?.text || origin;
    const allStates = Array.from(
      new Set([
        ...(Array.isArray(routeResult.crossesStates) ? routeResult.crossesStates : []),
        ...cleanStopTexts.map((st) => detectDestinationStateCode(st, tariffConfig)),
      ])
    ).filter((c) => c && c !== 'TN');

    const pyStopCount = cleanStopTexts.filter((st) => detectDestinationStateCode(st, tariffConfig) === 'PY').length;
    const permitOpts = { totalStops: cleanStopTexts.length, pyVisitDays: pyStopCount };
    const permitInfo = effectiveBoardType === 'private'
      ? { totalPermit: 0, items: [], stateCodeLabel: '' }
      : getMultiStatePermitBreakdown(allStates, selectedVehicle.permitCat, safeDays, tariffConfig, permitOpts);

    const vehicleRates = VEHICLE_OPTIONS.map((v) => {
      const vIsLarge = v.permitCat === 'tempo' || v.permitCat === 'coach';
      const vTollInfo = calculateMultiStopToll({
        legs,
        vehicleNameOrId: v.cabKey,
        days: safeDays,
        isApproxFallback,
      });
      const vBoard = vIsLarge ? 'commercial' : effectiveBoardType;
      const vPermitInfo =
        vBoard === 'private'
          ? { totalPermit: 0 }
          : getMultiStatePermitBreakdown(allStates, v.permitCat, safeDays, tariffConfig, permitOpts);
      const rawToll = Number(vTollInfo.exactToll) || 0;
      const requiresRoundTrip = vIsLarge && effectiveTripType === 'oneway';
      return {
        ...v,
        isLarge: vIsLarge,
        toll: requiresRoundTrip ? rawToll * 2 : rawToll,
        permit: Number(vPermitInfo.totalPermit) || 0,
        isPrivate: vBoard === 'private',
        requiresRoundTrip,
      };
    });

    const mapsUrl =
      routeResult.googleMapsUrl ||
      buildGoogleMapsMultiStopUrl(computedOriginText, cleanStopTexts.map((t) => ({ text: t })), effectiveTripType);

    const hrs = Math.floor((routeResult.totalDurationMinutes || 0) / 60);
    const mins = (routeResult.totalDurationMinutes || 0) % 60;
    const durationText = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

    const selectedCashEst = (tollInfo.plazaBreakdown || []).reduce((sum, x) => sum + (Number(x.single) || 0) * 2, 0);

    const originShort = computedOriginText.split(',')[0].trim();
    const destShortList = cleanStopTexts.map((t) => t.split(',')[0].trim());
    const sameDaySavings = Math.max(0, (Number(tollMultiDay.exactToll) || 0) - (Number(toll24hReturn.exactToll) || 0));

    return {
      computedOriginText,
      originShort,
      cleanStopTexts,
      destShortList,
      permitOpts,
      totalKm: routeResult.totalKm,
      durationText,
      legs,
      plazasByLeg,
      canCollapseReturn,
      tollInfo,
      toll24hReturn,
      tollMultiDay,
      sameDaySavings,
      selectedCashEst,
      vehicleRates,
      permitInfo,
      entryCheckpost: routeResult.entryCheckpost || null,
      mapsUrl,
      allStates,
    };
  })();

  const whatsappMessage = computed
    ? `Hi Kalidass Travels, I checked toll & permit for ${computed.computedOriginText} to ${computed.cleanStopTexts.join(' -> ')} (${computed.totalKm} km, ${effectiveTripType === 'round' ? `${days} Days Round Trip` : 'One-Way'}, ${selectedVehicle.short}). FASTag Toll: ₹${computed.tollInfo.exactToll}, State Permit: ₹${computed.permitInfo.totalPermit}. Please share cab/driver rates.`
    : '';

  return (
    <div
      ref={cardRootRef}
      className="w-full max-w-2xl mx-auto transition-all duration-200 bg-white dark:bg-m3-surface rounded-2xl shadow-xl border border-slate-200/90 dark:border-m3-outline-variant/60 ring-1 ring-black/5 overflow-hidden"
    >
      <style>{`
        @keyframes tollRateFlash {
          0% { background-color: rgba(37, 99, 235, 0.18); }
          100% { background-color: transparent; }
        }
        .toll-rate-flash {
          animation: tollRateFlash 700ms ease-out;
          border-radius: 0.375rem;
        }
        @media (prefers-reduced-motion: reduce) {
          .toll-rate-flash {
            animation: none;
          }
        }
      `}</style>

      {/* 1. BookingEngine-Aligned Form View (shown when viewMode === 'form') */}
      {viewMode === 'form' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runLookup({ switchToResults: true });
          }}
          className="w-full"
        >
          <div className="p-4 sm:p-6 space-y-4 bg-white dark:bg-m3-surface">
            {/* Centered Heading + Back to Results (when editing existing route) */}
            <div className="flex items-center justify-between gap-2 pb-0.5">
              {routeResult ? (
                <button
                  type="button"
                  onClick={() => setViewMode('results')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back to Results</span>
                </button>
              ) : (
                <span className="hidden sm:inline w-20" aria-hidden="true" />
              )}
              <h2 className="text-lg sm:text-xl font-bold font-heading text-m3-on-surface dark:text-white tracking-tight text-center flex-1">
                Calculate Route Toll &amp; State Permit
              </h2>
              {routeResult ? (
                <span className="hidden sm:inline w-20" aria-hidden="true" />
              ) : (
                <span className="hidden sm:inline w-20" aria-hidden="true" />
              )}
            </div>

            {/* 1. Route Inputs FIRST: Origin + Destination + Popular Chips */}
          <div className="space-y-3.5">
            {/* Starting City */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="tp-origin" className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300">
                  Pickup / Starting City
                </label>
                {stops.length === 1 && origin.trim().length > 0 && (stops[0]?.text || '').trim().length > 0 && (
                  <button
                    type="button"
                    onClick={handleSwapEndpoints}
                    title="Swap origin and destination"
                    className="inline-flex items-center gap-1 py-0.5 px-1.5 -mr-1 rounded-m3-sm text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-all cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Swap</span>
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  ref={originInputRef}
                  id="tp-origin"
                  type="text"
                  data-autocomplete-input="true"
                  autoComplete="off"
                  value={origin}
                  onChange={(e) => {
                    setOrigin(e.target.value);
                    setOriginCoords(null);
                  }}
                  placeholder="e.g. Chennai, Bangalore, Madurai"
                  className="w-full pl-3.5 pr-20 min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                  {origin && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrigin('');
                        setOriginCoords(null);
                        originInputRef.current?.focus();
                      }}
                      aria-label="Clear starting city"
                      className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                    >
                      ✕
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMapPickerState({ open: true, target: 'origin', initialAddress: origin })}
                    title="Choose on map"
                    aria-label="Choose starting city on map"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Destination / Multi-Stop Dashed Rail */}
            <div className="space-y-2">
              <div
                className={
                  stops.length > 1
                    ? 'pl-3 border-l-2 border-dashed border-blue-300/90 dark:border-blue-700/70 space-y-2.5'
                    : 'space-y-2'
                }
              >
                {stops.map((st, idx) => {
                  const stopNum = idx + 1;
                  const isFirst = idx === 0;
                  const isLast = idx === stops.length - 1;
                  return (
                    <div key={st.id}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor={`tp-${st.id}`}
                          className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300"
                        >
                          {stops.length > 1 && (
                            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                              {stopNum}
                            </span>
                          )}
                          <span>
                            {stops.length === 1
                              ? 'Destination'
                              : isFirst
                                ? 'Stop 1 (First Destination)'
                                : effectiveTripType === 'oneway' && isLast
                                  ? `Stop ${stopNum} (Final Drop)`
                                  : `Stop ${stopNum}`}
                          </span>
                        </label>

                        {stops.length === 1 && (
                          <button
                            type="button"
                            onClick={handleAddStop}
                            className="inline-flex items-center gap-1 py-0.5 px-1.5 -mr-1 rounded-m3-sm text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-95 transition-all cursor-pointer"
                          >
                            <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Add stop</span>
                          </button>
                        )}

                        {stops.length > 1 && (
                          <div className="flex items-center gap-0.5">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleMoveStop(idx, idx - 1)}
                                className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                aria-label={`Move Stop ${stopNum} up`}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isLast && (
                              <button
                                type="button"
                                onClick={() => handleMoveStop(idx, idx + 1)}
                                className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                aria-label={`Move Stop ${stopNum} down`}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveStop(st.id)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              aria-label={`Remove Stop ${stopNum}`}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="relative flex items-center">
                        <input
                          id={`tp-${st.id}`}
                          ref={(el) => {
                            if (el) stopInputRefs.current[st.id] = el;
                            else delete stopInputRefs.current[st.id];
                          }}
                          type="text"
                          data-autocomplete-input="true"
                          autoComplete="off"
                          value={st.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStops((prev) => prev.map((x) => (x.id === st.id ? { ...x, text: val, coords: null } : x)));
                          }}
                          placeholder={isFirst ? 'e.g. Madurai, Pondicherry, Tirupati, Bangalore' : `Add stop ${stopNum} city`}
                          className={`w-full pl-3.5 pr-20 ${
                            isFirst ? 'min-h-[48px] sm:min-h-[50px]' : 'min-h-[44px] sm:min-h-[46px]'
                          } text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white placeholder-slate-400 font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all`}
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                          {st.text && (
                            <button
                              type="button"
                              onClick={() => {
                                setStops((prev) => prev.map((x) => (x.id === st.id ? { ...x, text: '', coords: null } : x)));
                                stopInputRefs.current[st.id]?.focus();
                              }}
                              aria-label={`Clear Stop ${stopNum}`}
                              className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
                            >
                              ✕
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setMapPickerState({ open: true, target: { type: 'stop', id: st.id }, initialAddress: st.text })}
                            title="Choose on map"
                            aria-label={`Choose Stop ${stopNum} on map`}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <MapPin className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {stops.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    {stops.length < 5 ? (
                      <button
                        type="button"
                        onClick={handleAddStop}
                        className="group inline-flex items-center gap-2 py-1.5 px-1 -mx-1 rounded-m3-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-slate-400 text-slate-600 group-hover:border-blue-600 group-hover:text-blue-600 group-hover:bg-blue-50 transition-colors shrink-0">
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <span>Add another stop ({stops.length}/5)</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500">Maximum 5 stops reached</span>
                    )}
                    {effectiveTripType === 'round' && origin.trim() && (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Returns to {origin.split(',')[0]}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Single-Row Horizontal Scroll POPULAR: City Chips (No awkward 2-line wrap) */}
              <div className="flex items-center gap-2 pt-0.5">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                  Popular:
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5">
                  {QUICK_ROUTES.map((qr) => {
                    const isCitySelected = stops.some((s) =>
                      (s.text || '').toLowerCase().includes(qr.label.toLowerCase()) ||
                      (qr.label === 'Pondicherry' && (s.text || '').toLowerCase().includes('puducherry')) ||
                      (qr.label === 'Bangalore' && (s.text || '').toLowerCase().includes('bengaluru'))
                    );
                    return (
                      <button
                        key={qr.label}
                        type="button"
                        onClick={() => handleQuickRoute(qr)}
                        className={`shrink-0 min-h-[32px] px-2.5 py-1 text-[11px] sm:text-xs rounded-m3-full border transition-all duration-150 cursor-pointer active:scale-95 inline-flex items-center justify-center whitespace-nowrap ${
                          isCitySelected
                            ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100 font-semibold'
                            : 'bg-white dark:bg-m3-surface border-slate-300 dark:border-m3-outline-variant text-slate-700 dark:text-slate-300 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        {qr.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 2. M3 Filled Tonal Segmented Trip Toggle (Low-emphasis so Primary CTA stands alone) */}
          <div className="space-y-3 pt-0.5">
            <div
              className="grid grid-cols-2 w-full rounded-m3-full border border-slate-300 dark:border-m3-outline divide-x divide-slate-300 dark:divide-m3-outline overflow-hidden bg-white dark:bg-m3-surface min-h-[40px] select-none"
              role="tablist"
              aria-label="Trip Type"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTripType === 'round'}
                onClick={() => {
                  setTripType('round');
                  if (
                    effectiveTripType !== 'round' &&
                    routeResult &&
                    String(originRef.current || '').trim().length > 0 &&
                    stopsRef.current.some((s) => String(s?.text || '').trim().length > 0)
                  ) {
                    runLookup({ qTripType: 'round' });
                  }
                }}
                className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  effectiveTripType === 'round'
                    ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-100 font-semibold'
                    : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 font-medium'
                }`}
              >
                {effectiveTripType === 'round' && <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                <span>Round Trip</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTripType === 'oneway'}
                disabled={isLargeVehicle}
                onClick={() => {
                  setTripType('oneway');
                  if (
                    effectiveTripType !== 'oneway' &&
                    routeResult &&
                    String(originRef.current || '').trim().length > 0 &&
                    stopsRef.current.some((s) => String(s?.text || '').trim().length > 0)
                  ) {
                    runLookup({ qTripType: 'oneway' });
                  }
                }}
                title={isLargeVehicle ? 'Tempo / Mini Bus available Round Trip only' : 'One-Way journey'}
                className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                  effectiveTripType === 'oneway'
                    ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-100 font-semibold'
                    : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 font-medium'
                }`}
              >
                {effectiveTripType === 'oneway' && <Check className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                <span>One-Way</span>
              </button>
            </div>

            {/* 3. Compact 3-Class NHAI Vehicle Selector (M3 Tonal Pills — full 5-vehicle comparison & Days/Board shown on Results) */}
            <div>
              <div className="text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1.5">
                Vehicle Toll Class
              </div>
              <div
                className="grid grid-cols-3 gap-1.5"
                role="radiogroup"
                aria-label="Vehicle toll class"
              >
                {FORM_VEHICLE_CLASSES.map((vc) => {
                  const isSelected = vc.matchCats.includes(selectedVehicle.permitCat);
                  return (
                    <button
                      key={vc.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSelectedVehicleId(vc.id);
                        const nextLarge = vc.matchCats.includes('tempo') || vc.matchCats.includes('coach');
                        if (
                          nextLarge &&
                          effectiveTripType === 'oneway' &&
                          routeResult &&
                          String(originRef.current || '').trim().length > 0 &&
                          stopsRef.current.some((s) => String(s?.text || '').trim().length > 0)
                        ) {
                          runLookup({ qTripType: 'round', qVehicleId: vc.id });
                        }
                      }}
                      className={`min-h-[48px] px-2 py-2 rounded-m3-md border text-center transition-all cursor-pointer active:scale-[0.98] flex flex-col items-center justify-center leading-tight ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-400 dark:border-blue-600 text-blue-950 dark:text-blue-100 shadow-2xs'
                          : 'bg-white dark:bg-m3-surface border-slate-300 dark:border-m3-outline-variant text-slate-700 dark:text-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-bold">
                        {isSelected && <Check className="w-3 h-3 text-blue-700 dark:text-blue-300 shrink-0" aria-hidden="true" />}
                        <span>{vc.label}</span>
                      </span>
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                        {vc.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-2.5 rounded-m3-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-center gap-1.5 font-semibold"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Single High-Emphasis Primary CTA (M3 Hierarchy: only solid primary button on screen) */}
          <div className="pt-1 text-center space-y-1.5">
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[50px] sm:min-h-[52px] px-6 rounded-m3-full font-bold text-sm sm:text-base tracking-wide transition-all flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:opacity-70 text-white shadow-m3-1 hover:shadow-m3-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Calculating Route Toll &amp; Permit...</span>
                </>
              ) : (
                <span>Calculate Toll &amp; Permit</span>
              )}
            </button>
            <p className="text-[11px] text-m3-on-surface-variant dark:text-slate-400">
              NHAI FASTag plazas &amp; Parivahan border permits &bull; Adjust days &amp; vehicle next
            </p>
          </div>
        </div>
        </form>
      )}

      {/* 2. BookingEngine-Aligned Rate Summary View */}
      {viewMode === 'results' && !computed && (
        <div
          ref={resultsRootRef}
          className="bg-white dark:bg-m3-surface p-4 sm:p-6 space-y-3.5"
        >
          {loading ? (
            <div role="status" aria-live="polite" className="space-y-3.5 animate-pulse">
              <div className="h-20 rounded-m3-lg bg-slate-100 dark:bg-slate-800/70" />
              <div className="flex gap-2.5 overflow-hidden">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-20 w-52 shrink-0 rounded-m3-md bg-slate-100 dark:bg-slate-800/70" />
                ))}
              </div>
              <div className="h-56 rounded-m3-lg bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-12 rounded-m3-full bg-slate-100 dark:bg-slate-800/70" />
              <span className="sr-only">Calculating route toll and state permit...</span>
            </div>
          ) : (
            <div className="space-y-3 text-center py-4">
              <div role="alert" className="text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg || 'Unable to load route toll details right now.'}</span>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => runLookup({ switchToResults: true })}
                  className="px-4 py-2 rounded-m3-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className="px-4 py-2 rounded-m3-full border border-slate-300 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Edit Route
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {viewMode === 'results' && computed && (() => {
        const totalTollAndPermit = computed.tollInfo.exactToll + computed.permitInfo.totalPermit;
        const tollRuleLabel =
          effectiveTripType === 'oneway'
            ? 'One-Way'
            : days === 1
              ? '24h Return'
              : `${days}-Day Round`;
        const tripTagLabel =
          effectiveTripType === 'round'
            ? `Round Trip (${days} Day${days > 1 ? 's' : ''})`
            : 'One-Way';
        const multiPermitItems =
          Array.isArray(computed.permitInfo.items) && computed.permitInfo.items.length > 1
            ? computed.permitInfo.items
            : null;
        const singlePermitItem =
          Array.isArray(computed.permitInfo.items) && computed.permitInfo.items.length === 1
            ? computed.permitInfo.items[0]
            : null;
        const singlePermitBd = singlePermitItem?.breakdown || null;
        const singlePermitTaxModeLabel = singlePermitItem
          ? singlePermitItem.taxMode === 'DAYS'
            ? singlePermitItem.proratedNote
              ? `Est. ${singlePermitItem.multiplier}d of ${days}d Trip`
              : `Daily × ${singlePermitItem.multiplier} Day${singlePermitItem.multiplier > 1 ? 's' : ''}`
            : `${singlePermitItem.validityDays || 7}-Day Weekly Slab${singlePermitItem.multiplier > 1 ? ` × ${singlePermitItem.multiplier}` : ''}`
          : '';

        return (
          <div
            ref={resultsRootRef}
            id="toll-results-dashboard"
            className="bg-white dark:bg-m3-surface p-4 sm:p-6 space-y-3.5 animate-fadeIn transition-opacity duration-200 ease-out"
          >
            {/* Formatted Trip Summary Box with [ Edit ] Button + Inline Quick Controls */}
            <div className="p-3 rounded-m3-lg bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/70 dark:border-m3-outline-variant/50">
              <div className="flex items-start justify-between gap-2.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-start gap-1.5 text-xs sm:text-sm font-extrabold text-m3-on-surface dark:text-white min-w-0">
                    <Car className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="line-clamp-2 leading-snug">
                      {computed.originShort} ➔ {computed.destShortList.join(' ➔ ')}
                      {effectiveTripType === 'round' ? ` ➔ ${computed.originShort}` : ''}
                    </span>
                    {loading && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 shrink-0 mt-0.5" aria-label="Updating route" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-m3-on-surface-variant dark:text-gray-400 font-medium">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">~{computed.totalKm.toLocaleString('en-IN')} km</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>~{computed.durationText}</span>
                    </span>
                    {computed.mapsUrl && (
                      <>
                        <span>•</span>
                        <a
                          href={computed.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className="inline-flex items-center gap-1 min-h-[32px] px-3 py-1 text-xs font-bold text-blue-600 bg-white dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 rounded-m3-full hover:bg-blue-50 active:scale-95 transition-all cursor-pointer shrink-0 shadow-2xs"
                >
                  <Edit2 className="w-3 h-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </div>

              {/* Compact Inline Trip Controls */}
              <div className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/60 dark:border-m3-outline-variant/40 flex flex-wrap items-center gap-1.5">
                <div
                  className="inline-flex rounded-m3-full border border-slate-300 dark:border-m3-outline bg-white dark:bg-m3-surface p-0.5 text-[11px]"
                  role="group"
                  aria-label="Trip type"
                >
                  <button
                    type="button"
                    aria-pressed={effectiveTripType === 'round'}
                    onClick={() => {
                      if (effectiveTripType === 'round') return;
                      setTripType('round');
                      triggerRateFlash();
                      runLookup({ qTripType: 'round', switchToResults: true });
                    }}
                    className={`px-2 sm:px-2.5 py-0.5 rounded-m3-full transition-colors cursor-pointer ${
                      effectiveTripType === 'round'
                        ? 'bg-blue-600 text-white font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Round Trip
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveTripType === 'oneway'}
                    disabled={isLargeVehicle}
                    title={isLargeVehicle ? 'Tempo / Mini Bus available Round Trip only' : 'Switch to One-Way'}
                    onClick={() => {
                      if (effectiveTripType === 'oneway' || isLargeVehicle) return;
                      setTripType('oneway');
                      triggerRateFlash();
                      runLookup({ qTripType: 'oneway', switchToResults: true });
                    }}
                    className={`px-2 sm:px-2.5 py-0.5 rounded-m3-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      effectiveTripType === 'oneway'
                        ? 'bg-blue-600 text-white font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 font-medium'
                    }`}
                  >
                    One-Way
                  </button>
                </div>

                {effectiveTripType === 'round' && (
                  <div className="inline-flex items-center rounded-m3-full border border-slate-300 dark:border-m3-outline bg-white dark:bg-m3-surface px-0.5 py-0.5 text-[11px]">
                    <button
                      type="button"
                      aria-label="Decrease trip days"
                      onClick={() => {
                        const nextDays = Math.max(1, days - 1);
                        if (nextDays === days) return;
                        setDays(nextDays);
                        triggerRateFlash();
                      }}
                      className="w-5 h-5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-1.5 font-bold text-slate-800 dark:text-white tabular-nums whitespace-nowrap">
                      {days}d
                    </span>
                    <button
                      type="button"
                      aria-label="Increase trip days"
                      onClick={() => {
                        const nextDays = Math.min(30, days + 1);
                        if (nextDays === days) return;
                        setDays(nextDays);
                        triggerRateFlash();
                      }}
                      className="w-5 h-5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <div
                  className="inline-flex rounded-m3-full border border-slate-300 dark:border-m3-outline bg-white dark:bg-m3-surface p-0.5 text-[11px]"
                  role="group"
                  aria-label="Vehicle registration type"
                >
                  <button
                    type="button"
                    aria-pressed={effectiveBoardType === 'private'}
                    onClick={() => {
                      if (effectiveBoardType === 'private') return;
                      if (isLargeVehicle) {
                        setSelectedVehicleId('Swift Dzire');
                      }
                      setBoardType('private');
                      triggerRateFlash();
                    }}
                    className={`px-2 sm:px-2.5 py-0.5 rounded-m3-full transition-colors cursor-pointer ${
                      effectiveBoardType === 'private'
                        ? 'bg-emerald-600 text-white font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Own Car
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveBoardType === 'commercial'}
                    onClick={() => {
                      if (effectiveBoardType === 'commercial') return;
                      setBoardType('commercial');
                      triggerRateFlash();
                    }}
                    className={`px-2 sm:px-2.5 py-0.5 rounded-m3-full transition-colors cursor-pointer ${
                      effectiveBoardType === 'commercial'
                        ? 'bg-blue-600 text-white font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Taxi / Tempo
                  </button>
                </div>
              </div>
            </div>

            {/* STEP 1: Horizontal Vehicle Switcher (Exact BookingEngine Outstation Layout) */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant dark:text-gray-400 uppercase tracking-wider mb-2">
                <span className="flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  <span>Select Vehicle:</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-normal text-slate-400 hidden sm:inline">
                    Tap or swipe to switch vehicle
                  </span>
                  <div className="hidden sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => resultsVehicleScrollerRef.current?.scrollBy({ left: -200, behavior: 'smooth' })}
                      aria-label="Scroll left"
                      title="Scroll left"
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 hover:border-blue-500 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 bg-white dark:bg-m3-surface shadow-xs active:scale-90 active:bg-blue-100 dark:active:bg-blue-900/60 transition-all cursor-pointer touch-manipulation select-none"
                    >
                      <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => resultsVehicleScrollerRef.current?.scrollBy({ left: 200, behavior: 'smooth' })}
                      aria-label="Scroll right"
                      title="Scroll right"
                      className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 hover:border-blue-500 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 bg-white dark:bg-m3-surface shadow-xs active:scale-90 active:bg-blue-100 dark:active:bg-blue-900/60 transition-all cursor-pointer touch-manipulation select-none"
                    >
                      <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              </div>

              <div
                ref={resultsVehicleScrollerRef}
                role="radiogroup"
                aria-label="Select vehicle class"
                className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 scroll-smooth snap-x snap-mandatory"
              >
                {computed.vehicleRates.map((vr) => {
                  const isSelected = selectedVehicleId === vr.id;
                  return (
                    <button
                      key={vr.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={(e) => {
                        e.currentTarget.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                          inline: 'nearest',
                        });
                        if (vr.id === selectedVehicleId) return;
                        setSelectedVehicleId(vr.id);
                        triggerRateFlash();
                        if (vr.requiresRoundTrip) {
                          setTripType('round');
                          runLookup({ qTripType: 'round', qVehicleId: vr.id, switchToResults: true });
                        }
                      }}
                      className={`group relative flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-2 rounded-m3-md border shrink-0 snap-start transition-all cursor-pointer min-h-[72px] sm:min-h-[82px] active:scale-95 ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/60 shadow-m3-0 ring-1 ring-blue-600/30'
                          : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/50 bg-white dark:bg-m3-surface hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <img
                        src={vr.image}
                        alt={vr.short}
                        className="w-20 sm:w-24 h-12 sm:h-14 object-contain shrink-0 transition-transform group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="flex flex-col justify-center gap-0.5 text-left leading-tight pr-2">
                        <div className={`text-xs sm:text-[13px] font-bold whitespace-nowrap ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-800 dark:text-gray-200'}`}>
                          {vr.short}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                          {vr.seatsText}
                        </div>
                        <div className="text-[11px] sm:text-xs font-bold font-mono text-[#111827] dark:text-white whitespace-nowrap tabular-nums">
                          ₹{vr.toll.toLocaleString('en-IN')}
                          {vr.permit > 0 && (
                            <span className="font-sans font-medium text-slate-500 dark:text-slate-400">
                              {' '}+ ₹{vr.permit.toLocaleString('en-IN')} permit
                            </span>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Mobile Swipe Hint (RULES.md §18) */}
              <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-m3-on-surface-variant md:hidden mt-1">
                <span>👉 Swipe horizontally to compare vehicles</span>
              </div>
            </div>

            {/* STEP 2: Receipt-Style Itemized Breakdown Card (Exact BookingEngine Receipt Layout) */}
            <div className="p-3.5 rounded-m3-lg border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 space-y-2 bg-white dark:bg-m3-surface-container-low shadow-m3-0">
              <div className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-gray-300">
                {/* 2A. FASTag Toll Row (Expanded by Default, Collapsible with ▲/▼) */}
                {computed.tollInfo.plazaCount > 0 ? (
                  <div className="py-0.5">
                    <button
                      type="button"
                      onClick={() => setShowTollBreakdown((prev) => !prev)}
                      aria-expanded={showTollBreakdown}
                      className="w-full flex justify-between items-center text-left group cursor-pointer rounded hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors"
                      title="Click to show or hide plaza-by-plaza toll breakdown"
                    >
                      <span className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-4 decoration-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                        <span>
                          FASTag Tolls ({computed.tollInfo.plazaCount} {computed.tollInfo.plazaCount === 1 ? 'Crossing' : 'Crossings'} • {tollRuleLabel})
                        </span>
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                          {showTollBreakdown ? '▲' : '▼'}
                        </span>
                      </span>
                      <span
                        key={`rcpt-toll-${updateFlashKey}`}
                        className="toll-rate-flash font-bold text-[#111827] dark:text-white font-mono tabular-nums whitespace-nowrap"
                      >
                        ₹{computed.tollInfo.exactToll.toLocaleString('en-IN')}
                      </span>
                    </button>

                    {showTollBreakdown && (
                      <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                          <span>{selectedVehicle.short} ({selectedVehicle.nhaiClass || 'NHAI Class'})</span>
                          <span>{computed.tollInfo.plazaCount} Crossings</span>
                        </div>

                        {computed.plazasByLeg.map((leg, legIdx) => {
                          const collapseThisReturn = computed.canCollapseReturn && legIdx === 1 && !expandReturnGates;
                          const legTitle =
                            legIdx === 0 && effectiveTripType === 'round'
                              ? 'Outbound'
                              : legIdx === 1 && effectiveTripType === 'round' && computed.plazasByLeg.length === 2
                                ? 'Return'
                                : `Leg ${legIdx + 1}`;
                          return (
                            <div
                              key={`leg-${leg.legIndex}`}
                              className="border-t border-blue-200/60 dark:border-slate-700/60 pt-1.5 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                                <span className="truncate">
                                  {legTitle}: {leg.fromShort} ➔ {leg.toShort}
                                </span>
                                <span
                                  key={`leg-sum-${leg.legIndex}-${updateFlashKey}`}
                                  className="toll-rate-flash font-mono text-blue-700 dark:text-blue-300 shrink-0 tabular-nums"
                                >
                                  {leg.plazas.length > 0 ? `₹${leg.legToll.toLocaleString('en-IN')}` : '₹0 (No NHAI Plaza)'}
                                </span>
                              </div>

                              {collapseThisReturn ? (
                                <div className="flex flex-wrap items-center justify-between gap-1.5 pl-2 text-[10.5px] text-slate-600 dark:text-slate-300">
                                  <span>
                                    Same {leg.plazas.length} plazas returning (&gt;24h full toll)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandReturnGates(true)}
                                    className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                  >
                                    <span>Show return gates</span>
                                    <ChevronDown className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  {computed.canCollapseReturn && legIdx === 1 && (
                                    <div className="flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() => setExpandReturnGates(false)}
                                        className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                      >
                                        <span>Collapse return gates</span>
                                        <ChevronUp className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                  <ol className="space-y-1">
                                    {leg.plazas.map((p, idx) => {
                                      const appliedAmt = Number(p.applied ?? p.appliedToll) || 0;
                                      const singleAmt = Number(p.single) || appliedAmt;
                                      const is24hDisc =
                                        Boolean(p.is24hDiscounted) ||
                                        (singleAmt > 0 && appliedAmt > 0 && appliedAmt < singleAmt);
                                      const seqNo =
                                        computed.plazasByLeg
                                          .slice(0, legIdx)
                                          .reduce((sum, prevL) => sum + prevL.plazas.length, 0) +
                                        idx +
                                        1;

                                      return (
                                        <li
                                          key={p.id || `${p.plazaId || idx}-${idx}`}
                                          className="flex items-start justify-between gap-2 pl-2 text-[10.5px] leading-snug"
                                        >
                                          <div className="min-w-0">
                                            <span className="font-medium text-slate-800 dark:text-slate-100">
                                              {seqNo}. {p.name}
                                            </span>
                                            {p.highway && (
                                              <span className="text-slate-500 dark:text-slate-400">
                                                {' '}({p.highway})
                                              </span>
                                            )}
                                          </div>
                                          <span className="font-semibold font-mono text-slate-900 dark:text-slate-100 shrink-0 tabular-nums">
                                            <span key={`plaza-${seqNo}-${updateFlashKey}`} className="toll-rate-flash">
                                              ₹{appliedAmt.toLocaleString('en-IN')}
                                            </span>
                                            {is24hDisc && (
                                              <span className="ml-1 font-sans text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                                (24h)
                                              </span>
                                            )}
                                          </span>
                                        </li>
                                      );
                                    })}
                                  </ol>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex justify-between items-center py-0.5">
                    <span>FASTag Tolls (0 NHAI Plazas)</span>
                    <span className="font-bold text-[#111827] dark:text-white font-mono">₹0</span>
                  </div>
                )}

                {/* 2B. State Entry Tax / Permit Row (Strictly Additive Receipt) */}
                {effectiveBoardType === 'private' ? (
                  <div className="flex justify-between items-center py-0.5">
                    <span>State Entry Tax (Own Car)</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">₹0</span>
                  </div>
                ) : computed.permitInfo.totalPermit > 0 ? (
                  <div className="py-0.5">
                    <button
                      type="button"
                      onClick={() => setShowPermitBreakdown((prev) => !prev)}
                      aria-expanded={showPermitBreakdown}
                      className="w-full flex justify-between items-center text-left group cursor-pointer rounded hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors"
                      title="Click to see why this state border tax rate applies"
                    >
                      <span className="inline-flex items-center gap-1.5 underline decoration-dotted underline-offset-4 decoration-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                        <span>State Entry Tax ({computed.permitInfo.stateCodeLabel})</span>
                        <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                          Why? {showPermitBreakdown ? '▲' : '▼'}
                        </span>
                      </span>
                      <span
                        key={`rcpt-perm-${updateFlashKey}`}
                        className="toll-rate-flash font-bold text-[#111827] dark:text-white font-mono tabular-nums whitespace-nowrap"
                      >
                        ₹{computed.permitInfo.totalPermit.toLocaleString('en-IN')}
                      </span>
                    </button>

                    {showPermitBreakdown && (multiPermitItems || singlePermitItem) && (
                      <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] space-y-1">
                        {multiPermitItems ? (
                          <>
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                              <span>Multi-State Parivahan Permits</span>
                              <span>{multiPermitItems.length} States</span>
                            </div>
                            <div className="space-y-1 border-t border-blue-200/50 dark:border-slate-700/60 pt-1 text-slate-700 dark:text-slate-200">
                              {multiPermitItems.map((st) => (
                                <div key={st.stateCode} className="space-y-0.5">
                                  <div className="flex justify-between items-center">
                                    <span>
                                      {st.stateName} ({st.stateCode}) • {st.taxMode === 'DAYS' ? `${st.multiplier}d` : `${st.validityDays}d slab`}
                                    </span>
                                    <span className="font-bold font-mono">₹{st.statePermit?.toLocaleString('en-IN')}</span>
                                  </div>
                                  {st.proratedNote && (
                                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400">{st.proratedNote}</div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                              <span>{singlePermitBd?.verified ? 'Verified Parivahan CheckPost' : 'Parivahan CheckPost Estimate'}</span>
                              <span>{singlePermitTaxModeLabel}</span>
                            </div>
                            {singlePermitBd ? (
                              <div className="space-y-0.5 border-t border-blue-200/50 dark:border-slate-700/60 pt-1 text-slate-700 dark:text-slate-200">
                                <div className="flex justify-between"><span>MV Tax</span><span className="font-mono">₹{singlePermitBd.mvTax}</span></div>
                                {singlePermitBd.serviceCharge > 0 && (
                                  <div className="flex justify-between"><span>Service / User Charge</span><span className="font-mono">₹{singlePermitBd.serviceCharge}</span></div>
                                )}
                                {singlePermitBd.permitFee > 0 && (
                                  <div className="flex justify-between"><span>{singlePermitBd.permitLabel || 'Permit Fee'}</span><span className="font-mono">₹{singlePermitBd.permitFee}</span></div>
                                )}
                                {singlePermitBd.otherTax > 0 && (
                                  <div className="flex justify-between"><span>{singlePermitBd.otherLabel || 'Cess / Token Fee'}</span><span className="font-mono">₹{singlePermitBd.otherTax}</span></div>
                                )}
                                {singlePermitItem.multiplier > 1 && (
                                  <div className="flex justify-between font-semibold border-t border-blue-200/50 dark:border-slate-700/60 pt-0.5">
                                    <span>₹{singlePermitItem.unitRate} × {singlePermitItem.multiplier} {singlePermitItem.taxMode === 'DAYS' ? 'days' : 'slabs'}</span>
                                    <span className="font-mono">₹{singlePermitItem.statePermit}</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-blue-200/50 dark:border-slate-700/60 pt-1">
                                {singlePermitItem.proratedNote || singlePermitItem.statutoryBasis || singlePermitItem.authority}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-slate-400">
                    <span>State Entry Tax (Same State)</span>
                    <span className="font-semibold font-mono">₹0</span>
                  </div>
                )}

                {/* 2C. Solid Total Line (Strictly Additive: FASTag Toll + State Permit) */}
                <div className="pt-2.5 border-t border-m3-outline-variant/80 dark:border-m3-outline-variant/60 flex justify-between items-baseline">
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                      Estimated Total
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-gray-400">
                      {computed.permitInfo.totalPermit > 0 ? 'FASTag Toll + State Permit' : 'FASTag Toll Only'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span
                      key={`rcpt-total-${updateFlashKey}`}
                      className="toll-rate-flash text-lg sm:text-2xl font-black text-[#111827] dark:text-white font-heading block tabular-nums"
                    >
                      ₹{totalTollAndPermit.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Single Calm 1-Line Tip Below Total (Not in Price Column) */}
                {computed.tollInfo.plazaCount > 0 && (
                  <div className="pt-1.5 border-t border-dashed border-m3-outline-variant/60 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {effectiveTripType === 'round' ? (
                      days === 1 ? (
                        <>
                          Returning after 24h: <strong className="text-slate-700 dark:text-slate-200">₹{computed.tollMultiDay.exactToll.toLocaleString('en-IN')}</strong> toll &bull; Without FASTag: <strong className="text-slate-700 dark:text-slate-200">₹{computed.selectedCashEst.toLocaleString('en-IN')}</strong> cash
                        </>
                      ) : (
                        <>
                          Return within 24h: <strong className="text-emerald-700 dark:text-emerald-400">₹{computed.toll24hReturn.exactToll.toLocaleString('en-IN')}</strong>{computed.sameDaySavings > 0 ? ` (save ₹${computed.sameDaySavings.toLocaleString('en-IN')})` : ''} &bull; Without FASTag: <strong className="text-slate-700 dark:text-slate-200">₹{computed.selectedCashEst.toLocaleString('en-IN')}</strong> cash
                        </>
                      )
                    ) : (
                      <>
                        Without FASTag: <strong className="text-slate-700 dark:text-slate-200">₹{computed.selectedCashEst.toLocaleString('en-IN')}</strong> cash (2× single toll)
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* STEP 3: Primary WhatsApp CTA + Cab Tariff Link + Single Call Fallback */}
            <div className="pt-0.5 space-y-2">
              <WhatsAppButton
                href={buildWhatsAppUrl(whatsappMessage)}
                variant="filled"
                size="lg"
                className="w-full"
                text="Get Cab Quote on WhatsApp"
              />

              <a
                href={`/calculator/?pickup=${encodeURIComponent(origin)}&dest=${encodeURIComponent(stops[0]?.text || '')}&days=${days}&vehicle=${encodeURIComponent(selectedVehicle.cabKey)}`}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-m3-full bg-white dark:bg-m3-surface hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs sm:text-sm font-bold text-blue-600 dark:text-blue-400 transition-colors"
              >
                <span>Check Full Cab Tariff</span>
              </a>

              <div className="text-center pt-0.5">
                <a
                  href={`tel:${WHATSAPP_CONFIG.phone}`}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 transition-colors py-1 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>Need help? Call +91 89395 39211</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Map Pinpoint LocationPicker */}
      <LocationPicker
        isOpen={mapPickerState.open}
        onClose={() => setMapPickerState((prev) => ({ ...prev, open: false }))}
        onConfirm={(pickedAddr, pickedCoords) => {
          const clean = pickedAddr ? pickedAddr.trim() : '';
          const target = mapPickerState.target;
          if (clean) {
            if (target === 'origin') {
              setOrigin(clean);
              setOriginCoords(pickedCoords || null);
              if (stopsRef.current.some((s) => String(s?.text || '').trim().length > 0)) {
                runLookup({
                  qOrigin: clean,
                  qOriginCoords: pickedCoords || null,
                  qStops: stopsRef.current,
                  qTripType: effectiveTripType,
                  switchToResults: true,
                });
              }
            } else if (target && typeof target === 'object' && target.type === 'stop') {
              const nextStops = stopsRef.current.map((s) =>
                s.id === target.id ? { ...s, text: clean, coords: pickedCoords || null } : s
              );
              setStops(nextStops);
              if (String(originRef.current || '').trim().length > 0) {
                runLookup({
                  qOrigin: originRef.current,
                  qOriginCoords: originCoordsRef.current,
                  qStops: nextStops,
                  qTripType: effectiveTripType,
                  switchToResults: true,
                });
              }
            }
          }
          setMapPickerState({ open: false, target: null, initialAddress: '' });
        }}
        type={mapPickerState.target === 'origin' ? 'pickup' : 'drop'}
        initialAddress={mapPickerState.initialAddress}
      />
    </div>
  );
}
