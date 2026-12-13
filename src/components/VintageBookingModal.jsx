import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  Car,
  Calendar,
  MapPin,
  Phone,
  CheckCircle2,
  ShieldCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  Loader2,
  Plus,
  Edit2,
} from 'lucide-react';
import WhatsAppButton from './react/WhatsAppButton.jsx';
import LocationPicker from './LocationPicker.jsx';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { resolveCurrentLocation } from '../utils/currentLocationHelper';
import { formatPickedPlaceName } from '../utils/placeFormatter';
import { WHATSAPP_CONFIG, buildWhatsAppUrl } from '../utils/whatsapp';
import { VINTAGE_EVENT_FLEET, VINTAGE_BOOKING_TERMS } from '../data/vintageFleet.js';

const CHENNAI_LOCAL_KEYWORDS = [
  'chennai', 'pallavaram', 'tambaram', 'chromepet', 'guindy', 'velachery',
  't. nagar', 't nagar', 'anna nagar', 'adyar', 'ambattur', 'avadi',
  'porur', 'koyambedu', 'central', 'egmore', 'madhavaram', 'meenambakkam',
  'sholinganallur', 'thoraipakkam', 'perungudi', 'alandur', 'poonamallee',
  'besant nagar', 'mylapore', 'nandanam', 'nungambakkam', 'vadapalani',
  'kodambakkam', 'saidapet', 'triplicane', 'royapettah', 'kilpauk',
  'choolaimedu', 'ashok nagar', 'kk nagar', 'k.k. nagar', 'valasaravakkam',
  'manapakkam', 'virugambakkam', 'mugalivakkam', 'ramapuram', 'madipakkam',
  'medavakkam', 'nanmangalam', 'keelkattalai', 'kovilambakkam', 'perungalathur',
  'vandalur', 'red hills', 'redhills', 'puzhal', 'kolathur', 'villivakkam',
  'ayanavaram', 'perambur', 'tondiarpet', 'washermanpet', 'royapuram',
  'alwarpet', 'santhome', 'san thome', 'ra puram', 'teynampet',
  'gopalapuram', 'chetpet', 'aminjikarai', 'shenoy nagar', 'arumbakkam',
  'mogappair', 'thiruvanmiyur', 'kottivakkam', 'palavakkam', 'neelankarai',
  'injambakkam', 'ecr', 'east coast road', 'omr', 'hyatt', 'itc grand chola',
  'leela palace', 'taj', 'radisson', 'westin', 'hilton', 'feathers',
];

function getNowIsoString() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function isValidIsoDateTime(str) {
  if (!str || typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str.trim())) return false;
  const d = new Date(str);
  return !Number.isNaN(d.getTime());
}

function buildDefaultWindow(duration) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const datePart = `${yyyy}-${mm}-${dd}`;
  if (duration === '12h') {
    return { start: `${datePart}T09:00`, end: `${datePart}T21:00` };
  }
  if (duration === '8h') {
    return { start: `${datePart}T08:00`, end: `${datePart}T16:00` };
  }
  return { start: `${datePart}T08:00`, end: `${datePart}T14:00` };
}

function formatCompactDateTime(isoStr) {
  if (!isValidIsoDateTime(isoStr)) return '';
  const d = new Date(isoStr);
  const day = String(d.getDate()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[d.getMonth()];
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const hr12 = hours % 12 || 12;
  return `${day} ${month}, ${String(hr12).padStart(2, '0')}:${minutes} ${ampm}`;
}

function computeScheduleMetrics(startIso, endIso) {
  if (!isValidIsoDateTime(startIso) || !isValidIsoDateTime(endIso)) {
    return { valid: false, totalHours: 0, perDayHours: 0, days: 1 };
  }
  const s = new Date(startIso);
  const e = new Date(endIso);
  const diffMs = e.getTime() - s.getTime();
  if (diffMs <= 0) {
    return { valid: false, totalHours: 0, perDayHours: 0, days: 1 };
  }
  const totalHours = diffMs / 3600000;
  const sDay = new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const eDay = new Date(e.getFullYear(), e.getMonth(), e.getDate());
  const daySpan = Math.round((eDay.getTime() - sDay.getTime()) / 86400000);

  if (daySpan === 0 || (daySpan === 1 && totalHours <= 16)) {
    return { valid: true, totalHours, perDayHours: totalHours, days: 1 };
  }

  const days = Math.max(2, daySpan + 1);
  const sMins = s.getHours() * 60 + s.getMinutes();
  const eMins = e.getHours() * 60 + e.getMinutes();
  const dailyHours = eMins > sMins ? (eMins - sMins) / 60 : 8;
  return { valid: true, totalHours, perDayHours: dailyHours, days };
}

function formatHoursBadge(hours) {
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded} ${rounded === 1 ? 'Hr' : 'Hrs'}`;
}

function looksOutstation(locations) {
  const text = locations.filter(Boolean).join(' ').toLowerCase();
  if (!text.trim()) return false;
  const outstationHints = [
    'mahabalipuram', 'mamallapuram', 'pondicherry', 'puducherry', 'kanchipuram',
    'vellore', 'tirupati', 'bangalore', 'bengaluru', 'chengalpattu', 'kalpakkam',
    'sriperumbudur', 'oragadam', 'marakkanam', 'auroville', 'yelagiri', 'trichy',
  ];
  if (outstationHints.some((kw) => text.includes(kw))) return true;
  if (CHENNAI_LOCAL_KEYWORDS.some((kw) => text.includes(kw))) return false;
  return false;
}

function computeVehicleShiftCost(car, slab, extraHours) {
  const base = slab === '8h' ? car.base8hPrice : car.base6hPrice;
  const extraCost = extraHours > 0 ? extraHours * car.extraHourRate : 0;
  return {
    base,
    extraCost,
    perDayTotal: base + extraCost,
  };
}

function PlaceAutocompleteInput({
  id,
  value,
  onChange,
  placeholder,
  required = false,
  hasError = false,
  showLocateMe = false,
  onOpenMapPicker,
  mapsReady,
  dismissPlacesDropdown,
  inputRefCallback,
  ariaLabel,
}) {
  const localRef = useRef(null);
  const attachedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [locating, setLocating] = useState(false);

  const setRefs = (el) => {
    localRef.current = el;
    if (inputRefCallback) inputRefCallback(el);
  };

  const attachAutocomplete = useCallback(() => {
    const el = localRef.current;
    if (!el || attachedRef.current) return;
    if (!window.google?.maps?.places?.Autocomplete) return;

    try {
      const chennaiBounds = window.google.maps.LatLngBounds
        ? new window.google.maps.LatLngBounds(
            { lat: 12.6, lng: 79.9 },
            { lat: 13.35, lng: 80.35 }
          )
        : undefined;

      const ac = new window.google.maps.places.Autocomplete(el, {
        componentRestrictions: { country: 'in' },
        bounds: chennaiBounds,
        fields: ['name', 'formatted_address', 'address_components', 'geometry'],
      });

      ac.addListener('place_changed', () => {
        const place = ac.getPlace();
        const addr = formatPickedPlaceName(place) || place?.formatted_address || el.value;
        if (addr) onChangeRef.current(addr);
        try {
          el.blur();
        } catch (_) {}
      });

      el.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement !== el) dismissPlacesDropdown();
        }, 220);
      });

      attachedRef.current = true;
    } catch (_) {}
  }, [dismissPlacesDropdown]);

  useEffect(() => {
    if (mapsReady) {
      const t = setTimeout(attachAutocomplete, 40);
      return () => clearTimeout(t);
    }
  }, [mapsReady, attachAutocomplete]);

  const handleFocus = () => {
    if (window.google?.maps?.places?.Autocomplete) {
      attachAutocomplete();
    } else {
      loadGoogleMaps()
        .then(() => attachAutocomplete())
        .catch(() => {});
    }
  };

  const handleLocateMe = async () => {
    if (locating) return;
    setLocating(true);
    dismissPlacesDropdown();
    try {
      const { address } = await resolveCurrentLocation();
      if (address) onChangeRef.current(address);
    } catch (_) {
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="relative flex items-center">
      <input
        id={id}
        ref={setRefs}
        type="text"
        data-autocomplete-input="true"
        autoComplete="off"
        required={required}
        aria-label={ariaLabel}
        aria-invalid={hasError || undefined}
        value={value}
        onFocus={handleFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full pl-3.5 ${showLocateMe ? 'pr-28' : 'pr-20'} min-h-[48px] sm:min-h-[50px] text-xs sm:text-sm border rounded-m3-sm font-medium transition-all ${
          hasError
            ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40 dark:bg-red-950/30 focus:border-red-600 text-m3-on-surface'
            : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60 focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface bg-m3-surface-container-low dark:bg-m3-surface-container-low text-m3-on-surface dark:text-white placeholder-slate-400'
        }`}
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
        {value && (
          <button
            type="button"
            onClick={() => {
              dismissPlacesDropdown();
              onChange('');
              localRef.current?.focus();
            }}
            aria-label="Clear location"
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white active:scale-90 transition-transform cursor-pointer text-xs"
          >
            ✕
          </button>
        )}
        {showLocateMe && (
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            aria-label="Use current location"
            title="Use current location"
            className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onOpenMapPicker}
          title="Choose on map"
          aria-label="Choose location on map"
          className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <MapPin className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default function VintageBookingModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState('form'); // 'form' | 'results'
  const [mapsReady, setMapsReady] = useState(false);

  // Vehicle & Slab
  const [carId, setCarId] = useState(VINTAGE_EVENT_FLEET[0].id);
  const [manualSlabOverride, setManualSlabOverride] = useState(null);

  // Route & Stops
  const [routeMode, setRouteMode] = useState('single'); // 'single' | 'route'
  const [pickup, setPickup] = useState('');
  const [stops, setStops] = useState(['']);
  const [returnToPickup, setReturnToPickup] = useState(true);
  const [drop, setDrop] = useState('');

  // Date & Time (BookingEngine.jsx kt-datetime-input pair)
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');

  // Optional Details (Step 2 Progressive Disclosure)
  const [needGst, setNeedGst] = useState(false);
  const [companyGstin, setCompanyGstin] = useState('');
  const [needDecor, setNeedDecor] = useState(false);
  const [addConvoy, setAddConvoy] = useState(false);
  const [convoyCarId, setConvoyCarId] = useState('crew-guest-convoy');
  const [convoyQty, setConvoyQty] = useState(1);
  const [tripNote, setTripNote] = useState('');

  // Validation & Map Picker
  const [validationError, setValidationError] = useState('');
  const [invalidFieldKey, setInvalidFieldKey] = useState('');
  const [mapPickerTarget, setMapPickerTarget] = useState(null);

  const inputRefs = useRef({});
  const vehicleScrollerRef = useRef(null);
  const scrollerBodyRef = useRef(null);

  const setFieldRef = useCallback((key) => (el) => {
    inputRefs.current[key] = el;
  }, []);

  const dismissPlacesDropdown = useCallback(() => {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.pac-container').forEach((pac) => {
      pac.style.display = 'none';
    });
  }, []);

  useEffect(() => {
    const onOpen = (e) => {
      const detail = e?.detail || {};
      if (detail.carId) setCarId(detail.carId);

      const dur = detail.duration === '12h' ? '12h' : detail.duration === '8h' ? '8h' : '6h';
      const win = buildDefaultWindow(dur);
      setStartDateTime((prev) => prev || win.start);
      setEndDateTime((prev) => {
        if (dur === '12h' || dur === '8h' || !prev) return win.end;
        return prev;
      });
      if (dur === '12h') {
        setStartDateTime(win.start);
        setEndDateTime(win.end);
        setManualSlabOverride(null);
      } else if (dur === '8h') {
        setStartDateTime(win.start);
        setEndDateTime(win.end);
        setManualSlabOverride('8h');
      } else {
        setManualSlabOverride('6h');
      }

      setValidationError('');
      setInvalidFieldKey('');
      setViewMode('form');
      setIsOpen(true);
    };

    window.addEventListener('kt:open-vintage-booking', onOpen);
    return () => window.removeEventListener('kt:open-vintage-booking', onOpen);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      dismissPlacesDropdown();
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let cancelled = false;
    if (window.google?.maps?.places?.Autocomplete) {
      setMapsReady(true);
    } else {
      loadGoogleMaps()
        .then(() => {
          if (!cancelled) setMapsReady(true);
        })
        .catch(() => {});
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !mapPickerTarget) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      dismissPlacesDropdown();
    };
  }, [isOpen, mapPickerTarget, dismissPlacesDropdown]);

  const minDateTime = typeof window !== 'undefined' ? getNowIsoString() : '';
  const scheduleMetrics = useMemo(
    () => computeScheduleMetrics(startDateTime, endDateTime),
    [startDateTime, endDateTime]
  );

  const effectiveSlab = useMemo(() => {
    if (!scheduleMetrics.valid) return manualSlabOverride || '6h';
    if (scheduleMetrics.perDayHours > 6) return '8h';
    return manualSlabOverride === '8h' ? '8h' : '6h';
  }, [scheduleMetrics, manualSlabOverride]);

  const slabHours = effectiveSlab === '8h' ? 8 : 6;
  const slabKm = effectiveSlab === '8h' ? 80 : 60;
  const extraHours =
    scheduleMetrics.valid && scheduleMetrics.perDayHours > slabHours
      ? Math.ceil(scheduleMetrics.perDayHours - slabHours)
      : 0;
  const activeDays = scheduleMetrics.days || 1;

  const car = VINTAGE_EVENT_FLEET.find((c) => c.id === carId) || VINTAGE_EVENT_FLEET[0];
  const convoyCar =
    VINTAGE_EVENT_FLEET.find((c) => c.id === convoyCarId) ||
    VINTAGE_EVENT_FLEET[VINTAGE_EVENT_FLEET.length - 1];

  const primaryCosts = computeVehicleShiftCost(car, effectiveSlab, extraHours);
  const primaryTotal = primaryCosts.perDayTotal * activeDays;

  const convoyCosts = addConvoy ? computeVehicleShiftCost(convoyCar, effectiveSlab, extraHours) : null;
  const convoyTotal = addConvoy && convoyCosts ? convoyCosts.perDayTotal * activeDays * convoyQty : 0;

  const subtotalFare = primaryTotal + convoyTotal;
  const gstAmount = needGst ? Math.round(subtotalFare * 0.05) : 0;
  const totalFare = subtotalFare + gstAmount;
  const advanceAmount = Number(VINTAGE_BOOKING_TERMS.advanceInr || 5000);
  const balanceFare = Math.max(0, totalFare - advanceAmount);

  const filledStops = stops.map((s) => s.trim()).filter(Boolean);
  const allLocations = [
    pickup.trim(),
    ...(routeMode === 'route' ? filledStops : []),
    ...(routeMode === 'route' && !returnToPickup ? [drop.trim()] : []),
  ].filter(Boolean);
  const isOutstationRoute = looksOutstation(allLocations);

  const routeSummaryText = useMemo(() => {
    const p = pickup.trim() || 'Chennai';
    if (routeMode === 'single') return p;
    const stopStr = filledStops.length > 0 ? filledStops.join(' ➔ ') : 'Venue';
    if (returnToPickup) return `${p} ➔ ${stopStr} ➔ ${p}`;
    return `${p} ➔ ${stopStr} ➔ ${drop.trim() || 'Drop'}`;
  }, [routeMode, pickup, filledStops, returnToPickup, drop]);

  const formattedStart = formatCompactDateTime(startDateTime);
  const formattedEnd = formatCompactDateTime(endDateTime);

  const handleStartChange = (nextStart) => {
    setStartDateTime(nextStart);
    setValidationError('');
    setInvalidFieldKey('');
    if (isValidIsoDateTime(nextStart) && isValidIsoDateTime(endDateTime)) {
      const sMs = new Date(nextStart).getTime();
      const eMs = new Date(endDateTime).getTime();
      if (eMs <= sMs) {
        const oldSpan = scheduleMetrics.valid ? Math.max(3600000, scheduleMetrics.totalHours * 3600000) : 6 * 3600000;
        const nextEnd = new Date(sMs + oldSpan);
        const yyyy = nextEnd.getFullYear();
        const mm = String(nextEnd.getMonth() + 1).padStart(2, '0');
        const dd = String(nextEnd.getDate()).padStart(2, '0');
        const hh = String(nextEnd.getHours()).padStart(2, '0');
        const min = String(nextEnd.getMinutes()).padStart(2, '0');
        setEndDateTime(`${yyyy}-${mm}-${dd}T${hh}:${min}`);
      }
    }
  };

  const handleEndChange = (nextEnd) => {
    setEndDateTime(nextEnd);
    setValidationError('');
    setInvalidFieldKey('');
  };

  const handleCalculateClick = () => {
    if (!pickup.trim()) {
      setInvalidFieldKey('pickup');
      setValidationError(
        routeMode === 'single'
          ? 'Please enter your event venue, hotel, mandapam, or shoot area in Chennai.'
          : 'Please enter your pickup location (hotel, home, or area).'
      );
      inputRefs.current.pickup?.focus();
      return;
    }

    if (routeMode === 'route') {
      if (!stops[0]?.trim()) {
        setInvalidFieldKey('stop0');
        setValidationError('Please enter your wedding venue, church, mandapam, or stop.');
        inputRefs.current.stop0?.focus();
        return;
      }
      if (!returnToPickup && !drop.trim()) {
        setInvalidFieldKey('drop');
        setValidationError('Please enter your final drop location (or keep Return to pickup checked).');
        inputRefs.current.drop?.focus();
        return;
      }
    }

    if (!scheduleMetrics.valid) {
      setInvalidFieldKey('endDateTime');
      setValidationError('End date & time must be after start date & time.');
      inputRefs.current.endDateTime?.focus();
      return;
    }

    setValidationError('');
    setInvalidFieldKey('');
    setViewMode('results');
    requestAnimationFrame(() => {
      if (scrollerBodyRef.current) scrollerBodyRef.current.scrollTop = 0;
      const selectedBtn = vehicleScrollerRef.current?.querySelector('[data-selected-car="true"]');
      if (selectedBtn && typeof selectedBtn.scrollIntoView === 'function') {
        selectedBtn.scrollIntoView({ inline: 'center', block: 'nearest' });
      }
    });
  };

  const buildWhatsAppMessage = () => {
    const waRouteText = routeSummaryText.replace(/\s*➔\s*/g, ' -> ');
    const durationSummary =
      activeDays > 1
        ? `${activeDays} Days (${formatHoursBadge(scheduleMetrics.perDayHours)}/day)`
        : formatHoursBadge(scheduleMetrics.totalHours);
    const lines = [
      '*KALIDASS TRAVELS — VINTAGE & WEDDING CAR*',
      `Vehicle: ${car.name} (${car.seating})`,
      ...(addConvoy
        ? [`Additional Vehicle: ${convoyQty} x ${convoyCar.name} (${convoyCar.seating})`]
        : []),
      `Route: ${waRouteText}`,
      `Schedule: ${formattedStart} to ${formattedEnd} (${durationSummary})`,
      `Package: ${slabHours} Hrs / ${slabKm} Km (Shed-to-Shed)${activeDays > 1 ? ` x ${activeDays} Days` : ''}`,
      ...(tripNote.trim() ? [`Notes: ${tripNote.trim()}`] : []),
      '',
      '*Rate Summary*',
      `• ${car.shortName} (${slabHours} Hrs / ${slabKm} Km${activeDays > 1 ? ` x ${activeDays} Days` : ''}): ₹${(primaryCosts.base * activeDays).toLocaleString('en-IN')}`,
      ...(extraHours > 0
        ? [
            `• Extra Time (${extraHours} hr${extraHours > 1 ? 's' : ''} x ₹${car.extraHourRate.toLocaleString('en-IN')}${activeDays > 1 ? ` x ${activeDays} Days` : ''}): +₹${(primaryCosts.extraCost * activeDays).toLocaleString('en-IN')}`,
          ]
        : []),
      ...(addConvoy && convoyCosts
        ? [
            `• ${convoyQty} x ${convoyCar.shortName} (${slabHours} Hrs / ${slabKm} Km${extraHours > 0 ? ` + ${extraHours} Extra Hr` : ''}${activeDays > 1 ? ` x ${activeDays} Days` : ''}): +₹${convoyTotal.toLocaleString('en-IN')}`,
          ]
        : []),
      `• Chauffeur & Fuel (Within ${slabKm} Km${activeDays > 1 ? '/day' : ''}): Included`,
      needDecor ? '• Car Flower Decor: Requested (Quoted separately)' : '• Car Decorations: Extra',
      ...(needGst
        ? [
            `• GST (5% ITC Invoice): +₹${gstAmount.toLocaleString('en-IN')}`,
            ...(companyGstin.trim() ? [`• Billing GSTIN / Company: ${companyGstin.trim()}`] : []),
          ]
        : []),
      `*Estimated Total: ₹${totalFare.toLocaleString('en-IN')} + Extra*`,
      isOutstationRoute
        ? '• Extra (as per actual): Tolls, Parking & Outstation Permit/Bata'
        : '• Extra (as per actual): Tolls & Venue Parking',
      '',
      '*Over-limit (Only if exceeded)*',
      `• Extra Time: ₹${car.extraHourRate.toLocaleString('en-IN')} / hr`,
      `• Extra Distance: ₹${car.extraKmRate} / km`,
      '',
      '*Booking & Payment*',
      `• Advance: ₹${advanceAmount.toLocaleString('en-IN')} (UPI: ${VINTAGE_BOOKING_TERMS.upiId})`,
      `• Balance at Event: ₹${balanceFare.toLocaleString('en-IN')} + Extra`,
      '',
      'Please confirm vehicle availability.',
    ];
    return lines.join('\n');
  };

  const waHref = buildWhatsAppUrl(buildWhatsAppMessage());

  const handleMapPickerConfirm = (pickedAddr) => {
    if (pickedAddr) {
      if (mapPickerTarget === 'pickup') {
        setPickup(pickedAddr);
      } else if (mapPickerTarget === 'drop') {
        setDrop(pickedAddr);
      } else if (mapPickerTarget?.startsWith('stop-')) {
        const idx = Number(mapPickerTarget.split('-')[1]);
        if (Number.isInteger(idx)) {
          setStops((prev) => prev.map((s, i) => (i === idx ? pickedAddr : s)));
        }
      }
      setValidationError('');
      setInvalidFieldKey('');
    }
    setMapPickerTarget(null);
  };

  const mapPickerInitialAddr = (() => {
    if (mapPickerTarget === 'pickup') return pickup;
    if (mapPickerTarget === 'drop') return drop;
    if (mapPickerTarget?.startsWith('stop-')) {
      const idx = Number(mapPickerTarget.split('-')[1]);
      return stops[idx] || '';
    }
    return '';
  })();

  if (!isOpen) return null;

  return (
    <>
      <div
        id="vintage-booking-modal"
        data-hide-contact-dock
        role="dialog"
        aria-modal="true"
        aria-labelledby="vintage-modal-title"
        className="fixed inset-0 z-[9980] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsOpen(false);
        }}
      >
        <div className="bg-white dark:bg-m3-surface w-full max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200/90 dark:border-m3-outline-variant/60 ring-1 ring-black/5 overflow-hidden flex flex-col max-h-[92vh]">
          {/* Modal Header */}
          <div className="px-4 py-3 sm:px-6 border-b border-m3-outline-variant/70 flex items-center justify-between gap-3 bg-white dark:bg-m3-surface shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <img
                id="sheet-car-img"
                src={car.image}
                alt={car.shortName}
                width="80"
                height="56"
                className="w-16 h-11 rounded-m3-md object-cover shrink-0 bg-slate-900 border border-m3-outline-variant/50"
              />
              <div className="min-w-0">
                <h2
                  id="vintage-modal-title"
                  className="font-heading text-sm sm:text-base font-bold text-m3-on-surface dark:text-white leading-tight truncate"
                >
                  {car.name}
                </h2>
                <p className="text-xs font-semibold text-m3-on-surface-variant mt-0.5 truncate">
                  {car.seating} • {slabHours} Hrs / {slabKm} Km (Shed-to-Shed)
                </p>
              </div>
            </div>

            <button
              id="booking-sheet-close"
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close booking engine"
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container text-m3-on-surface transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              MODE A: SELECTION INTERFACE (Exact BookingEngine.jsx Form)
              ───────────────────────────────────────────────────────────── */}
          {viewMode === 'form' && (
            <div
              ref={scrollerBodyRef}
              className="p-4 sm:p-6 space-y-4 bg-white dark:bg-m3-surface overflow-y-auto"
            >
              {/* 1. M3 Segmented Pill Switcher */}
              <div
                className="grid grid-cols-2 w-full rounded-m3-full border border-slate-300 dark:border-m3-outline divide-x divide-slate-300 dark:divide-m3-outline overflow-hidden bg-slate-50 dark:bg-m3-surface min-h-[40px] select-none"
                role="tablist"
                aria-label="Trip Pattern"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={routeMode === 'single'}
                  onClick={() => {
                    setRouteMode('single');
                    setValidationError('');
                    setInvalidFieldKey('');
                  }}
                  className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    routeMode === 'single'
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <span>Single Venue / Shoot</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={routeMode === 'route'}
                  onClick={() => {
                    setRouteMode('route');
                    setValidationError('');
                    setInvalidFieldKey('');
                  }}
                  className={`py-2 px-3 text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    routeMode === 'route'
                      ? 'bg-blue-600 text-white font-semibold shadow-xs'
                      : 'bg-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <span>Pickup → Venue → Drop</span>
                </button>
              </div>

              {/* 2. Locations (Exact BookingEngine.jsx Pickup + Multi-Stop Rail) */}
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor={routeMode === 'single' ? 'sheet-venue' : 'sheet-pickup'}
                    className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1"
                  >
                    {routeMode === 'single' ? 'Event / Shoot Location in Chennai' : 'Pickup Location'}
                  </label>
                  <PlaceAutocompleteInput
                    id={routeMode === 'single' ? 'sheet-venue' : 'sheet-pickup'}
                    value={pickup}
                    onChange={(val) => {
                      setPickup(val);
                      if (val.trim()) {
                        setValidationError('');
                        setInvalidFieldKey('');
                      }
                    }}
                    placeholder={
                      routeMode === 'single'
                        ? 'e.g. ECR, Hyatt Regency, Mandapam, Studio'
                        : 'e.g. Hyatt Regency, Adyar, Anna Nagar'
                    }
                    required
                    hasError={invalidFieldKey === 'pickup'}
                    showLocateMe
                    mapsReady={mapsReady}
                    dismissPlacesDropdown={dismissPlacesDropdown}
                    onOpenMapPicker={() => setMapPickerTarget('pickup')}
                    inputRefCallback={setFieldRef('pickup')}
                  />
                </div>

                {routeMode === 'route' && (
                  <div className="pl-3 border-l-2 border-dashed border-blue-300/90 dark:border-blue-700/70 space-y-2.5">
                    {stops.map((stopVal, idx) => {
                      const stopNum = idx + 1;
                      const isStopErr = idx === 0 && invalidFieldKey === 'stop0';
                      return (
                        <div key={`stop-${idx}`}>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label
                              htmlFor={`sheet-stop-${idx}`}
                              className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300"
                            >
                              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                                {stopNum}
                              </span>
                              <span>
                                {idx === 0
                                  ? 'Venue / Stop 1 (Church, Mandapam, Spot)'
                                  : `Stop ${stopNum} (Optional)`}
                              </span>
                            </label>

                            {idx === 0 && stops.length < 3 && (
                              <button
                                type="button"
                                onClick={() => setStops((prev) => [...prev, ''])}
                                className="inline-flex items-center gap-1 py-0.5 px-1.5 -mr-1 rounded-m3-sm text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-all cursor-pointer"
                              >
                                <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>Add stop</span>
                              </button>
                            )}

                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                                className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>

                          <PlaceAutocompleteInput
                            id={`sheet-stop-${idx}`}
                            value={stopVal}
                            onChange={(val) => {
                              setStops((prev) => prev.map((s, i) => (i === idx ? val : s)));
                              if (idx === 0 && val.trim()) {
                                setValidationError('');
                                setInvalidFieldKey('');
                              }
                            }}
                            placeholder={idx === 0 ? 'e.g. Santhome Church, Kapaleeshwarar Temple' : 'Add another stop'}
                            required={idx === 0}
                            hasError={isStopErr}
                            mapsReady={mapsReady}
                            dismissPlacesDropdown={dismissPlacesDropdown}
                            onOpenMapPicker={() => setMapPickerTarget(`stop-${idx}`)}
                            inputRefCallback={idx === 0 ? setFieldRef('stop0') : undefined}
                          />
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={returnToPickup}
                          onChange={(e) => {
                            setReturnToPickup(e.target.checked);
                            if (e.target.checked && invalidFieldKey === 'drop') {
                              setValidationError('');
                              setInvalidFieldKey('');
                            }
                          }}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                        />
                        <span>Return to pickup (car waits &amp; drops back)</span>
                      </label>

                      {returnToPickup && pickup.trim() && (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          Returns to {pickup.split(',')[0]}
                        </span>
                      )}
                    </div>

                    {!returnToPickup && (
                      <div>
                        <label
                          htmlFor="sheet-drop"
                          className="block text-xs font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1"
                        >
                          Final Drop Location
                        </label>
                        <PlaceAutocompleteInput
                          id="sheet-drop"
                          value={drop}
                          onChange={(val) => {
                            setDrop(val);
                            if (val.trim()) {
                              setValidationError('');
                              setInvalidFieldKey('');
                            }
                          }}
                          placeholder="e.g. Mandapam, Hotel, Chennai Airport"
                          required
                          hasError={invalidFieldKey === 'drop'}
                          mapsReady={mapsReady}
                          dismissPlacesDropdown={dismissPlacesDropdown}
                          onOpenMapPicker={() => setMapPickerTarget('drop')}
                          inputRefCallback={setFieldRef('drop')}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* 3. 2-Column Date & Time Pickers (Exact BookingEngine.jsx kt-datetime-input) */}
                <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                  <div className="min-w-0">
                    <label
                      htmlFor="sheet-start-datetime"
                      className="flex items-center gap-1 text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1"
                    >
                      <Calendar className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                      <span>Start Date &amp; Time</span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="sheet-start-datetime"
                        ref={setFieldRef('startDateTime')}
                        type="datetime-local"
                        value={isValidIsoDateTime(startDateTime) ? startDateTime : ''}
                        min={minDateTime}
                        onClick={(e) => {
                          try {
                            e.currentTarget.showPicker?.();
                          } catch (_) {}
                        }}
                        onChange={(e) => {
                          handleStartChange(e.target.value);
                          try {
                            e.currentTarget.blur();
                          } catch (_) {}
                        }}
                        className="kt-datetime-input w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 rounded-m3-sm text-m3-on-surface dark:text-white font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all cursor-pointer"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 px-2.5 sm:px-3 flex items-center justify-between gap-1 overflow-hidden"
                      >
                        <span
                          className={`text-xs sm:text-sm truncate select-none ${
                            formattedStart
                              ? 'font-semibold text-m3-on-surface dark:text-white'
                              : 'font-medium text-slate-400'
                          }`}
                        >
                          {formattedStart || 'Select date & time'}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="sheet-end-datetime"
                      className="flex items-center justify-between text-[11px] font-semibold text-m3-on-surface-variant dark:text-slate-300 mb-1"
                    >
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                        <span>End Date &amp; Time</span>
                      </span>
                      {scheduleMetrics.valid && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 rounded">
                          {activeDays > 1
                            ? `${activeDays} Days`
                            : formatHoursBadge(scheduleMetrics.totalHours)}
                        </span>
                      )}
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="sheet-end-datetime"
                        ref={setFieldRef('endDateTime')}
                        type="datetime-local"
                        value={isValidIsoDateTime(endDateTime) ? endDateTime : ''}
                        min={startDateTime || minDateTime}
                        onClick={(e) => {
                          try {
                            e.currentTarget.showPicker?.();
                          } catch (_) {}
                        }}
                        onChange={(e) => {
                          handleEndChange(e.target.value);
                          try {
                            e.currentTarget.blur();
                          } catch (_) {}
                        }}
                        className={`kt-datetime-input w-full px-2.5 min-h-[46px] sm:min-h-[48px] text-xs sm:text-sm bg-m3-surface-container-low dark:bg-m3-surface-container-low border rounded-m3-sm text-m3-on-surface dark:text-white font-medium focus:outline-none focus:border-2 focus:border-blue-600 focus:bg-white dark:focus:bg-m3-surface transition-all cursor-pointer ${
                          invalidFieldKey === 'endDateTime'
                            ? 'border-2 border-red-500 ring-2 ring-red-400/40 bg-red-50/40'
                            : 'border-m3-outline-variant/80 dark:border-m3-outline-variant/60'
                        }`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 px-2.5 sm:px-3 flex items-center justify-between gap-1 overflow-hidden"
                      >
                        <span
                          className={`text-xs sm:text-sm truncate select-none ${
                            formattedEnd
                              ? 'font-semibold text-m3-on-surface dark:text-white'
                              : 'font-medium text-slate-400'
                          }`}
                        >
                          {formattedEnd || 'Select end time'}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live 1-line package fit feedback */}
                {scheduleMetrics.valid && (
                  <p className="text-[11px] font-medium text-m3-on-surface-variant px-0.5">
                    {scheduleMetrics.perDayHours <= 6
                      ? `Minimum ${slabHours}h/${slabKm}km block covers your ${formatHoursBadge(scheduleMetrics.perDayHours)} slot + garage travel.`
                      : scheduleMetrics.perDayHours <= 8
                        ? `Covered by ${slabHours}h/${slabKm}km block${activeDays > 1 ? ` (${activeDays} days)` : ''}.`
                        : `Calculated as 8h/80km base + ${extraHours} extra hr${extraHours > 1 ? 's' : ''}${activeDays > 1 ? ` per day (${activeDays} days)` : ''}.`}
                  </p>
                )}
              </div>

              {/* 4. Validation Alert & Primary View Instant Fare Button */}
              <div className="pt-2 text-center space-y-2">
                {validationError && (
                  <div
                    id="booking-validation-alert"
                    role="alert"
                    className="p-2.5 rounded-m3-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-center gap-1.5 font-semibold"
                  >
                    <span>⚠️</span>
                    <span>{validationError}</span>
                  </div>
                )}

                <button
                  id="vintage-view-fare-btn"
                  type="button"
                  onClick={handleCalculateClick}
                  className="w-full min-h-[50px] sm:min-h-[52px] px-6 rounded-m3-full font-bold text-sm sm:text-base tracking-wide transition-all flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white shadow-m3-1 hover:shadow-m3-2 cursor-pointer"
                >
                  <span>View Instant Fare &amp; Book</span>
                </button>
                <p className="text-xs text-m3-on-surface-variant dark:text-slate-400">
                  No phone number required to check fare • Instant online quote
                </p>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────────
              MODE B: RATE SUMMARY CARD (Exact BookingEngine.jsx Results)
              ───────────────────────────────────────────────────────────── */}
          {viewMode === 'results' && (
            <div
              ref={scrollerBodyRef}
              className="p-4 sm:p-6 space-y-3.5 bg-white dark:bg-m3-surface overflow-y-auto"
            >
              {/* 1. Formatted Trip Summary Box with [ Edit ] Button */}
              <div className="p-3 rounded-m3-lg bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/70 dark:border-m3-outline-variant/50">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start gap-1.5 text-xs sm:text-sm font-extrabold text-m3-on-surface dark:text-white min-w-0">
                      <Car className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="line-clamp-2 leading-snug">{routeSummaryText}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-m3-on-surface-variant dark:text-gray-400 font-medium">
                      <span className="whitespace-nowrap">{formattedStart} ➔ {formattedEnd}</span>
                      <span className="text-blue-700 dark:text-blue-400 font-semibold whitespace-nowrap">
                        • {activeDays > 1
                          ? `${activeDays} Days (${formatHoursBadge(scheduleMetrics.perDayHours)}/day)`
                          : formatHoursBadge(scheduleMetrics.totalHours)}
                      </span>
                    </div>
                  </div>

                  <button
                    id="vintage-edit-btn"
                    type="button"
                    onClick={() => setViewMode('form')}
                    className="inline-flex items-center gap-1 min-h-[32px] px-3 py-1 text-xs font-bold text-blue-600 bg-white dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 rounded-m3-full hover:bg-blue-50 active:scale-95 transition-all cursor-pointer shrink-0 shadow-2xs"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>

                {/* Quick Package Block Switcher when <= 6h */}
                {scheduleMetrics.perDayHours <= 6 && (
                  <div className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/60">
                    <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant mb-1.5">
                      <span>Package Block:</span>
                      <span className="text-[10px] text-blue-600 font-medium">Tap to change</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { key: '6h', label: '6 Hrs / 60 Km' },
                        { key: '8h', label: '8 Hrs / 80 Km' },
                      ].map((pkg) => {
                        const active = effectiveSlab === pkg.key;
                        return (
                          <button
                            key={pkg.key}
                            type="button"
                            onClick={() => setManualSlabOverride(pkg.key)}
                            className={`px-2.5 py-1 rounded-m3-full text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                              active
                                ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-600/30'
                                : 'bg-white dark:bg-m3-surface text-slate-700 border border-m3-outline-variant/80 hover:border-blue-400 hover:text-blue-600'
                            }`}
                          >
                            {pkg.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Horizontal Vehicle Showcase Switcher (Exact BookingEngine.jsx) */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-m3-on-surface-variant uppercase tracking-wider mb-2">
                  <span className="flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    <span>Select Vehicle:</span>
                  </span>
                  <div className="hidden sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => vehicleScrollerRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}
                      aria-label="Scroll vehicles left"
                      className="w-9 h-9 rounded-full border-2 border-slate-200 flex items-center justify-center text-slate-700 hover:text-blue-600 hover:border-blue-500 bg-white shadow-xs cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => vehicleScrollerRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
                      aria-label="Scroll vehicles right"
                      className="w-9 h-9 rounded-full border-2 border-slate-200 flex items-center justify-center text-slate-700 hover:text-blue-600 hover:border-blue-500 bg-white shadow-xs cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={2.5} />
                    </button>
                  </div>
                </div>

                <div
                  ref={vehicleScrollerRef}
                  className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 scroll-smooth snap-x snap-mandatory"
                >
                  {VINTAGE_EVENT_FLEET.map((item) => {
                    const isSelected = carId === item.id;
                    const itemCost = computeVehicleShiftCost(item, effectiveSlab, extraHours).perDayTotal * activeDays;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-selected-car={isSelected ? 'true' : undefined}
                        onClick={() => setCarId(item.id)}
                        className={`min-w-[155px] sm:min-w-[170px] p-3 rounded-m3-md border shrink-0 transition-all cursor-pointer text-left snap-start active:scale-95 flex flex-col justify-between ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/90 dark:bg-blue-950/60 shadow-m3-0 ring-2 ring-blue-600/30'
                            : 'border-m3-outline-variant/80 bg-white dark:bg-m3-surface hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full gap-1">
                          <span className="text-[10px] font-bold text-slate-600 tabular-nums">
                            ₹{itemCost.toLocaleString('en-IN')}
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                              isSelected ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-transparent'
                            }`}
                          >
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>

                        <div className="h-20 flex items-center justify-center my-1.5 w-full overflow-hidden rounded-m3-sm bg-slate-900">
                          <img
                            src={item.image}
                            alt={item.shortName}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </div>

                        <div className="leading-tight">
                          <div
                            className={`text-xs sm:text-sm font-extrabold truncate ${
                              isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {item.shortName}
                          </div>
                          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mt-0.5 whitespace-nowrap">
                            {item.seating}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Rate Breakdown Card (Exact BookingEngine.jsx) */}
              <div className="p-3.5 rounded-m3-lg border border-m3-outline-variant/80 dark:border-m3-outline-variant/60 space-y-2 bg-white dark:bg-m3-surface-container-low shadow-m3-0">
                <div className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-gray-300">
                  <div className="flex justify-between items-center py-0.5">
                    <span id="sheet-fare-label" className="font-medium text-slate-800 dark:text-gray-200">
                      {car.shortName} ({slabHours} Hrs / {slabKm} Km{activeDays > 1 ? ` × ${activeDays} Days` : ''})
                    </span>
                    <span id="sheet-base-fare" className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                      ₹{(primaryCosts.base * activeDays).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {extraHours > 0 && (
                    <div className="flex justify-between items-center py-0.5">
                      <span>
                        Extra Time ({extraHours} hr{extraHours > 1 ? 's' : ''} × ₹{car.extraHourRate.toLocaleString('en-IN')}
                        {activeDays > 1 ? ` × ${activeDays} Days` : ''})
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                        +₹{(primaryCosts.extraCost * activeDays).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {addConvoy && (
                    <div className="flex justify-between items-center py-0.5">
                      <span>
                        {convoyQty} × {convoyCar.shortName} ({slabHours}h{extraHours > 0 ? `+${extraHours}h` : ''}{activeDays > 1 ? ` × ${activeDays}d` : ''})
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                        +₹{convoyTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-gray-400">
                    <span>Chauffeur &amp; Fuel (Within {slabKm} Km{activeDays > 1 ? '/day' : ''})</span>
                    <span className="font-semibold text-slate-800">Included</span>
                  </div>

                  <div className="flex justify-between items-center py-0.5 text-slate-600 dark:text-gray-400">
                    <span>Car Decorations, Tolls &amp; Parking</span>
                    <span className="font-semibold">Extra</span>
                  </div>

                  {needGst && gstAmount > 0 && (
                    <div className="flex justify-between items-center py-0.5 text-blue-700 font-medium">
                      <span>GST Tax (5% ITC Invoice)</span>
                      <span className="font-bold font-mono tabular-nums">+₹{gstAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {/* Dashed Progressive Toggles (GST, Decor, Convoy, Note) */}
                  <div className="pt-2 pb-1 border-t border-dashed border-m3-outline-variant/70 space-y-2">
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      <label className="flex items-center gap-2 cursor-pointer group select-none">
                        <input
                          type="checkbox"
                          checked={needGst}
                          onChange={(e) => setNeedGst(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                          Need GST Invoice (+5%)
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer group select-none">
                        <input
                          type="checkbox"
                          checked={needDecor}
                          onChange={(e) => setNeedDecor(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-slate-700 group-hover:text-blue-600">
                          Flower Decor (Extra)
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer group select-none">
                        <input
                          type="checkbox"
                          checked={addConvoy}
                          onChange={(e) => setAddConvoy(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-slate-700 group-hover:text-blue-600">
                          Add Guest Van / 2nd Car
                        </span>
                      </label>
                    </div>

                    {needGst && (
                      <input
                        type="text"
                        value={companyGstin}
                        onChange={(e) => setCompanyGstin(e.target.value)}
                        placeholder="Company Name / GSTIN (Optional)"
                        aria-label="Company Name / GSTIN (Optional)"
                        className="w-full text-xs px-2.5 py-2 rounded-m3-md border border-m3-outline-variant/80 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                      />
                    )}

                    {addConvoy && (
                      <div className="grid grid-cols-4 gap-2">
                        <select
                          aria-label="Additional vehicle"
                          value={convoyCarId}
                          onChange={(e) => setConvoyCarId(e.target.value)}
                          className="col-span-3 text-xs px-2.5 py-2 rounded-m3-md border border-m3-outline-variant/80 bg-white text-slate-900"
                        >
                          {VINTAGE_EVENT_FLEET.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.shortName} — ₹{(effectiveSlab === '8h' ? item.base8hPrice : item.base6hPrice).toLocaleString('en-IN')}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Additional vehicle count"
                          value={convoyQty}
                          onChange={(e) => setConvoyQty(Number(e.target.value) || 1)}
                          className="text-xs px-2 py-2 rounded-m3-md border border-m3-outline-variant/80 bg-white text-slate-900"
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n} {n === 1 ? 'Car' : 'Cars'}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <input
                      type="text"
                      maxLength={160}
                      value={tripNote}
                      onChange={(e) => setTripNote(e.target.value)}
                      placeholder="Optional note (e.g., 2.5 hrs church wait, call sheet time)"
                      aria-label="Optional booking note"
                      className="w-full text-xs px-2.5 py-2 rounded-m3-md border border-m3-outline-variant/80 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Solid Total Line */}
                  <div className="pt-2.5 border-t border-m3-outline-variant/80 flex justify-between items-baseline">
                    <div>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                        Estimated Total
                      </span>
                      {needGst && <span className="text-[10px] text-slate-500">Includes 5% GST</span>}
                    </div>
                    <div className="text-right">
                      <span
                        id="sheet-total-fare"
                        className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white font-heading block tabular-nums"
                      >
                        ₹{totalFare.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-semibold text-slate-700 mt-0.5 block">
                        + {isOutstationRoute ? 'Decor, Tolls, Parking & Permit' : 'Car decor, Toll & Parking'} as per actual
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Standalone Over-limit Rates Card */}
              <div className="p-3 rounded-m3-lg bg-slate-50 dark:bg-m3-surface-container-low border border-m3-outline-variant/70 text-[11px] sm:text-xs space-y-1">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                  Over-limit Rates (Only if you exceed package)
                </div>
                <div className="space-y-0.5 text-slate-700">
                  <div>• Extra Distance: ₹{car.extraKmRate} / km</div>
                  <div>• Extra Time: ₹{car.extraHourRate.toLocaleString('en-IN')} / hr</div>
                </div>
              </div>

              {/* 5. Standalone Booking & Payment Card */}
              <div className="p-3 rounded-m3-lg bg-slate-50/70 dark:bg-m3-surface-container-low border border-m3-outline-variant/60 text-[11px] sm:text-xs space-y-1">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                  Booking &amp; Payment
                </div>
                <div className="space-y-0.5 text-slate-700">
                  <div>
                    • ₹{advanceAmount.toLocaleString('en-IN')} advance locks vehicle (100% deducted from final bill; full refund {VINTAGE_BOOKING_TERMS.refundWindowHours}h+ prior).
                  </div>
                  <div>
                    • Balance <strong id="sheet-balance-fare" className="text-slate-900">₹{balanceFare.toLocaleString('en-IN')}</strong> at event (UPI, Card, Cash).
                  </div>
                </div>
              </div>

              {/* 6. Trust Strip + Confirm on WhatsApp + Call Fallback */}
              <div className="pt-0.5 space-y-2">
                <div
                  aria-label="Service guarantees"
                  className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-1.5 px-2.5 rounded-m3-md bg-emerald-50/80 border border-emerald-200/80 text-[11px] font-semibold text-emerald-900"
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Chauffeur-Driven</span>
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Shed-to-Shed Billing</span>
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Free Cancel {VINTAGE_BOOKING_TERMS.refundWindowHours}h+</span>
                  </span>
                </div>

                <WhatsAppButton
                  id="sheet-wa-btn"
                  href={waHref}
                  variant="filled"
                  size="lg"
                  className="w-full"
                >
                  Confirm on WhatsApp
                </WhatsAppButton>

                <div className="text-center pt-0.5">
                  <a
                    href={`tel:+${WHATSAPP_CONFIG.phone}`}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors py-1 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                    <span>Need help? Call {WHATSAPP_CONFIG.formattedPhone}</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Exact Reusable Google Maps Pinpoint LocationPicker */}
      <LocationPicker
        isOpen={Boolean(mapPickerTarget)}
        onClose={() => setMapPickerTarget(null)}
        onConfirm={handleMapPickerConfirm}
        type={mapPickerTarget === 'drop' ? 'drop' : 'pickup'}
        initialAddress={mapPickerInitialAddr}
      />
    </>
  );
}
