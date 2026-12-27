import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Home,
  Clock,
  Building2,
  MapPin,
  LocateFixed,
  Loader2,
  Check,
  Edit2,
  ArrowLeftRight,
  Phone,
  ShieldCheck,
  AlertCircle,
  Truck,
  Receipt,
  CheckCircle2,
  Info,
} from 'lucide-react';
import WhatsAppIcon from './react/WhatsAppIcon.jsx';
import LocationPicker from './LocationPicker.jsx';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { formatPickedPlaceName, formatRouteEndpoint } from '../utils/placeFormatter';
import { resolveCurrentLocation } from '../utils/currentLocationHelper';
import {
  resolveExactRouteDistance,
  calculateExactRouteToll,
  formatRealisticLegDuration,
} from '../utils/routeDistanceAndToll';
import { buildWhatsAppUrl, WHATSAPP_CONFIG } from '../utils/whatsapp';
import { peekNextQuotationId, getNextQuotationId, formatWhatsAppRefId } from '../utils/sequenceGenerator';

const TRIP_DROP_CHIPS = ['Velachery', 'Tambaram', 'Anna Nagar', 'OMR', 'Porur', 'Bengaluru'];
const DAY_HUB_CHIPS = ['Koyambedu', 'Parrys', 'Ambattur', 'Guindy', 'Vanagaram', 'T. Nagar'];
const B2B_HUB_CHIPS = ['Ambattur', 'Sriperumbudur', 'Oragadam', 'Guindy', 'Maraimalai Nagar', 'Sri City'];

const CHENNAI_LOCAL_REGEX =
  /\b(chennai|medavakkam|velachery|tambaram|anna nagar|omr|porur|guindy|adyar|koyambedu|parrys|ambattur|avadi|chromepet|pallavaram|sholinganallur|thoraipakkam|perungudi|t\.?\s*nagar|mylapore|vadapalani|kodambakkam|madipakkam|perungalathur|vandalur|guduvanchery|urapakkam|poonamallee|vanagaram|mogappair|kolathur|perambur|thiruvanmiyur|besant nagar|nungambakkam|egmore|triplicane|saidapet|ashok nagar|kk nagar|virugambakkam|ramapuram|manapakkam|navalur|siruseri|kelambakkam|padur|karapakkam|semmancheri|pallikaranai|keelkattalai|kovilambakkam|nanmangalam|red hills|puzhal|madhavaram|tondiarpet|royapuram|alandur|meenambakkam)\b/i;

const OUTSTATION_CITY_REGEX =
  /\b(bengaluru|bangalore|coimbatore|madurai|trichy|tiruchirappalli|pondicherry|puducherry|vellore|hosur|salem|erode|tirupati|tiruppur|thanjavur|kumbakonam|villupuram|cuddalore|kanchipuram|chengalpattu|mahabalipuram|sri city|nellore|chittoor|krishnagiri|dharmapuri|karur|dindigul|tirunelveli|nagercoil|tuticorin|thoothukudi|kochi|ernakulam|hyderabad|mysuru|mysore)\b/i;

// ─── Transparent Chennai Market-Rate Tariff Constants (Bada Dost i4 — 9.8 ft, 1,860 kg) ───
// Benchmarked against Chennai 1.5–1.86 ton LCV market:
// - Local Point-to-Point: ₹650 base (includes first 5 km + 60 mins free loading/unloading) + ₹35/km beyond 5 km. Zero peak/rain surge.
// - Helpers (optional): ₹500/helper (1–2 helpers ground/lift), ₹550/helper (3 helpers stairs).
// - All-Inclusive (Truck + Verified Commercial Driver + Fuel): Quick Hourly (Min. 2 Hrs / 20 km) ₹1,200 | Half-Day (4 Hrs / 40 km) ₹1,800 | Full-Day (8 Hrs / 80 km) ₹3,000 | Extended (12 Hrs / 120 km) ₹3,800.
// - Outstation Dedicated Full Truck: ₹22/km (Min. 250 km/day) + ₹800/day Driver Bata + NHAI LCV FASTag Tolls.
// - Tiered Booking Advance: ₹500 Local/Hourly/Day | ₹1,000 Outstation (never exceeds trip fare; 100% deducted from final bill).
export const MINI_TRUCK_TARIFF = {
  localBaseFare: 650,
  localIncludedKm: 5,
  localFreeLoadingMins: 60,
  localExtraKmRate: 35,
  localWaitingPerHr: 250,
  outstationRatePerKm: 22,
  outstationMinKmPerDay: 250,
  outstationBataPerDay: 800,
  localAdvance: 500,
  outstationAdvance: 1000,
};

const LOAD_OPTIONS = [
  { value: '1bhk', label: '1 BHK Home Items' },
  { value: '2bhk', label: '2 BHK / Heavy Items' },
  { value: 'single', label: 'Single Item / Bike' },
  { value: 'outstation', label: 'Outstation Trip (₹22/km)' },
];

const HELPER_OPTIONS = [
  { value: '0', label: 'Truck Only (We Load)', count: 0, localFee: 0, outstationFee: 0, perHelperNote: '' },
  { value: '1', label: '+ 1 Helper (Single Item / Bike)', count: 1, localFee: 500, outstationFee: 600, perHelperNote: '₹500 × 1 helper' },
  { value: '2', label: '+ 2 Helpers (Ground / Lift)', count: 2, localFee: 1000, outstationFee: 1200, perHelperNote: '₹500 × 2 helpers' },
  { value: '3', label: '+ 3 Helpers (Stairs / 2 BHK)', count: 3, localFee: 1650, outstationFee: 1800, perHelperNote: '₹550 × 3 helpers' },
];

const DAY_PACKAGES = [
  { value: 'hourly', label: 'Quick Hourly (Min. 2 Hrs / 20 km)', shortLabel: '2 Hrs / 20 km', baseFare: 1200, hours: '2 Hrs', minHours: 2, km: 20, extraKm: 25, extraHr: 250 },
  { value: 'half', label: 'Half-Day (4 Hrs / 40 km)', shortLabel: '4 Hrs / 40 km', baseFare: 1800, hours: '4 Hrs', minHours: 4, km: 40, extraKm: 22, extraHr: 250 },
  { value: 'full', label: 'Full-Day (8 Hrs / 80 km)', shortLabel: '8 Hrs / 80 km', baseFare: 3000, hours: '8 Hrs', minHours: 8, km: 80, extraKm: 22, extraHr: 250 },
  { value: 'ext', label: 'Extended Day (12 Hrs / 120 km)', shortLabel: '12 Hrs / 120 km', baseFare: 3800, hours: '12 Hrs', minHours: 12, km: 120, extraKm: 22, extraHr: 250 },
];

const DAY_PURPOSES = [
  'Multi-Drop Market / Wholesale',
  'Plywood / Hardware / Tiles',
  'Home Shifting / Showroom',
  'Events / Catering / Sound',
];

const B2B_SCHEDULES = [
  { value: 'monthly', label: 'Monthly Dedicated (26 Days / 2,500 km • ₹68k)', baseFare: 68000, unitLabel: '/ month (26 days • 2,500 km • Driver & Fuel Inc.)' },
  { value: 'weekly', label: 'Weekly / Event (7 Days / 700 km • ₹21k)', baseFare: 21000, unitLabel: '/ week (7 days • 700 km • Driver & Fuel Inc.)' },
  { value: 'milkrun', label: 'Intercity Milk-Run (Hosur / BLR • ₹85k)', baseFare: 85000, unitLabel: '/ month (dedicated corridor)' },
];

const B2B_INDUSTRIES = [
  'Factory / Machine Parts',
  'Solar Panels / Pipes / Site Goods',
  'Film Shoot / Events',
  'Regular Shop / Warehouse Trips',
];

function roundToNearest10(n) {
  return Math.round(Number(n || 0) / 10) * 10;
}

export default function MiniTruckBookingEngine() {
  const containerRef = useRef(null);
  const pickupInputRef = useRef(null);
  const dropInputRef = useRef(null);
  const dayAreaInputRef = useRef(null);
  const b2bAreaInputRef = useRef(null);
  const summaryTopRef = useRef(null);

  // Active tab ('trip' | 'day' | 'b2b') & viewMode ('form' | 'results')
  const [activeDoor, setActiveDoor] = useState('trip');
  const [viewMode, setViewMode] = useState('form');

  // Trip / Shifting state
  const [pickup, setPickup] = useState('');
  const [drop, setDrop] = useState('');
  const [pickupCoords, setPickupCoords] = useState(null);
  const [dropCoords, setDropCoords] = useState(null);
  const [loadType, setLoadType] = useState('1bhk');
  const [helpers, setHelpers] = useState('0');
  const [outstationDays, setOutstationDays] = useState(1);

  // Half / Full Day state
  const [dayArea, setDayArea] = useState('');
  const [dayAreaCoords, setDayAreaCoords] = useState(null);
  const [dayPkg, setDayPkg] = useState('half');
  const [dayPurpose, setDayPurpose] = useState(DAY_PURPOSES[0]);

  // Monthly B2B state
  const [b2bArea, setB2bArea] = useState('');
  const [b2bAreaCoords, setB2bAreaCoords] = useState(null);
  const [b2bSchedule, setB2bSchedule] = useState('monthly');
  const [b2bIndustry, setB2bIndustry] = useState(B2B_INDUSTRIES[0]);

  // Shared UI & route calculation state
  const [needGst, setNeedGst] = useState(false);
  const [companyGstin, setCompanyGstin] = useState('');
  const [validationError, setValidationError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const [guidedFocusField, setGuidedFocusField] = useState('');
  const [liveStatus, setLiveStatus] = useState('');
  const [quoteRefId, setQuoteRefId] = useState('');

  useEffect(() => {
    try {
      setQuoteRefId(peekNextQuotationId());
    } catch (_) {}
  }, []);

  // GPS & Map Picker state
  const [locatingField, setLocatingField] = useState('');
  const [mapPicker, setMapPicker] = useState({ open: false, field: 'pickup', type: 'pickup', initialAddress: '' });

  // Resolved Google Routes API result for Trip / Shifting
  const [isCalculating, setIsCalculating] = useState(false);
  const [routeData, setRouteData] = useState(null);
  const [showTollBreakdown, setShowTollBreakdown] = useState(false);

  const latestRef = useRef({ pickup, drop, activeDoor });
  useEffect(() => {
    latestRef.current = { pickup, drop, activeDoor };
  }, [pickup, drop, activeDoor]);

  const focusFieldSafely = useCallback((ref, { allowTouchKeyboard = false, fieldKey = '', announce = '' } = {}) => {
    if (announce) setLiveStatus(announce);
    const el = ref?.current;
    if (!el) return;
    const isFinePointer =
      typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (fieldKey) {
      setGuidedFocusField(fieldKey);
      window.setTimeout(() => {
        setGuidedFocusField((prev) => (prev === fieldKey ? '' : prev));
      }, 1800);
    }

    if (isFinePointer || allowTouchKeyboard) {
      try {
        el.focus({ preventScroll: true });
      } catch (_) {
        el.focus();
      }
      const rect = el.getBoundingClientRect();
      if (rect.top < 80 || rect.bottom > window.innerHeight - 40) {
        el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
      }
    } else {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const modeParam = (params.get('mode') || params.get('tab') || '').toLowerCase();
    if (modeParam === 'trip' || modeParam === 'day' || modeParam === 'b2b') {
      setActiveDoor(modeParam);
      window.dispatchEvent(new CustomEvent('mini-truck-door-change', { detail: { door: modeParam } }));
    }
    const loadParam = (params.get('load') || '').toLowerCase();
    if (LOAD_OPTIONS.some((opt) => opt.value === loadParam)) {
      setLoadType(loadParam);
    }

    const handleExternalDoorChange = (e) => {
      const next = e?.detail?.door;
      if (next === 'trip' || next === 'day' || next === 'b2b') {
        setActiveDoor(next);
        setViewMode('form');
        setValidationError('');
        setInvalidField('');
      }
    };
    window.addEventListener('mini-truck-sticky-door-change', handleExternalDoorChange);
    return () => window.removeEventListener('mini-truck-sticky-door-change', handleExternalDoorChange);
  }, []);

  const handleDoorSwitch = useCallback((nextDoor) => {
    setActiveDoor(nextDoor);
    setViewMode('form');
    setValidationError('');
    setInvalidField('');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mini-truck-door-change', { detail: { door: nextDoor } }));
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !containerRef.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries[0]?.isIntersecting;
        if (isVisible) {
          document.documentElement.setAttribute('data-rate-summary-visible', 'true');
        } else {
          document.documentElement.removeAttribute('data-rate-summary-visible');
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      document.documentElement.removeAttribute('data-rate-summary-visible');
    };
  }, [viewMode, activeDoor]);

  const initAutocomplete = useCallback(() => {
    if (typeof window === 'undefined' || !window.google?.maps?.places?.Autocomplete) return;

    const options = {
      componentRestrictions: { country: 'in' },
      fields: ['name', 'formatted_address', 'address_components', 'geometry'],
    };

    const attach = (ref, onSelect) => {
      const el = ref?.current;
      if (!el || el.dataset.googleAttached === 'true') return;
      try {
        const ac = new window.google.maps.places.Autocomplete(el, options);
        ac.addListener('place_changed', () => {
          const place = ac.getPlace();
          const addr = formatPickedPlaceName(place);
          const loc = place?.geometry?.location;
          const coords =
            loc && typeof loc.lat === 'function' && typeof loc.lng === 'function'
              ? { lat: loc.lat(), lng: loc.lng() }
              : null;
          if (addr) onSelect(addr, coords);
          try {
            el.blur();
          } catch (_) {}
        });
        el.addEventListener('blur', () => {
          setTimeout(() => {
            if (document.activeElement !== el) {
              document.querySelectorAll('.pac-container').forEach((pac) => {
                pac.style.display = 'none';
              });
            }
          }, 220);
        });
        el.dataset.googleAttached = 'true';
      } catch (_) {}
    };

    attach(pickupInputRef, (addr, coords) => {
      setPickup(addr);
      setPickupCoords(coords);
      setRouteData(null);
      setValidationError('');
      setInvalidField('');
      if (!(latestRef.current.drop || '').trim()) {
        focusFieldSafely(dropInputRef, {
          allowTouchKeyboard: false,
          fieldKey: 'drop',
          announce: 'Pickup location set. Enter drop area or city.',
        });
      }
    });

    attach(dropInputRef, (addr, coords) => {
      setDrop(addr);
      setDropCoords(coords);
      setRouteData(null);
      setValidationError('');
      setInvalidField('');
      if (!(latestRef.current.pickup || '').trim()) {
        focusFieldSafely(pickupInputRef, {
          allowTouchKeyboard: false,
          fieldKey: 'pickup',
          announce: 'Drop location set. Enter pickup area.',
        });
      }
    });

    attach(dayAreaInputRef, (addr, coords) => {
      setDayArea(addr);
      setDayAreaCoords(coords);
      setValidationError('');
      setInvalidField('');
    });

    attach(b2bAreaInputRef, (addr, coords) => {
      setB2bArea(addr);
      setB2bAreaCoords(coords);
      setValidationError('');
      setInvalidField('');
    });
  }, [focusFieldSafely]);

  const handleInputFocus = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.google?.maps?.places?.Autocomplete) {
      initAutocomplete();
    } else {
      loadGoogleMaps()
        .then(() => initAutocomplete())
        .catch(() => {});
    }
  }, [initAutocomplete]);

  useEffect(() => {
    if (viewMode !== 'form' || typeof window === 'undefined') return;
    let cancelled = false;
    if (window.google?.maps?.places?.Autocomplete) {
      initAutocomplete();
    } else {
      loadGoogleMaps()
        .then(() => {
          if (!cancelled) initAutocomplete();
        })
        .catch(() => {});
    }
    const timer = window.setTimeout(() => {
      if (!cancelled && window.google?.maps?.places?.Autocomplete) {
        initAutocomplete();
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [viewMode, activeDoor, initAutocomplete]);

  const handleUseCurrentLocation = useCallback(
    async (field) => {
      setLocatingField(field);
      setValidationError('');
      setInvalidField('');
      try {
        const { address, coords } = await resolveCurrentLocation();
        if (field === 'pickup') {
          setPickup(address);
          setPickupCoords(coords);
          setRouteData(null);
          if (!(latestRef.current.drop || '').trim()) {
            focusFieldSafely(dropInputRef, {
              allowTouchKeyboard: false,
              fieldKey: 'drop',
              announce: 'Current location detected for pickup. Enter drop location.',
            });
          } else {
            setLiveStatus('Current location detected for pickup.');
          }
        } else if (field === 'dayArea') {
          setDayArea(address);
          setDayAreaCoords(coords);
          setLiveStatus('Current location detected for reporting area.');
        } else if (field === 'b2bArea') {
          setB2bArea(address);
          setB2bAreaCoords(coords);
          setLiveStatus('Current location detected for company hub.');
        }
      } catch (err) {
        setValidationError(err?.message || 'Unable to detect current location. Please type your area.');
      } finally {
        setLocatingField('');
      }
    },
    [focusFieldSafely]
  );

  const openMapPicker = useCallback((field, initialAddress) => {
    setMapPicker({
      open: true,
      field,
      type: field === 'drop' ? 'drop' : 'pickup',
      initialAddress: initialAddress || '',
    });
  }, []);

  const handleMapConfirm = useCallback(
    (selectedAddress, coords) => {
      const target = mapPicker.field;
      setMapPicker((prev) => ({ ...prev, open: false }));
      setValidationError('');
      setInvalidField('');
      if (target === 'pickup') {
        setPickup(selectedAddress);
        setPickupCoords(coords || null);
        setRouteData(null);
        if (!(latestRef.current.drop || '').trim()) {
          focusFieldSafely(dropInputRef, {
            allowTouchKeyboard: false,
            fieldKey: 'drop',
            announce: 'Pickup pinned on map. Enter drop area.',
          });
        }
      } else if (target === 'drop') {
        setDrop(selectedAddress);
        setDropCoords(coords || null);
        setRouteData(null);
        if (!(latestRef.current.pickup || '').trim()) {
          focusFieldSafely(pickupInputRef, {
            allowTouchKeyboard: false,
            fieldKey: 'pickup',
            announce: 'Drop pinned on map. Enter pickup area.',
          });
        }
      } else if (target === 'dayArea') {
        setDayArea(selectedAddress);
        setDayAreaCoords(coords || null);
      } else if (target === 'b2bArea') {
        setB2bArea(selectedAddress);
        setB2bAreaCoords(coords || null);
      }
    },
    [mapPicker.field, focusFieldSafely]
  );

  const handleSwapLocations = useCallback(() => {
    setPickup(drop);
    setDrop(pickup);
    setPickupCoords(dropCoords);
    setDropCoords(pickupCoords);
    setRouteData(null);
    setLiveStatus('Pickup and drop locations swapped.');
  }, [pickup, drop, pickupCoords, dropCoords]);

  const handleTripDropChip = useCallback(
    (place) => {
      const fullLabel = place === 'Bengaluru' ? 'Bengaluru, Karnataka' : `${place}, Chennai`;
      setDrop(fullLabel);
      setDropCoords(null);
      setRouteData(null);
      setValidationError('');
      setInvalidField('');
      if (place === 'Bengaluru') {
        setLoadType('outstation');
      } else if (loadType === 'outstation') {
        setLoadType('1bhk');
      }
      if (!pickup.trim()) {
        focusFieldSafely(pickupInputRef, {
          allowTouchKeyboard: false,
          fieldKey: 'pickup',
          announce: `Drop set to ${place}. Enter pickup area.`,
        });
      }
    },
    [pickup, loadType, focusFieldSafely]
  );

  const handleTripSubmit = async (e) => {
    e.preventDefault();
    const cleanPickup = pickup.trim();
    const cleanDrop = drop.trim();

    if (!cleanPickup) {
      setValidationError('Please enter your pickup area in Chennai (or tap Use current location).');
      setInvalidField('pickup');
      focusFieldSafely(pickupInputRef, { allowTouchKeyboard: true, announce: 'Pickup area is required.' });
      return;
    }
    if (!cleanDrop) {
      setValidationError('Please enter your drop area or city.');
      setInvalidField('drop');
      focusFieldSafely(dropInputRef, { allowTouchKeyboard: true, announce: 'Drop area is required.' });
      return;
    }

    setValidationError('');
    setInvalidField('');
    setIsCalculating(true);

    try {
      const originQuery =
        CHENNAI_LOCAL_REGEX.test(cleanPickup) || cleanPickup.toLowerCase().includes('india')
          ? cleanPickup
          : `${cleanPickup}, Chennai, Tamil Nadu`;
      const dropQuery =
        OUTSTATION_CITY_REGEX.test(cleanDrop) ||
        CHENNAI_LOCAL_REGEX.test(cleanDrop) ||
        cleanDrop.includes(',')
          ? cleanDrop
          : `${cleanDrop}, Chennai, Tamil Nadu`;

      const res = await resolveExactRouteDistance({
        originText: originQuery,
        destText: dropQuery,
        originCoords: pickupCoords,
        destCoords: dropCoords,
      });

      const oneWayKm = Number(res?.oneWayKm) > 0 ? Math.round(Number(res.oneWayKm)) : null;
      const estimatedDays = oneWayKm && oneWayKm > 55 ? Math.max(1, Math.ceil((oneWayKm * 2) / 450)) : 1;
      setOutstationDays(estimatedDays);
      setRouteData(res || null);
      setShowTollBreakdown(false);
      setViewMode('results');
      setLiveStatus('Rate summary calculated.');

      window.setTimeout(() => {
        summaryTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } catch (_) {
      setRouteData(null);
      setViewMode('results');
    } finally {
      setIsCalculating(false);
    }
  };

  const handleDayWhatsAppConfirm = (e) => {
    if (!dayArea.trim()) {
      e.preventDefault();
      setValidationError('Please enter your reporting area or market in Chennai.');
      setInvalidField('dayArea');
      focusFieldSafely(dayAreaInputRef, { allowTouchKeyboard: true, announce: 'Reporting area is required.' });
      return;
    }
    setValidationError('');
    setInvalidField('');
    handleConfirmWhatsAppClick();
  };

  const handleDaySubmit = (e) => {
    e.preventDefault();
    if (!dayArea.trim()) {
      setValidationError('Please enter your reporting area or market in Chennai.');
      setInvalidField('dayArea');
      focusFieldSafely(dayAreaInputRef, { allowTouchKeyboard: true, announce: 'Reporting area is required.' });
      return;
    }
    setValidationError('');
    setInvalidField('');
  };

  const handleB2bSubmit = (e) => {
    e.preventDefault();
    if (!b2bArea.trim()) {
      setValidationError('Please enter your company area or industrial hub.');
      setInvalidField('b2bArea');
      focusFieldSafely(b2bAreaInputRef, { allowTouchKeyboard: true, announce: 'Company hub is required.' });
      return;
    }
    setValidationError('');
    setInvalidField('');
    setViewMode('results');
    setLiveStatus('Monthly business estimate ready.');
  };

  // Transparent Market-Rate Fare Calculation
  const summary = useMemo(() => {
    if (activeDoor === 'trip') {
      const cleanPickup = pickup.trim();
      const cleanDrop = drop.trim();
      const oneWayKm = Number(routeData?.oneWayKm) > 0 ? Math.round(Number(routeData.oneWayKm)) : null;
      const durationMinutes = Number(routeData?.durationMinutes) > 0 ? Number(routeData.durationMinutes) : 0;

      const isOutstation =
        loadType === 'outstation' ||
        (oneWayKm !== null && oneWayKm > 55) ||
        (OUTSTATION_CITY_REGEX.test(cleanDrop) && !CHENNAI_LOCAL_REGEX.test(cleanDrop));

      const loadObj = LOAD_OPTIONS.find((l) => l.value === loadType) || LOAD_OPTIONS[0];
      const helperObj = HELPER_OPTIONS.find((h) => h.value === helpers) || HELPER_OPTIONS[0];

      if (isOutstation) {
        const effectiveOneWayKm = oneWayKm || 150;
        const roundTripKm = effectiveOneWayKm * 2;
        const days = Math.max(1, Number(outstationDays) || 1);
        const minPackageKm = days * MINI_TRUCK_TARIFF.outstationMinKmPerDay;
        const billedKm = Math.max(roundTripKm, minPackageKm);
        const truckHire = billedKm * MINI_TRUCK_TARIFF.outstationRatePerKm;
        const driverBata = days * MINI_TRUCK_TARIFF.outstationBataPerDay;
        const helperFee = helperObj.outstationFee;

        const tollResult = calculateExactRouteToll({
          plazas: routeData?.plazas || null,
          verified: Boolean(routeData?.verified),
          destinationText: cleanDrop,
          originText: cleanPickup || 'Chennai',
          vehicleNameOrId: 'Bada Dost LCV', // Official NHAI Class 5 LCV FASTag
          tripType: 'round',
          days,
        });

        const approxToll = tollResult?.verified && tollResult.exactToll > 0 ? tollResult.exactToll : 0;
        const subtotal = truckHire + driverBata + helperFee + approxToll;
        const gstAmount = needGst ? Math.round(subtotal * 0.05) : 0;
        const totalFare = subtotal + gstAmount;

        return {
          mode: 'outstation',
          badge: `Outstation Shifting • ${days} ${days === 1 ? 'Day' : 'Days'}`,
          routeLabel: `${formatRouteEndpoint(cleanPickup)} → ${formatRouteEndpoint(cleanDrop)}`,
          formulaNote: `₹${MINI_TRUCK_TARIFF.outstationRatePerKm}/km (Min. ${MINI_TRUCK_TARIFF.outstationMinKmPerDay} km/day) + ₹${MINI_TRUCK_TARIFF.outstationBataPerDay}/day Driver Bata`,
          advanceAmount: MINI_TRUCK_TARIFF.outstationAdvance,
          oneWayKm,
          roundTripKm,
          billedKm,
          minPackageKm,
          days,
          durationLabel: durationMinutes > 0 ? formatRealisticLegDuration(durationMinutes) : '',
          loadLabel: loadObj.label,
          helperLabel: helperObj.label,
          helperNote: helperObj.perHelperNote,
          truckHire,
          driverBata,
          helperFee,
          tollResult,
          approxToll,
          gstAmount,
          totalFare,
          isDistanceVerified: Boolean(oneWayKm),
        };
      }

      // Chennai Local Shifting: Transparent Distance-Based Market Formula
      // ₹650 Base (includes first 5 km + 60 mins free loading/unloading) + ₹35/km beyond 5 km. Zero surge.
      const effectiveKm = oneWayKm || 10;
      const extraKm = Math.max(0, effectiveKm - MINI_TRUCK_TARIFF.localIncludedKm);
      const extraKmCost = roundToNearest10(extraKm * MINI_TRUCK_TARIFF.localExtraKmRate);
      const truckHire = MINI_TRUCK_TARIFF.localBaseFare + extraKmCost;
      const helperFee = helperObj.localFee;

      const tollResult = calculateExactRouteToll({
        plazas: routeData?.plazas || null,
        verified: Boolean(routeData?.verified),
        destinationText: cleanDrop,
        originText: cleanPickup || 'Chennai',
        vehicleNameOrId: 'Bada Dost LCV', // Official NHAI Class 5 LCV FASTag
        tripType: 'oneway',
        days: 1,
      });
      const approxToll = tollResult?.verified && tollResult.exactToll > 0 ? tollResult.exactToll : 0;

      const subtotal = truckHire + helperFee + approxToll;
      const gstAmount = needGst ? Math.round(subtotal * 0.05) : 0;
      const totalFare = subtotal + gstAmount;

      return {
        mode: 'local',
        badge: 'Chennai Local Shifting',
        routeLabel: `${formatRouteEndpoint(cleanPickup)} → ${formatRouteEndpoint(cleanDrop)}`,
        formulaNote: `₹${MINI_TRUCK_TARIFF.localBaseFare} base (first ${MINI_TRUCK_TARIFF.localIncludedKm} km + ${MINI_TRUCK_TARIFF.localFreeLoadingMins}m free loading) + ₹${MINI_TRUCK_TARIFF.localExtraKmRate}/km • Zero surge`,
        advanceAmount: MINI_TRUCK_TARIFF.localAdvance,
        oneWayKm,
        baseKm: MINI_TRUCK_TARIFF.localIncludedKm,
        baseFare: MINI_TRUCK_TARIFF.localBaseFare,
        extraKm,
        extraPerKm: MINI_TRUCK_TARIFF.localExtraKmRate,
        extraKmCost,
        durationLabel: durationMinutes > 0 ? formatRealisticLegDuration(durationMinutes) : '',
        loadLabel: loadObj.label,
        helperLabel: helperObj.label,
        helperNote: helperObj.perHelperNote,
        truckHire,
        driverBata: 0,
        helperFee,
        tollResult,
        approxToll,
        gstAmount,
        totalFare,
        isDistanceVerified: Boolean(oneWayKm),
      };
    }

    if (activeDoor === 'day') {
      const pkg = DAY_PACKAGES.find((p) => p.value === dayPkg) || DAY_PACKAGES[1];
      const gstAmount = needGst ? Math.round(pkg.baseFare * 0.05) : 0;
      const totalFare = pkg.baseFare + gstAmount;
      return {
        mode: 'day',
        badge: pkg.shortLabel,
        routeLabel: `Reporting: ${formatRouteEndpoint(dayArea.trim())}`,
        formulaNote: `All-Inclusive (Truck + Driver + Fuel) • ${pkg.hours} / ${pkg.km} km • Extra: ₹${pkg.extraKm}/km, ₹${pkg.extraHr}/hr`,
        advanceAmount: MINI_TRUCK_TARIFF.localAdvance,
        pkg,
        purpose: dayPurpose,
        gstAmount,
        totalFare,
      };
    }

    const sched = B2B_SCHEDULES.find((s) => s.value === b2bSchedule) || B2B_SCHEDULES[0];
    const gstAmount = needGst ? Math.round(sched.baseFare * 0.05) : 0;
    const totalFare = sched.baseFare + gstAmount;
    return {
      mode: 'b2b',
      badge: 'Business Contract',
      routeLabel: `Hub: ${formatRouteEndpoint(b2bArea.trim())}`,
      formulaNote: 'Dedicated truck + verified commercial driver + fuel • Monthly GST billing & signed POD',
      advanceAmount: 0,
      sched,
      industry: b2bIndustry,
      gstAmount,
      totalFare,
    };
  }, [
    activeDoor,
    pickup,
    drop,
    routeData,
    loadType,
    helpers,
    outstationDays,
    needGst,
    dayArea,
    dayPkg,
    dayPurpose,
    b2bArea,
    b2bSchedule,
    b2bIndustry,
  ]);

  // Live Schema.org JSON-LD Offer + UnitPriceSpecification for the active Rate Summary
  const liveOfferSchema = useMemo(() => {
    if (viewMode !== 'results' || !(summary.totalFare > 0)) return null;
    const specs = [];

    if (activeDoor === 'trip' && summary.mode === 'local') {
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: `Base Fare (First ${summary.baseKm} km + ${MINI_TRUCK_TARIFF.localFreeLoadingMins} min free loading)`,
        price: summary.baseFare,
        priceCurrency: 'INR',
        unitCode: 'KMT',
        referenceQuantity: { '@type': 'QuantitativeValue', value: summary.baseKm, unitCode: 'KMT' },
      });
      if (summary.extraKm > 0) {
        specs.push({
          '@type': 'UnitPriceSpecification',
          name: `Extra Distance (${summary.extraKm} km × ₹${summary.extraPerKm}/km)`,
          price: summary.extraKmCost,
          priceCurrency: 'INR',
          unitCode: 'KMT',
          referenceQuantity: { '@type': 'QuantitativeValue', value: summary.extraKm, unitCode: 'KMT' },
        });
      }
      if (summary.helperFee > 0) {
        specs.push({
          '@type': 'UnitPriceSpecification',
          name: summary.helperLabel,
          price: summary.helperFee,
          priceCurrency: 'INR',
        });
      }
    } else if (activeDoor === 'trip' && summary.mode === 'outstation') {
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: `Outstation Truck Hire (${summary.billedKm} km @ ₹${MINI_TRUCK_TARIFF.outstationRatePerKm}/km)`,
        price: summary.truckHire,
        priceCurrency: 'INR',
        unitCode: 'KMT',
        referenceQuantity: { '@type': 'QuantitativeValue', value: summary.billedKm, unitCode: 'KMT' },
      });
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: `Driver Bata (${summary.days} Days × ₹${MINI_TRUCK_TARIFF.outstationBataPerDay})`,
        price: summary.driverBata,
        priceCurrency: 'INR',
        unitCode: 'DAY',
        referenceQuantity: { '@type': 'QuantitativeValue', value: summary.days, unitCode: 'DAY' },
      });
      if (summary.helperFee > 0) {
        specs.push({
          '@type': 'UnitPriceSpecification',
          name: summary.helperLabel,
          price: summary.helperFee,
          priceCurrency: 'INR',
        });
      }
    } else if (activeDoor === 'day') {
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: summary.pkg.label,
        price: summary.pkg.baseFare,
        priceCurrency: 'INR',
        unitCode: 'HUR',
        referenceQuantity: { '@type': 'QuantitativeValue', value: summary.pkg.minHours, unitCode: 'HUR' },
      });
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: 'Extra Hour Rate',
        price: summary.pkg.extraHr,
        priceCurrency: 'INR',
        unitCode: 'HUR',
      });
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: 'Extra Distance Rate',
        price: summary.pkg.extraKm,
        priceCurrency: 'INR',
        unitCode: 'KMT',
      });
    } else if (activeDoor === 'b2b') {
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: summary.sched.label,
        price: summary.sched.baseFare,
        priceCurrency: 'INR',
        unitCode: 'MON',
      });
    }

    if (summary.approxToll > 0) {
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: `Est. NHAI FASTag Tolls (${summary.tollResult?.plazaCount || 1} Plazas • LCV Actuals)`,
        price: summary.approxToll,
        priceCurrency: 'INR',
      });
    }

    if (needGst && summary.gstAmount > 0) {
      specs.push({
        '@type': 'UnitPriceSpecification',
        name: 'GST Tax (5% Invoice)',
        price: summary.gstAmount,
        priceCurrency: 'INR',
      });
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'Offer',
      name: `Bada Dost i4 Open-Body Mini Truck — ${summary.routeLabel}`,
      description: summary.formulaNote,
      price: summary.totalFare,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      url: 'https://kalidasstravels.in/mini-truck-rental-chennai/',
      priceSpecification: specs,
      seller: {
        '@type': 'MovingCompany',
        '@id': 'https://kalidasstravels.in/mini-truck-rental-chennai/#service',
        name: 'Kalidass Travels — Bada Dost i4 Mini Truck Rental Chennai',
        telephone: '+91-89395-39211',
      },
    };
  }, [viewMode, activeDoor, summary, needGst]);

  const formattedQuoteRef = useMemo(
    () => (quoteRefId ? formatWhatsAppRefId(quoteRefId) : ''),
    [quoteRefId]
  );

  const whatsappUrl = useMemo(() => {
    const cleanRef = formattedQuoteRef;
    const refLine = cleanRef ? `\nRef: ${String(cleanRef).replace(/^#/, '')}` : '';
    const totalFareNum = Number(summary.totalFare || 0);
    const advNum = Number(summary.advanceAmount || 0);
    const balNum = Math.max(0, totalFareNum - advNum);
    const fareFormatted = `₹${totalFareNum.toLocaleString('en-IN')}`;
    const advanceFormatted = `₹${advNum.toLocaleString('en-IN')}`;
    const balanceFormatted = `₹${balNum.toLocaleString('en-IN')}`;
    const gstLine =
      needGst && summary.gstAmount > 0 ? `\nGST (5%): ₹${summary.gstAmount.toLocaleString('en-IN')}` : '';
    const gstinLine = needGst && companyGstin.trim() ? `\nGSTIN: ${companyGstin.trim()}` : '';

    if (activeDoor === 'day') {
      const pkgBaseLine = gstLine
        ? `Package: ₹${summary.pkg.baseFare.toLocaleString('en-IN')}${gstLine}${gstinLine}\n`
        : '';

      const msg = `*KALIDASS TRAVELS — QUOTATION*${refLine}

*TRIP*
Local: ${summary.pkg.hours} / ${summary.pkg.km} km (Driver & Fuel Inc.)
Location: ${dayArea.trim()}
Truck: Bada Dost i4 (9.8 ft • 1,860 kg)
Purpose: ${dayPurpose}

*FARE DETAILS*
${pkgBaseLine}*Total Fare: ${fareFormatted}*
Extra: ₹${summary.pkg.extraKm}/km | ₹${summary.pkg.extraHr}/hr
Night Duty (10 PM–6 AM): ₹300 bata
Rain Cover & Ropes: Included Free
Tolls & Parking: Actuals

*PAYMENT*
Advance: ${advanceFormatted}
UPI: saravn.appu@okhdfcbank
Balance: *${balanceFormatted} + Toll & Parking*`;

      return buildWhatsAppUrl(msg);
    }

    if (activeDoor === 'trip') {
      const routeText = `${pickup.trim()} → ${drop.trim()}`;
      const isOutstation = summary.mode === 'outstation';
      const distLine = summary.oneWayKm
        ? isOutstation
          ? `\nDistance: ~${summary.oneWayKm} km one-way (~${summary.roundTripKm} km RT • Billed ${summary.billedKm} km)`
          : `\nDistance: ~${summary.oneWayKm} km (Google Maps)`
        : '';
      const durationLine = isOutstation
        ? `\nDuration: ${summary.days} ${summary.days === 1 ? 'Day' : 'Days'}`
        : '';

      const fareItems = isOutstation
        ? [
            `Truck Hire (${summary.billedKm} km @ ₹${MINI_TRUCK_TARIFF.outstationRatePerKm}/km): ₹${summary.truckHire.toLocaleString('en-IN')}`,
            `Driver Bata (${summary.days} ${summary.days === 1 ? 'Day' : 'Days'} × ₹${MINI_TRUCK_TARIFF.outstationBataPerDay}): ₹${summary.driverBata.toLocaleString('en-IN')}`,
            ...(summary.helperFee > 0 ? [`${summary.helperLabel}: ₹${summary.helperFee.toLocaleString('en-IN')}`] : []),
            ...(summary.approxToll > 0 && summary.tollResult?.verified
              ? [
                  `Est. FASTag Tolls (${summary.tollResult.plazaCount} ${summary.tollResult.plazaCount === 1 ? 'Plaza' : 'Plazas'}): ~₹${summary.approxToll.toLocaleString('en-IN')}`,
                ]
              : []),
          ].join('\n')
        : [
            `Base Fare (First ${summary.baseKm} km + ${MINI_TRUCK_TARIFF.localFreeLoadingMins}m loading): ₹${summary.baseFare.toLocaleString('en-IN')}`,
            ...(summary.extraKm > 0
              ? [`Distance (${summary.extraKm} km × ₹${summary.extraPerKm}/km): ₹${summary.extraKmCost.toLocaleString('en-IN')}`]
              : []),
            ...(summary.helperFee > 0 ? [`${summary.helperLabel}: ₹${summary.helperFee.toLocaleString('en-IN')}`] : []),
            ...(summary.approxToll > 0 && summary.tollResult?.verified
              ? [
                  `Est. FASTag Tolls (${summary.tollResult.plazaCount} ${summary.tollResult.plazaCount === 1 ? 'Plaza' : 'Plazas'}): ~₹${summary.approxToll.toLocaleString('en-IN')}`,
                ]
              : []),
          ].join('\n');

      const extraRule = isOutstation
        ? `Extra: ₹${MINI_TRUCK_TARIFF.outstationRatePerKm}/km | Permit & Parking: Actuals`
        : `Extra Loading: ₹${MINI_TRUCK_TARIFF.localWaitingPerHr}/hr (after 60m free)\nTolls & Parking: Actuals`;
      const balanceSuffix =
        summary.approxToll > 0
          ? ' + Parking'
          : isOutstation
          ? ' + Toll, Permit & Parking'
          : ' + Parking';

      const msg = `*KALIDASS TRAVELS — QUOTATION*${refLine}

*TRIP*
Route: ${routeText}${distLine}${durationLine}
Truck: Bada Dost i4 (9.8 ft • 1,860 kg)
Load: ${summary.loadLabel} • ${summary.helperLabel}

*FARE DETAILS*
${fareItems}${gstLine}${gstinLine}
*Total Fare: ${fareFormatted}*
${extraRule}
Rain Cover & Ropes: Included Free

*PAYMENT*
Advance: ${advanceFormatted}
UPI: saravn.appu@okhdfcbank
Balance: *${balanceFormatted}${balanceSuffix}*`;

      return buildWhatsAppUrl(msg);
    }

    const b2bGstBlock = gstLine
      ? `Contract Base: ₹${summary.sched.baseFare.toLocaleString('en-IN')}${gstLine}${gstinLine}\n`
      : '';
    const msg = `*KALIDASS TRAVELS — B2B QUOTATION*${refLine}

*CONTRACT*
Schedule: ${summary.sched.label}
Hub: ${b2bArea.trim()}
Industry: ${b2bIndustry}
Truck: Bada Dost i4 (9.8 ft • 1,860 kg • Driver & Fuel Inc.)

*FARE DETAILS*
${b2bGstBlock}*Starting Estimate: ${fareFormatted}* ${summary.sched.unitLabel}
Billing: Monthly GST Invoice & Signed POD`;

    return buildWhatsAppUrl(msg);
  }, [
    formattedQuoteRef,
    activeDoor,
    pickup,
    drop,
    summary,
    needGst,
    companyGstin,
    dayArea,
    dayPurpose,
    b2bArea,
    b2bIndustry,
  ]);

  const handleConfirmWhatsAppClick = () => {
    const usedRef = formattedQuoteRef;
    try {
      getNextQuotationId();
      setQuoteRefId(peekNextQuotationId());
    } catch (_) {}
    if (typeof window !== 'undefined' && typeof window.reportGoogleAdsConversion === 'function') {
      window.reportGoogleAdsConversion('whatsapp', {
        event_label:
          activeDoor === 'trip'
            ? summary.mode === 'outstation'
              ? 'Cargo Outstation WhatsApp Confirm'
              : 'Cargo Local Shifting WhatsApp Confirm'
            : activeDoor === 'day'
            ? 'Cargo Day Rental WhatsApp Confirm'
            : 'Cargo Monthly B2B WhatsApp Confirm',
        value: summary.totalFare || 950,
        quoteId: usedRef,
        service_category: 'bada_dost_i4_open_body',
      });
    }
  };

  const handleCallDispatchClick = () => {
    if (typeof window !== 'undefined' && typeof window.reportGoogleAdsConversion === 'function') {
      window.reportGoogleAdsConversion('call', {
        event_label: `Cargo Dispatch Call (${activeDoor})`,
        value: summary.totalFare || 950,
        quoteId: formattedQuoteRef,
        service_category: 'bada_dost_i4_open_body',
      });
    }
  };

  // Reusable Expandable NHAI Plaza-by-Plaza Toll Row (mirrors BookingEngine.jsx)
  const renderVerifiedTollRow = () => {
    const tollResult = summary?.tollResult;
    const displayTollAmt = summary?.approxToll || 0;
    if (!tollResult?.verified || !(displayTollAmt > 0)) return null;

    const unitWord = tollResult.plazaCount === 1 ? 'Plaza' : 'Plazas';
    const labelText = `Tolls (${tollResult.plazaCount} ${unitWord})`;

    return (
      <div
        className="py-0.5"
        itemProp="priceSpecification"
        itemScope
        itemType="https://schema.org/UnitPriceSpecification"
      >
        <meta itemProp="priceCurrency" content="INR" />
        <meta itemProp="price" content={String(displayTollAmt)} />
        <button
          type="button"
          onClick={() => setShowTollBreakdown((prev) => !prev)}
          aria-expanded={showTollBreakdown}
          className="w-full flex justify-between items-center text-left group cursor-pointer rounded hover:bg-slate-100/70 transition-colors"
          title="Click to view NHAI toll plazas and LCV Class 5 pricing breakdown"
        >
          <span
            itemProp="name"
            className="inline-flex items-center gap-1 text-slate-700 font-medium underline decoration-dotted underline-offset-4 decoration-slate-400 group-hover:text-blue-600"
          >
            {labelText}
            <span className="text-[10px] text-blue-600 font-semibold">
              {showTollBreakdown ? '▲' : '▼'}
            </span>
          </span>
          <span className="font-bold text-slate-900 font-mono text-right whitespace-nowrap">
            <span className="text-[11px] font-medium text-slate-500 font-sans mr-1">(approx)</span>
            <span>₹{displayTollAmt.toLocaleString('en-IN')}</span>
          </span>
        </button>

        {showTollBreakdown && Array.isArray(tollResult.plazaBreakdown) && tollResult.plazaBreakdown.length > 0 && (
          <div className="mt-1.5 rounded-lg border border-blue-200/80 bg-blue-50/60 px-2.5 py-2 text-[11px] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-blue-800">
              <span>{tollResult.tollClassLabel}</span>
              <span>{tollResult.returnRule}</span>
            </div>
            {tollResult.plazaBreakdown.map((plaza, idx) => (
              <div
                key={plaza.id || idx}
                className="flex items-start justify-between gap-2 border-t border-blue-200/50 pt-1"
              >
                <div>
                  <div className="font-semibold text-slate-800">{plaza.name}</div>
                  <div className="text-[10px] text-slate-500">
                    {plaza.highway} • Single ₹{plaza.single} • 24h Return ₹{plaza.return24h}
                  </div>
                </div>
                <span className="font-bold font-mono text-slate-900 shrink-0">
                  ₹{plaza.applied?.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
            <div className="text-[10px] text-slate-600 border-t border-blue-200/50 pt-1">
              Verified NHAI FASTag estimate (Google Routes polyline) — paid at actuals as per receipt.
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className="bg-m3-surface-container-lowest text-m3-on-surface rounded-3xl shadow-m3-3 p-4 sm:p-6 flex-1 flex flex-col justify-between"
    >
      <p className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </p>

      <div>
        <div className="text-center font-extrabold font-heading text-base sm:text-lg text-m3-on-surface mb-3.5">
          Book Your Open-Body Mini Truck
        </div>

        {/* M3 Segmented 3-Tab Switcher (Filled Tonal Active State per M3 1-Primary-CTA Rule) */}
        <div
          role="tablist"
          aria-label="Booking Mode"
          className="grid grid-cols-3 gap-1 p-1 rounded-m3-full bg-m3-surface-container-low border border-m3-outline-variant mb-4"
        >
          {[
            { id: 'trip', label: 'Trip / Shifting', Icon: Home },
            { id: 'day', label: 'Half / Full Day', Icon: Clock },
            { id: 'b2b', label: 'Monthly Business', Icon: Building2 },
          ].map(({ id, label, Icon }) => {
            const isSelected = activeDoor === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleDoorSwitch(id)}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-m3-full text-xs font-sans transition-all cursor-pointer min-h-[40px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isSelected
                    ? 'bg-blue-50 text-blue-900 border-blue-300 font-semibold shadow-2xs'
                    : 'bg-transparent border-transparent text-m3-on-surface-variant hover:text-m3-on-surface font-medium'
                }`}
              >
                {isSelected ? (
                  <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                ) : (
                  <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
                )}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {validationError && viewMode === 'form' && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 px-3 py-2.5 rounded-m3-md bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold"
          >
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {/* ============================================================
            VIEW 1: INPUT FORM (Trip / Shifting | Half/Full Day | B2B)
           ============================================================ */}
        {viewMode === 'form' && (
          <>
            {activeDoor === 'trip' && (
              <form onSubmit={handleTripSubmit} className="space-y-3" noValidate>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="mt-pickup" className="block text-xs font-bold text-m3-on-surface-variant font-sans">
                      Pickup Location
                    </label>
                    <button
                      type="button"
                      onClick={() => handleUseCurrentLocation('pickup')}
                      disabled={locatingField === 'pickup'}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      {locatingField === 'pickup' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{locatingField === 'pickup' ? 'Locating...' : 'Use current location'}</span>
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="mt-pickup"
                      name="pickup"
                      ref={pickupInputRef}
                      type="text"
                      required
                      autoComplete="off"
                      data-autocomplete-input="true"
                      value={pickup}
                      onFocus={handleInputFocus}
                      onChange={(e) => {
                        setPickup(e.target.value);
                        setPickupCoords(null);
                        setRouteData(null);
                        if (invalidField === 'pickup') {
                          setInvalidField('');
                          setValidationError('');
                        }
                      }}
                      aria-invalid={invalidField === 'pickup' ? 'true' : undefined}
                      placeholder="Enter pickup area (e.g. Medavakkam, Tambaram)"
                      className={`w-full pl-3.5 pr-20 min-h-[48px] text-sm rounded-m3-lg border bg-m3-surface text-m3-on-surface placeholder-slate-400 focus:outline-none focus:ring-2 transition-all font-sans ${
                        invalidField === 'pickup'
                          ? 'border-2 border-amber-600 ring-2 ring-amber-400/40 bg-amber-50/30 focus:ring-amber-500/30'
                          : guidedFocusField === 'pickup'
                          ? 'border-2 border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/20'
                          : 'border-m3-outline-variant focus:border-blue-600 focus:ring-blue-600/20'
                      }`}
                    />
                    <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
                      {pickup && (
                        <button
                          type="button"
                          onClick={() => {
                            setPickup('');
                            setPickupCoords(null);
                            setRouteData(null);
                            focusFieldSafely(pickupInputRef, { allowTouchKeyboard: true, announce: 'Pickup cleared.' });
                          }}
                          aria-label="Clear pickup location"
                          className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer text-xs rounded-full"
                        >
                          ✕
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openMapPicker('pickup', pickup)}
                        title="Pinpoint pickup on map"
                        aria-label="Pinpoint pickup location on map"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="mt-drop" className="block text-xs font-bold text-m3-on-surface-variant font-sans">
                      Drop Area / City
                    </label>
                    {pickup.trim() && drop.trim() && (
                      <button
                        type="button"
                        onClick={handleSwapLocations}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                        <span>Swap</span>
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="mt-drop"
                      name="drop"
                      ref={dropInputRef}
                      type="text"
                      required
                      autoComplete="off"
                      data-autocomplete-input="true"
                      value={drop}
                      onFocus={handleInputFocus}
                      onChange={(e) => {
                        setDrop(e.target.value);
                        setDropCoords(null);
                        setRouteData(null);
                        if (invalidField === 'drop') {
                          setInvalidField('');
                          setValidationError('');
                        }
                      }}
                      aria-invalid={invalidField === 'drop' ? 'true' : undefined}
                      placeholder="Enter drop area or city (e.g. Velachery, OMR, Bengaluru)"
                      className={`w-full pl-3.5 pr-20 min-h-[48px] text-sm rounded-m3-lg border bg-m3-surface text-m3-on-surface placeholder-slate-400 focus:outline-none focus:ring-2 transition-all font-sans ${
                        invalidField === 'drop'
                          ? 'border-2 border-amber-600 ring-2 ring-amber-400/40 bg-amber-50/30 focus:ring-amber-500/30'
                          : guidedFocusField === 'drop'
                          ? 'border-2 border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/20'
                          : 'border-m3-outline-variant focus:border-blue-600 focus:ring-blue-600/20'
                      }`}
                    />
                    <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
                      {drop && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrop('');
                            setDropCoords(null);
                            setRouteData(null);
                            focusFieldSafely(dropInputRef, { allowTouchKeyboard: true, announce: 'Drop cleared.' });
                          }}
                          aria-label="Clear drop location"
                          className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer text-xs rounded-full"
                        >
                          ✕
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openMapPicker('drop', drop)}
                        title="Pinpoint drop on map"
                        aria-label="Pinpoint drop location on map"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Single-Row Scrollable Quick Drop Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
                  <span className="text-[11px] font-bold text-m3-on-surface-variant uppercase shrink-0 mr-0.5">
                    Popular:
                  </span>
                  {TRIP_DROP_CHIPS.map((place) => {
                    const isActive = drop.toLowerCase().startsWith(place.toLowerCase());
                    return (
                      <button
                        key={place}
                        type="button"
                        onClick={() => handleTripDropChip(place)}
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-m3-full border text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-50 text-blue-900 border-blue-400 font-semibold'
                            : 'border-m3-outline-variant bg-m3-surface-container-lowest hover:border-blue-400 text-m3-on-surface font-medium'
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3 text-blue-700 shrink-0" aria-hidden="true" />}
                        <span>{place}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="mt-load" className="block text-xs font-bold text-m3-on-surface-variant mb-1 font-sans">
                      What Are You Moving?
                    </label>
                    <select
                      id="mt-load"
                      name="loadType"
                      value={loadType}
                      onChange={(e) => setLoadType(e.target.value)}
                      className="w-full px-3 py-2.5 min-h-[46px] text-xs sm:text-sm rounded-m3-lg border border-m3-outline-variant bg-m3-surface-container-lowest text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                    >
                      {LOAD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mt-crew" className="block text-xs font-bold text-m3-on-surface-variant mb-1 font-sans">
                      Need Helpers?
                    </label>
                    <select
                      id="mt-crew"
                      name="helpers"
                      value={helpers}
                      onChange={(e) => setHelpers(e.target.value)}
                      className="w-full px-3 py-2.5 min-h-[46px] text-xs sm:text-sm rounded-m3-lg border border-m3-outline-variant bg-m3-surface-container-lowest text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                    >
                      {HELPER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isCalculating}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 min-h-[48px] rounded-m3-full bg-m3-primary hover:opacity-95 text-white font-bold text-sm sm:text-base shadow-m3-1 transition-all cursor-pointer disabled:opacity-70 font-sans"
                >
                  {isCalculating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      <span>Calculating Exact Route &amp; Fare...</span>
                    </>
                  ) : (
                    <span>View Instant Fare</span>
                  )}
                </button>
              </form>
            )}

            {activeDoor === 'day' && (
              <div className="space-y-3">
                {/* 1. Single-Page 1-Tap Package Selector Pills (Matches BookingEngine Local Hourly Cabs) */}
                <fieldset className="border-0 p-0 m-0 min-w-0 w-full">
                  <legend className="block text-xs font-bold text-m3-on-surface-variant mb-1.5 font-sans">
                    Select Hourly / Day Package (Driver &amp; Fuel Included)
                  </legend>
                  <div
                    role="radiogroup"
                    aria-label="Select Hourly or Day Mini Truck Package"
                    className="flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    {DAY_PACKAGES.map((p) => {
                      const isSelected = dayPkg === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setDayPkg(p.value)}
                          className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-m3-full text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 inline-flex items-center justify-center gap-1 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                            isSelected
                              ? 'bg-blue-50 text-blue-900 border-blue-400 font-semibold shadow-2xs'
                              : 'bg-m3-surface-container-low text-slate-700 border-m3-outline-variant/80 font-medium hover:border-blue-400 hover:bg-blue-50/40'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />}
                          <span>{p.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* 2. Reporting Area + Purpose */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="mt-day-area" className="block text-xs font-bold text-m3-on-surface-variant font-sans">
                        Reporting Area / Market
                      </label>
                      <button
                        type="button"
                        onClick={() => handleUseCurrentLocation('dayArea')}
                        disabled={locatingField === 'dayArea'}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer disabled:opacity-60 rounded"
                      >
                        {locatingField === 'dayArea' ? (
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <LocateFixed className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{locatingField === 'dayArea' ? 'Locating...' : 'Use GPS'}</span>
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        id="mt-day-area"
                        name="dayArea"
                        ref={dayAreaInputRef}
                        type="text"
                        required
                        autoComplete="off"
                        data-autocomplete-input="true"
                        value={dayArea}
                        onFocus={handleInputFocus}
                        onChange={(e) => {
                          setDayArea(e.target.value);
                          setDayAreaCoords(null);
                          if (invalidField === 'dayArea') {
                            setInvalidField('');
                            setValidationError('');
                          }
                        }}
                        aria-invalid={invalidField === 'dayArea' ? 'true' : undefined}
                        placeholder="e.g. Koyambedu, Parrys, Guindy"
                        className={`w-full pl-3 pr-16 min-h-[44px] text-xs sm:text-sm rounded-m3-lg border bg-m3-surface text-m3-on-surface placeholder-slate-400 focus:outline-none focus:ring-2 transition-all font-sans ${
                          invalidField === 'dayArea'
                            ? 'border-2 border-amber-600 ring-2 ring-amber-400/40 bg-amber-50/30'
                            : 'border-m3-outline-variant focus:border-blue-600 focus:ring-blue-600/20'
                        }`}
                      />
                      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
                        {dayArea && (
                          <button
                            type="button"
                            onClick={() => {
                              setDayArea('');
                              setDayAreaCoords(null);
                              focusFieldSafely(dayAreaInputRef, { allowTouchKeyboard: true });
                            }}
                            aria-label="Clear reporting area"
                            className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer text-xs rounded-full"
                          >
                            ✕
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openMapPicker('dayArea', dayArea)}
                          title="Pinpoint reporting area on map"
                          aria-label="Pinpoint reporting area on map"
                          className="w-7 h-7 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="sm:col-span-5">
                    <label htmlFor="mt-day-use" className="block text-xs font-bold text-m3-on-surface-variant mb-1 font-sans">
                      Purpose / Material
                    </label>
                    <select
                      id="mt-day-use"
                      name="dayPurpose"
                      value={dayPurpose}
                      onChange={(e) => setDayPurpose(e.target.value)}
                      className="w-full px-2.5 py-2 min-h-[44px] text-xs sm:text-sm rounded-m3-lg border border-m3-outline-variant bg-m3-surface-container-lowest text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                    >
                      {DAY_PURPOSES.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Quick Market Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
                  <span className="text-[11px] font-bold text-m3-on-surface-variant uppercase shrink-0 mr-0.5">
                    Markets:
                  </span>
                  {DAY_HUB_CHIPS.map((hub) => {
                    const isActive = dayArea.toLowerCase().startsWith(hub.toLowerCase());
                    return (
                      <button
                        key={hub}
                        type="button"
                        onClick={() => {
                          setDayArea(`${hub}, Chennai`);
                          setDayAreaCoords(null);
                          setValidationError('');
                          setInvalidField('');
                        }}
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-m3-full border text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-50 text-blue-900 border-blue-400 font-semibold'
                            : 'border-m3-outline-variant bg-m3-surface-container-lowest hover:border-blue-400 text-m3-on-surface font-medium'
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3 text-blue-700 shrink-0" aria-hidden="true" />}
                        <span>{hub}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 3. Inline Live Quotation Summary Card (Single-Page Local Experience) */}
                <div
                  id="day-inline-rate-summary"
                  className="rounded-m3-lg border border-m3-outline-variant/80 bg-white p-3 sm:p-3.5 space-y-1.5 text-xs sm:text-sm shadow-2xs"
                  itemScope
                  itemType="https://schema.org/Offer"
                >
                  <meta itemProp="priceCurrency" content="INR" />
                  <meta itemProp="price" content={String(summary.totalFare)} />
                  <link itemProp="availability" href="https://schema.org/InStock" />

                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 pb-1 border-b border-dashed border-m3-outline-variant/70">
                    <span className="inline-flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                      <span>Kalidass Quotation{formattedQuoteRef ? ` • ${formattedQuoteRef}` : ''}</span>
                    </span>
                    <span className="text-slate-700 font-semibold normal-case">9.8 ft • 1,860 kg</span>
                  </div>

                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-700 font-medium">
                      Bada Dost i4 ({summary.pkg.hours} / {summary.pkg.km} km • Driver &amp; Fuel Inc.)
                    </span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{summary.pkg.baseFare.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 text-xs text-slate-600">
                    <span>Extra beyond package</span>
                    <span className="font-semibold">
                      ₹{summary.pkg.extraKm}/km • ₹{summary.pkg.extraHr}/hr
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 text-[11px] text-emerald-700 font-medium">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Rain Cover &amp; Ropes • Zero Daytime Ban</span>
                    </span>
                    <span className="font-bold">Included Free</span>
                  </div>

                  {needGst && summary.gstAmount > 0 && (
                    <div className="flex justify-between items-center py-0.5 text-blue-700 font-medium">
                      <span>GST Tax (5% Invoice)</span>
                      <span className="font-bold font-mono">+₹{summary.gstAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  <div className="pt-1.5 pb-0.5 border-t border-dashed border-m3-outline-variant/70">
                    <label htmlFor="mt-day-need-gst" className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        id="mt-day-need-gst"
                        name="needGst"
                        type="checkbox"
                        checked={needGst}
                        onChange={(e) => setNeedGst(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-slate-800">Need GST Invoice (+5%)</span>
                    </label>
                    {needGst && (
                      <input
                        id="mt-day-company-gstin"
                        name="companyGstin"
                        type="text"
                        value={companyGstin}
                        onChange={(e) => setCompanyGstin(e.target.value)}
                        placeholder="Company Name / GSTIN (Optional)"
                        aria-label="Company Name / GSTIN (Optional)"
                        className="mt-1.5 w-full text-xs px-2.5 py-1.5 rounded-m3-sm border border-m3-outline-variant bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                      />
                    )}
                  </div>

                  {/* Solid Total Line (Midnight Onyx Slate #111827 — NEVER Red) */}
                  <div className="pt-2 border-t border-m3-outline-variant/80 flex justify-between items-baseline">
                    <div>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 block">Total Package Fare</span>
                      <span className="text-[10.5px] text-slate-500">Night duty (10 PM–6 AM): ₹300 bata</span>
                    </div>
                    <div className="text-right">
                      <span className="text-lg sm:text-2xl font-black text-slate-900 font-heading block">
                        ₹{summary.totalFare.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 block">
                        + Parking &amp; tolls as per actual
                      </span>
                    </div>
                  </div>

                  {/* Advance & Net Balance Split */}
                  <div className="pt-1.5 border-t border-dashed border-m3-outline-variant/60 space-y-0.5 text-xs">
                    <div className="flex justify-between items-center text-slate-700">
                      <span>Advance (UPI: <code>saravn.appu@okhdfcbank</code>)</span>
                      <span className="font-bold font-mono text-slate-900">
                        ₹{summary.advanceAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-slate-900 font-bold">
                      <span>Net Balance Payable at Trip End</span>
                      <span className="font-extrabold font-mono text-slate-900">
                        ₹{Math.max(0, summary.totalFare - summary.advanceAmount).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Direct Single-Page WhatsApp Confirm CTA */}
                <div className="space-y-1">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    data-direct-whatsapp="true"
                    data-ads-tracked="true"
                    onClick={handleDayWhatsAppConfirm}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-sm shadow-m3-1 hover:shadow-m3-2 hover:-translate-y-0.5 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366]"
                  >
                    <WhatsAppIcon variant="white" className="w-5 h-5 shrink-0" />
                    <span>Confirm on WhatsApp</span>
                  </a>
                  <div className="text-center">
                    <a
                      href={`tel:${WHATSAPP_CONFIG.phone}`}
                      data-ads-tracked="true"
                      onClick={handleCallDispatchClick}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 py-0.5 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Or call Dispatch Desk: {WHATSAPP_CONFIG.formattedPhone}</span>
                    </a>
                  </div>
                </div>
              </div>
            )}

            {activeDoor === 'b2b' && (
              <form onSubmit={handleB2bSubmit} className="space-y-3" noValidate>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="mt-b2b-area" className="block text-xs font-bold text-m3-on-surface-variant font-sans">
                      Company / Industrial Hub
                    </label>
                    <button
                      type="button"
                      onClick={() => handleUseCurrentLocation('b2bArea')}
                      disabled={locatingField === 'b2bArea'}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer disabled:opacity-60 rounded"
                    >
                      {locatingField === 'b2bArea' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{locatingField === 'b2bArea' ? 'Locating...' : 'Use current location'}</span>
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="mt-b2b-area"
                      name="b2bArea"
                      ref={b2bAreaInputRef}
                      type="text"
                      required
                      autoComplete="off"
                      data-autocomplete-input="true"
                      value={b2bArea}
                      onFocus={handleInputFocus}
                      onChange={(e) => {
                        setB2bArea(e.target.value);
                        setB2bAreaCoords(null);
                        if (invalidField === 'b2bArea') {
                          setInvalidField('');
                          setValidationError('');
                        }
                      }}
                      aria-invalid={invalidField === 'b2bArea' ? 'true' : undefined}
                      placeholder="e.g. Ambattur, Sriperumbudur, Oragadam"
                      className={`w-full pl-3.5 pr-20 min-h-[48px] text-sm rounded-m3-lg border bg-m3-surface text-m3-on-surface placeholder-slate-400 focus:outline-none focus:ring-2 transition-all font-sans ${
                        invalidField === 'b2bArea'
                          ? 'border-2 border-amber-600 ring-2 ring-amber-400/40 bg-amber-50/30'
                          : 'border-m3-outline-variant focus:border-blue-600 focus:ring-blue-600/20'
                      }`}
                    />
                    <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
                      {b2bArea && (
                        <button
                          type="button"
                          onClick={() => {
                            setB2bArea('');
                            setB2bAreaCoords(null);
                            focusFieldSafely(b2bAreaInputRef, { allowTouchKeyboard: true });
                          }}
                          aria-label="Clear company hub"
                          className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer text-xs rounded-full"
                        >
                          ✕
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openMapPicker('b2bArea', b2bArea)}
                        title="Pinpoint hub on map"
                        aria-label="Pinpoint company hub on map"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
                  <span className="text-[11px] font-bold text-m3-on-surface-variant uppercase shrink-0 mr-0.5">
                    Hubs:
                  </span>
                  {B2B_HUB_CHIPS.map((hub) => {
                    const isActive = b2bArea.toLowerCase().startsWith(hub.toLowerCase());
                    return (
                      <button
                        key={hub}
                        type="button"
                        onClick={() => {
                          setB2bArea(hub === 'Sri City' ? 'Sri City, Andhra Pradesh' : `${hub}, Chennai`);
                          setB2bAreaCoords(null);
                          setValidationError('');
                          setInvalidField('');
                        }}
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-m3-full border text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-50 text-blue-900 border-blue-400 font-semibold'
                            : 'border-m3-outline-variant bg-m3-surface-container-lowest hover:border-blue-400 text-m3-on-surface font-medium'
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3 text-blue-700 shrink-0" aria-hidden="true" />}
                        <span>{hub}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="mt-b2b-sched" className="block text-xs font-bold text-m3-on-surface-variant mb-1 font-sans">
                      Contract Schedule
                    </label>
                    <select
                      id="mt-b2b-sched"
                      name="b2bSchedule"
                      value={b2bSchedule}
                      onChange={(e) => setB2bSchedule(e.target.value)}
                      className="w-full px-3 py-2.5 min-h-[46px] text-xs sm:text-sm rounded-m3-lg border border-m3-outline-variant bg-m3-surface-container-lowest text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                    >
                      {B2B_SCHEDULES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mt-b2b-ind" className="block text-xs font-bold text-m3-on-surface-variant mb-1 font-sans">
                      Industry / Cargo
                    </label>
                    <select
                      id="mt-b2b-ind"
                      name="b2bIndustry"
                      value={b2bIndustry}
                      onChange={(e) => setB2bIndustry(e.target.value)}
                      className="w-full px-3 py-2.5 min-h-[46px] text-xs sm:text-sm rounded-m3-lg border border-m3-outline-variant bg-m3-surface-container-lowest text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-blue-600 font-sans"
                    >
                      {B2B_INDUSTRIES.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 min-h-[48px] rounded-m3-full bg-m3-primary hover:opacity-95 text-white font-bold text-sm sm:text-base shadow-m3-1 transition-all cursor-pointer font-sans"
                >
                  <span>View Monthly Estimate</span>
                </button>

                <p className="text-center text-xs font-medium text-m3-on-surface-variant font-sans">
                  From ₹68,000/mo (26 days) • Proper GST bill &amp; delivery proof included
                </p>
              </form>
            )}
          </>
        )}

        {/* ============================================================
            VIEW 2: TRANSPARENT RATE SUMMARY + LIVE SCHEMA.ORG OFFER
           ============================================================ */}
        {viewMode === 'results' && (
          <div
            ref={summaryTopRef}
            className="space-y-3 animate-in fade-in duration-200"
            itemScope
            itemType="https://schema.org/Offer"
          >
            <meta itemProp="priceCurrency" content="INR" />
            <meta itemProp="price" content={String(summary.totalFare)} />
            <meta itemProp="availability" content="https://schema.org/InStock" />
            {liveOfferSchema && (
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(liveOfferSchema) }}
              />
            )}

            {/* 1. Structured Journey Summary Header + Edit Button */}
            <div className="p-3 rounded-m3-lg bg-slate-50 border border-m3-outline-variant/80 space-y-2">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-start gap-1.5 text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                    <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span itemProp="name" className="line-clamp-2">{summary.routeLabel}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-slate-600">
                    <span className="text-blue-700 font-semibold">{summary.badge}</span>
                    {activeDoor === 'trip' && summary.oneWayKm && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span>
                          {summary.mode === 'outstation'
                            ? `~${summary.oneWayKm} km one-way (~${summary.roundTripKm} km RT)`
                            : `~${summary.oneWayKm} km (Google Maps)`}
                        </span>
                      </>
                    )}
                    {activeDoor === 'trip' && summary.durationLabel && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span className="inline-flex items-center gap-1 text-slate-700 font-semibold">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{summary.durationLabel}</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className="inline-flex items-center gap-1 min-h-[32px] px-3 py-1 text-xs font-bold text-blue-600 bg-white border border-blue-200 rounded-m3-full hover:bg-blue-50 active:scale-95 transition-all cursor-pointer shrink-0 shadow-2xs"
                >
                  <Edit2 className="w-3 h-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </div>

              {activeDoor === 'trip' && (
                <div className="pt-2 border-t border-m3-outline-variant/60 grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="mt-res-load" className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Load Type
                    </label>
                    <select
                      id="mt-res-load"
                      name="resLoadType"
                      value={loadType}
                      onChange={(e) => setLoadType(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-m3-sm border border-m3-outline-variant bg-white text-slate-900 font-medium focus:outline-none focus:border-blue-600"
                    >
                      {LOAD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mt-res-crew" className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Helpers
                    </label>
                    <select
                      id="mt-res-crew"
                      name="resHelpers"
                      value={helpers}
                      onChange={(e) => setHelpers(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-m3-sm border border-m3-outline-variant bg-white text-slate-900 font-medium focus:outline-none focus:border-blue-600"
                    >
                      {HELPER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {summary.mode === 'outstation' && (
                    <div className="col-span-2 flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-600">Trip Duration (Days):</span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setOutstationDays((d) => Math.max(1, d - 1))}
                          disabled={outstationDays <= 1}
                          aria-label="Decrease days"
                          className="w-7 h-7 rounded-full border border-m3-outline-variant bg-white text-slate-800 font-bold text-sm flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="text-xs font-bold text-slate-900 min-w-[44px] text-center">
                          {outstationDays} {outstationDays === 1 ? 'Day' : 'Days'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOutstationDays((d) => Math.min(10, d + 1))}
                          aria-label="Increase days"
                          className="w-7 h-7 rounded-full border border-m3-outline-variant bg-white text-slate-800 font-bold text-sm flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeDoor === 'day' && (
                <div className="pt-2 border-t border-m3-outline-variant/60 flex flex-wrap gap-1.5">
                  {DAY_PACKAGES.map((p) => {
                    const selected = dayPkg === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setDayPkg(p.value)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-m3-full text-xs border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-50 text-blue-900 border-blue-400 font-semibold'
                            : 'bg-white text-slate-700 border-m3-outline-variant font-medium hover:border-blue-400'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 text-blue-700 shrink-0" aria-hidden="true" />}
                        <span>{p.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Transparent Itemized Fare Receipt Card */}
            <div className="rounded-m3-lg border border-m3-outline-variant/80 bg-white p-3.5 space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 pb-1 border-b border-dashed border-m3-outline-variant/70">
                <span className="inline-flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>Kalidass Quotation{formattedQuoteRef ? ` • ${formattedQuoteRef}` : ''}</span>
                </span>
                <span className="text-slate-700 font-semibold normal-case">9.8 ft • 1,860 kg</span>
              </div>

              {/* Transparent Formula Banner */}
              <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-m3-sm bg-blue-50/70 border border-blue-200/70 text-[11px] text-blue-950 font-medium">
                <Info className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>How it&apos;s calculated:</strong> {summary.formulaNote}
                </span>
              </div>

              {/* Line Items: Local Trip */}
              {activeDoor === 'trip' && summary.mode === 'local' && (
                <>
                  <div
                    className="flex justify-between items-center py-0.5"
                    itemProp="priceSpecification"
                    itemScope
                    itemType="https://schema.org/UnitPriceSpecification"
                  >
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(summary.baseFare)} />
                    <span itemProp="name" className="text-slate-700 font-medium">
                      Base Fare (First {summary.baseKm} km + {MINI_TRUCK_TARIFF.localFreeLoadingMins}m loading)
                    </span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{summary.baseFare.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {summary.extraKm > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(summary.extraKmCost)} />
                      <span itemProp="name" className="text-slate-700 font-medium">
                        Distance ({summary.extraKm} km × ₹{summary.extraPerKm}/km)
                      </span>
                      <span className="font-bold text-slate-900 font-mono">
                        ₹{summary.extraKmCost.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {summary.helperFee > 0 && (
                    <div
                      className="flex justify-between items-center py-0.5"
                      itemProp="priceSpecification"
                      itemScope
                      itemType="https://schema.org/UnitPriceSpecification"
                    >
                      <meta itemProp="priceCurrency" content="INR" />
                      <meta itemProp="price" content={String(summary.helperFee)} />
                      <span itemProp="name" className="text-slate-700 font-medium">
                        {summary.helperLabel} ({summary.helperNote})
                      </span>
                      <span className="font-bold text-slate-900 font-mono">
                        ₹{summary.helperFee.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {renderVerifiedTollRow()}
                  <div className="flex justify-between items-center py-0.5 text-[11px] text-slate-600">
                    <span>Extra loading/waiting (after {MINI_TRUCK_TARIFF.localFreeLoadingMins}m free)</span>
                    <span className="font-semibold">₹{MINI_TRUCK_TARIFF.localWaitingPerHr}/hr</span>
                  </div>
                </>
              )}

              {/* Line Items: Outstation Trip */}
              {activeDoor === 'trip' && summary.mode === 'outstation' && (
                <>
                  <div
                    className="flex justify-between items-center py-0.5"
                    itemProp="priceSpecification"
                    itemScope
                    itemType="https://schema.org/UnitPriceSpecification"
                  >
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(summary.truckHire)} />
                    <span itemProp="name" className="text-slate-700 font-medium">
                      Truck Hire ({summary.billedKm} km @ ₹{MINI_TRUCK_TARIFF.outstationRatePerKm}/km)
                    </span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{summary.truckHire.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div
                    className="flex justify-between items-center py-0.5"
                    itemProp="priceSpecification"
                    itemScope
                    itemType="https://schema.org/UnitPriceSpecification"
                  >
                    <meta itemProp="priceCurrency" content="INR" />
                    <meta itemProp="price" content={String(summary.driverBata)} />
                    <span itemProp="name" className="text-slate-700 font-medium">
                      Driver Bata ({summary.days} {summary.days === 1 ? 'Day' : 'Days'} × ₹{MINI_TRUCK_TARIFF.outstationBataPerDay})
                    </span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{summary.driverBata.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {summary.helperFee > 0 && (
                    <div className="flex justify-between items-center py-0.5">
                      <span className="text-slate-700 font-medium">{summary.helperLabel}</span>
                      <span className="font-bold text-slate-900 font-mono">
                        ₹{summary.helperFee.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {summary.approxToll > 0 ? (
                    renderVerifiedTollRow()
                  ) : (
                    <div className="flex justify-between items-center py-0.5 text-slate-600">
                      <span>Highway Tolls &amp; State Permit</span>
                      <span className="font-semibold">Extra at actuals</span>
                    </div>
                  )}
                </>
              )}

              {/* Line Items: Day Rental */}
              {activeDoor === 'day' && (
                <>
                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-700 font-medium">
                      {summary.pkg.hours} / {summary.pkg.km} km (Driver &amp; Fuel Included)
                    </span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{summary.pkg.baseFare.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 text-xs text-slate-600">
                    <span>Extra beyond package</span>
                    <span className="font-semibold">
                      ₹{summary.pkg.extraKm}/km • ₹{summary.pkg.extraHr}/hr
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 text-[11px] text-slate-500">
                    <span>Night duty (10 PM – 6 AM)</span>
                    <span className="font-semibold">₹300 night bata</span>
                  </div>
                </>
              )}

              {/* Line Items: Monthly B2B */}
              {activeDoor === 'b2b' && (
                <>
                  <div className="flex justify-between items-center py-0.5">
                    <span className="text-slate-700 font-medium">{summary.sched.label}</span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{summary.sched.baseFare.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-0.5 text-xs text-slate-600">
                    <span>Cargo / Industry</span>
                    <span className="font-semibold">{summary.industry}</span>
                  </div>
                </>
              )}

              <div className="flex justify-between items-center py-0.5 text-xs text-emerald-700 font-medium">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Waterproof Rain Cover &amp; Ropes</span>
                </span>
                <span className="font-bold">Included Free</span>
              </div>

              {needGst && summary.gstAmount > 0 && (
                <div className="flex justify-between items-center py-0.5 text-blue-700 font-medium">
                  <span>GST Tax (5% Invoice)</span>
                  <span className="font-bold font-mono">+₹{summary.gstAmount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="pt-2 pb-1 border-t border-dashed border-m3-outline-variant/70">
                <label htmlFor="mt-need-gst" className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    id="mt-need-gst"
                    name="needGst"
                    type="checkbox"
                    checked={needGst}
                    onChange={(e) => setNeedGst(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800">Need GST Invoice (+5%)</span>
                </label>
                {needGst && (
                  <input
                    id="mt-company-gstin"
                    name="companyGstin"
                    type="text"
                    value={companyGstin}
                    onChange={(e) => setCompanyGstin(e.target.value)}
                    placeholder="Company Name / GSTIN (Optional)"
                    aria-label="Company Name / GSTIN (Optional)"
                    className="mt-2 w-full text-xs px-2.5 py-1.5 rounded-m3-sm border border-m3-outline-variant bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                )}
              </div>

              {/* Solid Total Line (Midnight Onyx Slate #111827 — NEVER Red) */}
              <div className="pt-2.5 border-t border-m3-outline-variant/80 flex justify-between items-baseline">
                <div>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                    {activeDoor === 'b2b' ? 'Starting Estimate' : 'Estimated Total'}
                  </span>
                  {needGst && <span className="text-[10px] text-slate-500">Includes 5% GST</span>}
                </div>
                <div className="text-right">
                  <span className="text-lg sm:text-2xl font-black text-slate-900 font-heading block">
                    ₹{summary.totalFare.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 block">
                    {activeDoor === 'b2b'
                      ? summary.sched.unitLabel
                      : summary.approxToll > 0
                      ? '+ Parking as per actual'
                      : activeDoor === 'trip' && summary.mode === 'outstation'
                      ? '+ Tolls, Permit & Parking as per actual'
                      : '+ Parking as per actual (if any)'}
                  </span>
                </div>
              </div>

              {/* BookingEngine Quotation Payment Split: Advance + Net Balance Payable */}
              {summary.advanceAmount > 0 && (
                <div className="pt-2 border-t border-dashed border-m3-outline-variant/60 space-y-1 text-xs">
                  <div className="flex justify-between items-center text-slate-700">
                    <span>Advance to Lock Truck (UPI: <code>saravn.appu@okhdfcbank</code>)</span>
                    <span className="font-bold font-mono text-slate-900">
                      ₹{summary.advanceAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-900 font-bold">
                    <span>Net Balance Payable at Trip End</span>
                    <span className="font-extrabold font-mono text-slate-900">
                      ₹{Math.max(0, summary.totalFare - summary.advanceAmount).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5 text-[11px] text-slate-500 pt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Advance is 100% deducted from final bill • Full refund if cancelled 6+ hrs prior.</span>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Primary Conversion CTA: Confirm on WhatsApp + Single Secondary Call Link */}
            <div className="space-y-1.5 pt-0.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                data-direct-whatsapp="true"
                data-ads-tracked="true"
                onClick={handleConfirmWhatsAppClick}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-m3-full bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold text-sm shadow-m3-1 hover:shadow-m3-2 hover:-translate-y-0.5 transition-all active:scale-[0.98] cursor-pointer border border-[#20bd5a]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366]"
              >
                <WhatsAppIcon variant="white" className="w-5 h-5 shrink-0" />
                <span>Confirm on WhatsApp</span>
              </a>

              <div className="text-center">
                <a
                  href={`tel:${WHATSAPP_CONFIG.phone}`}
                  data-ads-tracked="true"
                  onClick={handleCallDispatchClick}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 py-1 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Or call Dispatch Desk: {WHATSAPP_CONFIG.formattedPhone}</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      <LocationPicker
        isOpen={mapPicker.open}
        onClose={() => setMapPicker((prev) => ({ ...prev, open: false }))}
        onConfirm={handleMapConfirm}
        type={mapPicker.type}
        initialAddress={mapPicker.initialAddress}
      />
    </div>
  );
}
