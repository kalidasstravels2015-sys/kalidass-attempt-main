import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Car, MapPin, Calendar, Check, ArrowUpDown,
  ChevronDown, Info, User, X, Minus, Plus,
  CheckCircle2, Clock, AlertCircle, Phone, Moon
} from 'lucide-react';
import LocationPicker from './LocationPicker';
import WhatsAppButton from './react/WhatsAppButton.jsx';
import { buildWhatsAppUrl, buildMapsLinks } from '../utils/whatsapp';
import { formatPickedPlaceName } from '../utils/placeFormatter';
import tnBusFares from '../data/tnBusFares.json';
import tariffConfig from '../data/tariff_config.json';
import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { trackCalculatorQuote, markQuoteConverted, trackEvent } from '../lib/analytics';
import { getNextQuotationId, peekNextQuotationId } from '../utils/sequenceGenerator';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';

// ── Calibrated highway distances from Chennai (km) — Offline fallback when Routes API is unavailable ──
const COMMON_DISTANCES = {
  'pondicherry': 151, 'puducherry': 151, 'karaikal': 295, 'thiruvettakudy': 285, 'nitpy': 285, 'thirunallar': 295, 'bangalore': 346,
  'bengaluru': 346, 'tirupati': 135, 'tirupathi': 135, 'vellore': 137, 'kanchipuram': 75,
  'mahabalipuram': 56, 'mamallapuram': 56, 'trichy': 332, 'tiruchirappalli': 332, 'madurai': 462,
  'coimbatore': 505, 'salem': 340, 'thanjavur': 342, 'tirunelveli': 624,
  'kanyakumari': 708, 'nagercoil': 690, 'rameshwaram': 575, 'rameswaram': 575, 'kodaikanal': 530, 'ooty': 555,
  'udhagamandalam': 555, 'munnar': 580, 'mysore': 480, 'mysuru': 480, 'tiruvannamalai': 195,
  'thiruvannamalai': 195, 'chidambaram': 215, 'kumbakonam': 298, 'nagapattinam': 315, 'velankanni': 325,
  'mayiladuthurai': 280, 'thiruvarur': 310, 'yelagiri': 230, 'yercaud': 365, 'hosur': 305,
  'krishnagiri': 260, 'dharmapuri': 300, 'erode': 395, 'tirupur': 460, 'namakkal': 380,
  'dindigul': 420, 'palani': 485, 'theni': 500, 'karur': 375, 'cuddalore': 180,
  'villupuram': 165, 'kallakurichi': 240, 'perambalur': 275, 'ariyalur': 295, 'pudukkottai': 390,
  'karaikudi': 425, 'sivaganga': 450, 'ramanathapuram': 515, 'virudhunagar': 510, 'thoothukudi': 605,
  'tuticorin': 605, 'tenkasi': 615, 'pollachi': 545, 'valparai': 600, 'ranipet': 115,
  'tirupattur': 225, 'chengalpattu': 55, 'sriperumbudur': 45, 'tiruttani': 85, 'arakkonam': 75,
  'srikalahasti': 115, 'nellore': 175, 'vijayawada': 450, 'hyderabad': 630, 'kochi': 690,
  'cochin': 690, 'trivandrum': 750, 'thiruvananthapuram': 750, 'sabarimala': 650, 'guruvayur': 635,
};

// ── Coordinates for inter-city routes when neither origin nor dest is Chennai (offline fallback) ──
const CITY_COORDS = {
  'chennai': [13.0827, 80.2707], 'pondicherry': [11.9416, 79.8083], 'puducherry': [11.9416, 79.8083],
  'bangalore': [12.9716, 77.5946], 'bengaluru': [12.9716, 77.5946], 'tirupati': [13.6288, 79.4192],
  'tirupathi': [13.6288, 79.4192], 'vellore': [12.9165, 79.1325], 'kanchipuram': [12.8342, 79.7036],
  'mahabalipuram': [12.6208, 80.1945], 'trichy': [10.7905, 78.7047], 'tiruchirappalli': [10.7905, 78.7047],
  'madurai': [9.9252, 78.1198], 'coimbatore': [11.0168, 76.9558], 'salem': [11.6643, 78.1460],
  'thanjavur': [10.7870, 79.1378], 'tirunelveli': [8.7139, 77.7567], 'kanyakumari': [8.0883, 77.5385],
  'nagercoil': [8.1833, 77.4119], 'rameshwaram': [9.2876, 79.3129], 'rameswaram': [9.2876, 79.3129],
  'kodaikanal': [10.2381, 77.4892], 'ooty': [11.4102, 76.6950], 'udhagamandalam': [11.4102, 76.6950],
  'munnar': [10.0889, 77.0595], 'mysore': [12.2958, 76.6394], 'mysuru': [12.2958, 76.6394],
  'tiruvannamalai': [12.2253, 79.0747], 'thiruvannamalai': [12.2253, 79.0747], 'chidambaram': [11.3992, 79.6933],
  'kumbakonam': [10.9602, 79.3845], 'nagapattinam': [10.7672, 79.8449], 'velankanni': [10.6819, 79.8437],
  'mayiladuthurai': [11.1018, 79.6522], 'yelagiri': [12.5794, 78.6395], 'yercaud': [11.7753, 78.2093],
  'hosur': [12.7409, 77.8253], 'krishnagiri': [12.5186, 78.2137], 'dharmapuri': [12.1211, 78.1582],
  'erode': [11.3410, 77.7172], 'tirupur': [11.1085, 77.3411], 'namakkal': [11.2189, 78.1674],
  'dindigul': [10.3624, 77.9695], 'palani': [10.4500, 77.5167], 'theni': [10.0104, 77.4768],
  'karur': [10.9601, 78.0766], 'cuddalore': [11.7480, 79.7714], 'villupuram': [11.9401, 79.4861],
  'pudukkottai': [10.3833, 78.8001], 'karaikudi': [10.0735, 78.7732], 'thoothukudi': [8.7642, 78.1348],
  'tuticorin': [8.7642, 78.1348], 'tenkasi': [8.9594, 77.3161], 'pollachi': [10.6609, 77.0048],
  'nellore': [14.4426, 79.9865], 'vijayawada': [16.5062, 80.6480], 'hyderabad': [17.3850, 78.4867],
  'kochi': [9.9312, 76.2673], 'cochin': [9.9312, 76.2673], 'trivandrum': [8.5241, 76.9366],
};

const POPULAR_DESTINATIONS = [
  'Pondicherry',
  'Bangalore',
  'Trichy',
  'Madurai',
  'Coimbatore',
  'Tirupati',
  'Vellore',
  'Salem',
];

const LOCAL_PACKAGES = [
  { key: '4h',  label: '4 Hrs City Duty',  hours: 4,  fare: 750,  extraHr: 120, note: 'Errands, airport drop, hospital visits' },
  { key: '8h',  label: '8 Hrs Full Day',   hours: 8,  fare: 1200, extraHr: 120, note: 'Meetings, functions, full-day city use' },
  { key: '12h', label: '12 Hrs Extended',  hours: 12, fare: 1650, extraHr: 120, note: 'Weddings, full-day multi-stop city use' },
];

const ADVANCE_AMOUNT   = tariffConfig.policies?.advance || 500;
const OFFICIAL_UPI_ID  = tariffConfig.policies?.upi_id || 'saravn.appu@okhdfcbank';
const NIGHT_ALLOWANCE  = tariffConfig.policies?.night_driving_charge || 150;
const FOOD_PER_DAY     = tariffConfig.acting_drivers?.food_per_day || 300;
const STAY_PER_NIGHT   = tariffConfig.acting_drivers?.stay_per_night || 300;

// ── Vehicle data (from Single Master Tariff) ──
const VEHICLES = tariffConfig.acting_drivers?.vehicles || [
  { key: 'hatchback', label: 'Hatchback & Sedan', models: 'Dzire, Etios, Honda City, Verna', bata: 1400 },
  { key: 'suv',       label: 'Compact SUV / MPV', models: 'Ertiga, Creta, Seltos, Carens',   bata: 1500 },
  { key: 'premium',   label: 'Premium SUV / MUV', models: 'Innova Crysta, Fortuner, Safari', bata: 1600 },
  { key: 'luxury',    label: 'Luxury European',   models: 'BMW, Mercedes-Benz, Audi',        bata: 1900 },
];

const CHENNAI_FORMS = [
  'chennai', 'airport', 'tambaram', 'guindy', 'koyambedu', 'egmore', 'central',
  'pallavaram', 'velachery', 'porur', 'annanagar', 'anna nagar', 't nagar', 't. nagar',
  'sholinganallur', 'omr', 'ecr', 'perungudi', 'thiruvanmiyur', 'adyar', 'mylapore',
  'chromepet', 'medavakkam', 'madipakkam', 'alandur', 'vadapalani', 'ambattur', 'avadi',
  'poonamallee', 'kolathur', 'redhills', 'kilpauk', 'nungambakkam', 'triplicane', 'royapettah',
  'pallikaranai', 'vandalur', 'guduvanchery', 'siruseri', 'navalur', 'meenambakkam'
];

const isChennaiArea = (str) => {
  const s = (str || '').toLowerCase().trim();
  if (!s) return false;
  return CHENNAI_FORMS.some(k => s.includes(k));
};

const isNightReportingTime = (timeStr) => {
  if (!timeStr) return false;
  const parts = String(timeStr).split(':');
  if (parts.length < 1) return false;
  const hour = parseInt(parts[0], 10);
  if (Number.isNaN(hour)) return false;
  // Official night window: 10:00 PM (22:00) to 4:59 AM (before 05:00)
  return hour >= 22 || hour < 5;
};

const calcRoadDistanceKm = ([lat1, lon1], [lat2, lon2]) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(25, Math.round(R * c * 1.25));
};

const estimateReturnBusFare = (km) => Math.max(150, Math.round((km * 1.1) / 10) * 10);

const getMinRoundTripDays = (distKm) => {
  if (!distKm || distKm <= 0) return 1;
  if (distKm > 520) return 3;
  if (distKm > 220) return 2;
  return 1;
};

const getOneWayTier = (distKm) => {
  const km = Number(distKm) || 0;
  if (km > 650) {
    return { bataMultiplier: 2.5, foodMultiplier: 2, bataDaysLabel: '2.5 Days', tierNote: '>650 km Ultra-Long Return' };
  }
  if (km > 450) {
    return { bataMultiplier: 2, foodMultiplier: 1.5, bataDaysLabel: '2 Days', tierNote: '451–650 km Long-Haul Return' };
  }
  if (km > 250) {
    return { bataMultiplier: 1.5, foodMultiplier: 1, bataDaysLabel: '1.5 Days', tierNote: '251–450 km Intercity Return' };
  }
  return { bataMultiplier: 1, foodMultiplier: 1, bataDaysLabel: '1 Day', tierNote: '' };
};

const extractPlainCoords = (placeOrCoords) => {
  if (!placeOrCoords) return null;
  const loc = placeOrCoords.geometry?.location || placeOrCoords;
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return null;
};

const findKnownDistance = (origin, dest) => {
  const o = (origin || '').toLowerCase().trim();
  const d = (dest || '').toLowerCase().trim();
  if (!o || !d) return null;

  const isOChennai = isChennaiArea(o);
  const isDChennai = isChennaiArea(d);

  // Both inside Chennai Metro -> signal local trip rather than fabricating outstation fare
  if (isOChennai && isDChennai) {
    return { distance: 0, setcFare: 0, isLocalChennai: true };
  }

  const oNorm = isOChennai ? `${o} chennai` : o;
  const dNorm = isDChennai ? `${d} chennai` : d;

  const isKaraikalEnclave = (str) => {
    return str.includes('karaikal') ||
           str.includes('thiruvettakudy') ||
           str.includes('thirunallar') ||
           str.includes('nitpy') ||
           str.includes('nedungadu') ||
           str.includes('kottucherry') ||
           str.includes('neravy') ||
           str.includes('tr pattinam') ||
           /609\d{3}/.test(str);
  };

  if (isOChennai || isDChennai) {
    const target = isOChennai ? d : o;
    if (isKaraikalEnclave(target)) {
      return { distance: 285, setcFare: 330 };
    }
  }

  // 1. tnBusFares table lookup (official SETC fare + calibrated distance)
  const matches = tnBusFares.filter(r =>
    (oNorm.includes(r.source) && dNorm.includes(r.destination)) ||
    (oNorm.includes(r.destination) && dNorm.includes(r.source))
  );
  if (matches.length > 0) {
    const target = isOChennai ? d : o;
    let best = matches[0];
    if (isKaraikalEnclave(target)) {
      const kMatch = matches.find(m => m.destination === 'karaikal' || m.destination === 'thiruvettakudy' || m.destination === 'nitpy');
      best = kMatch || { distanceKm: 285, setcFare: 330 };
    } else {
      best = matches.reduce((longest, curr) =>
        (curr.destination.length > longest.destination.length ? curr : longest), matches[0]
      );
    }
    return { distance: best.distanceKm, setcFare: best.setcFare };
  }

  const matchesWord = (text, keyword) => {
    if (!text || !keyword) return false;
    const escaped = String(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
  };

  // 2. One side is Chennai Metro and the other is a known city
  if (isOChennai || isDChennai) {
    const other = isOChennai ? d : o;
    const sortedCities = Object.entries(COMMON_DISTANCES).sort((a, b) => b[0].length - a[0].length);
    for (const [city, km] of sortedCities) {
      if (other && matchesWord(other, city)) {
        if ((city === 'pondicherry' || city === 'puducherry') && isKaraikalEnclave(other)) {
          continue;
        }
        return { distance: km, setcFare: estimateReturnBusFare(km) };
      }
    }
  }

  // 3. Inter-city lookup when neither origin nor destination is Chennai
  if (!isOChennai && !isDChennai) {
    let coordO = null, coordD = null, cityO = null, cityD = null;
    const sortedCoords = Object.entries(CITY_COORDS).sort((a, b) => b[0].length - a[0].length);
    for (const [city, coords] of sortedCoords) {
      if (!coordO && matchesWord(o, city)) { coordO = coords; cityO = city; }
      if (!coordD && matchesWord(d, city)) { coordD = coords; cityD = city; }
    }
    if (coordO && coordD && cityO !== cityD) {
      const km = calcRoadDistanceKm(coordO, coordD);
      return { distance: km, setcFare: estimateReturnBusFare(km) };
    }
  }

  return null;
};

export default function DriverFeeEstimator({
  title    = 'Outstation Driver Estimator',
  subtitle = 'Calculate exact Bata, Stay & Transit',
  embedded = false,
  showHeader = true,
  isOperatorMode = false,
  operatorCallerPhone = '',
  operatorCallerName = '',
  onQuoteCalculated = null,
}) {
  const [activeTab,     setActiveTab]     = useState('oneway'); // 'oneway' | 'round' | 'local'
  const [localPkgKey,   setLocalPkgKey]   = useState('4h');
  const [vehicleKey,    setVehicleKey]    = useState('hatchback');
  const [gear,          setGear]          = useState('manual');
  const [travelDate,    setTravelDate]    = useState('');
  const [reportingTime, setReportingTime] = useState('06:00');
  const [pickup,        setPickup]        = useState('');
  const [drop,          setDrop]          = useState('');
  const [days,          setDays]          = useState(1);
  const [userEditedDays, setUserEditedDays] = useState(false);
  const [foodProvided,  setFoodProvided]  = useState(false);
  const [stayProvided,  setStayProvided]  = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [showResult,    setShowResult]    = useState(false);
  const [result,        setResult]        = useState(null);
  const [error,         setError]         = useState('');
  const [suggestLocalSwitch, setSuggestLocalSwitch] = useState(false);
  const [fieldErrors,   setFieldErrors]   = useState({});
  const [guidedField,   setGuidedField]   = useState(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [pickerField, setPickerField] = useState('pickup');
  const [quoteRefId, setQuoteRefId] = useState(() => (typeof window !== 'undefined' ? peekNextQuotationId() : 'Q-071126-1'));

  const cardRootRef     = useRef(null);
  const pickupRef       = useRef(null);
  const dropRef         = useRef(null);
  const pickupPlaceRef  = useRef(null);
  const dropPlaceRef    = useRef(null);
  const resultRef       = useRef(null);
  const guidedTimerRef  = useRef(null);

  const pickupValRef    = useRef(pickup);
  const dropValRef      = useRef(drop);
  const activeTabRef    = useRef(activeTab);
  pickupValRef.current  = pickup;
  dropValRef.current    = drop;
  activeTabRef.current  = activeTab;

  const { scrollInputAboveKeyboard } = useVirtualKeyboard();

  const vehicle  = VEHICLES.find(v => v.key === vehicleKey) || VEHICLES[0];
  const localPkg = LOCAL_PACKAGES.find(p => p.key === localPkgKey) || LOCAL_PACKAGES[0];
  const isNightDuty = isNightReportingTime(reportingTime);

  const triggerGuidedFieldHighlight = useCallback((fieldKey) => {
    if (!fieldKey) return;
    setGuidedField(fieldKey);
    if (guidedTimerRef.current) clearTimeout(guidedTimerRef.current);
    guidedTimerRef.current = setTimeout(() => setGuidedField(null), 1600);
  }, []);

  useEffect(() => {
    return () => {
      if (guidedTimerRef.current) clearTimeout(guidedTimerRef.current);
    };
  }, []);

  // Smart Contextual Focus Management (Zero page-load autofocus, desktop vs touch guard)
  const focusFieldSafely = useCallback((refOrEl, { allowTouchKeyboard = false, announce = '', fieldKey = null } = {}) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (announce) setStatusAnnouncement(announce);

    const resolveElement = () => {
      if (!refOrEl) return null;
      return 'current' in refOrEl ? refOrEl.current : refOrEl;
    };

    const runFocus = () => {
      const el = resolveElement();
      if (!el || el.disabled) return;

      const isFinePointer =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const rect = el.getBoundingClientRect();
      const topSafe = 88;
      const bottomSafe = window.innerHeight - 24;
      const isVisible = rect.top >= topSafe && rect.bottom <= bottomSafe;

      if (!isVisible && typeof el.scrollIntoView === 'function') {
        try {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center',
          });
        } catch (_) {}
      }

      if (isFinePointer || allowTouchKeyboard) {
        try {
          el.focus({ preventScroll: true });
        } catch (_) {
          try { el.focus(); } catch (__) {}
        }
      }

      if (fieldKey) {
        triggerGuidedFieldHighlight(fieldKey);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(runFocus);
    } else {
      runFocus();
    }
  }, [triggerGuidedFieldHighlight]);

  // Hide global floating Call/WhatsApp FAB while booking card (form or results) is in viewport
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const el = cardRootRef.current;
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
  }, [showResult]);

  useEffect(() => {
    setQuoteRefId(peekNextQuotationId());
    const isStaticLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      window.location.port === '4321';
    if (typeof fetch === 'function' && !isStaticLocalhost) {
      fetch('/api/next-quote-id')
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (data && data.quoteId) setQuoteRefId(data.quoteId);
        })
        .catch(() => {});
    }
  }, []);

  // ── Per-Element Google Places Autocomplete (survives tab switches & lazy load) ──
  const initAutocomplete = useCallback(() => {
    if (typeof window === 'undefined' || !window.google?.maps?.places?.Autocomplete) return;

    const opts = {
      componentRestrictions: { country: 'in' },
      fields: ['name', 'formatted_address', 'address_components', 'geometry'],
    };

    const attach = (inputRef, onSelect) => {
      const el = inputRef?.current;
      if (!el || el.dataset.googleAttached === 'true') return;
      try {
        const ac = new window.google.maps.places.Autocomplete(el, opts);
        ac.addListener('place_changed', () => {
          const p = ac.getPlace();
          const formatted = formatPickedPlaceName(p);
          // Guard: never wipe typed text if user pressed Enter without selecting a dropdown suggestion
          if (formatted) {
            onSelect(formatted, p);
          }
          try { el.blur(); } catch (_) {}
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

    attach(pickupRef, (formatted, place) => {
      pickupPlaceRef.current = place;
      setPickup(formatted);
      setShowResult(false);
      setError('');
      setSuggestLocalSwitch(false);
      setFieldErrors(prev => ({ ...prev, pickup: undefined }));
      if (activeTabRef.current !== 'local' && !dropValRef.current.trim()) {
        focusFieldSafely(dropRef, {
          allowTouchKeyboard: false,
          fieldKey: 'drop',
          announce: 'Pickup set. Enter your destination.',
        });
      }
    });

    attach(dropRef, (formatted, place) => {
      dropPlaceRef.current = place;
      setDrop(formatted);
      setUserEditedDays(false);
      setShowResult(false);
      setError('');
      setSuggestLocalSwitch(false);
      setFieldErrors(prev => ({ ...prev, drop: undefined }));
      if (!pickupValRef.current.trim()) {
        focusFieldSafely(pickupRef, {
          allowTouchKeyboard: false,
          fieldKey: 'pickup',
          announce: 'Destination set. Enter your pickup location.',
        });
      }
    });
  }, [focusFieldSafely]);

  // Attach autocomplete on mount, on Google Maps load, and whenever activeTab mounts a fresh drop <input>
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.google?.maps?.places?.Autocomplete) {
      initAutocomplete();
    } else {
      loadGoogleMaps().then(() => initAutocomplete()).catch(() => {});
    }

    const onLoaded = () => initAutocomplete();
    window.addEventListener('google-maps-loaded', onLoaded);

    const pollId = setInterval(() => {
      if (window.google?.maps?.places?.Autocomplete) {
        initAutocomplete();
        clearInterval(pollId);
      }
    }, 300);

    return () => {
      window.removeEventListener('google-maps-loaded', onLoaded);
      clearInterval(pollId);
    };
  }, [activeTab, initAutocomplete]);

  const handlePinClick = (field = 'pickup') => {
    loadGoogleMaps().then(() => initAutocomplete()).catch(() => {});
    setPickerField(field);
    setLocationPickerOpen(true);
  };

  const handleLocationConfirm = (address, coords) => {
    const clean = address ? address.trim() : '';
    const placeMeta = coords ? { geometry: { location: coords } } : null;
    if (pickerField === 'pickup') {
      pickupPlaceRef.current = placeMeta;
      setPickup(clean);
      setFieldErrors(prev => ({ ...prev, pickup: undefined }));
      if (clean && activeTabRef.current !== 'local' && !dropValRef.current.trim()) {
        focusFieldSafely(dropRef, {
          allowTouchKeyboard: false,
          fieldKey: 'drop',
          announce: 'Pickup selected. Enter your destination.',
        });
      }
    } else {
      dropPlaceRef.current = placeMeta;
      setDrop(clean);
      setUserEditedDays(false);
      setFieldErrors(prev => ({ ...prev, drop: undefined }));
      if (clean && !pickupValRef.current.trim()) {
        focusFieldSafely(pickupRef, {
          allowTouchKeyboard: false,
          fieldKey: 'pickup',
          announce: 'Destination selected. Enter your pickup location.',
        });
      }
    }
    setError('');
    setSuggestLocalSwitch(false);
    setShowResult(false);
    setLocationPickerOpen(false);
  };

  const handleLocationFocus = (e) => {
    const inputEl = e.currentTarget;
    if (typeof window !== 'undefined') {
      if (window.google?.maps?.places?.Autocomplete) {
        initAutocomplete();
      } else {
        loadGoogleMaps().then(() => initAutocomplete()).catch(() => {});
      }
      if (window.innerWidth <= 768 || 'ontouchstart' in window || navigator.maxTouchPoints > 0) {
        scrollInputAboveKeyboard(inputEl, 250);
      }
    }
  };

  const handleSwapLocations = () => {
    const prevPickup = pickup;
    const prevDrop = drop;
    const prevPickupPlace = pickupPlaceRef.current;
    const prevDropPlace = dropPlaceRef.current;
    setPickup(prevDrop);
    setDrop(prevPickup);
    pickupPlaceRef.current = prevDropPlace;
    dropPlaceRef.current = prevPickupPlace;
    setFieldErrors({});
    setError('');
    setSuggestLocalSwitch(false);
    setShowResult(false);
    setStatusAnnouncement('Pickup and destination locations swapped.');
  };

  const handlePopularChipClick = (cityName) => {
    dropPlaceRef.current = null;
    setDrop(cityName);
    setUserEditedDays(false);
    setFieldErrors(prev => ({ ...prev, drop: undefined }));
    setError('');
    setSuggestLocalSwitch(false);
    setShowResult(false);
    if (!pickupValRef.current.trim()) {
      focusFieldSafely(pickupRef, {
        allowTouchKeyboard: false,
        fieldKey: 'pickup',
        announce: `Destination set to ${cityName}. Enter your pickup location.`,
      });
    } else {
      setStatusAnnouncement(`Destination set to ${cityName}.`);
    }
  };

  const formatTime12h = (timeVal) => {
    if (!timeVal) return '';
    if (timeVal.includes('AM') || timeVal.includes('PM')) return timeVal;
    const parts = timeVal.split(':');
    if (parts.length < 2) return timeVal;
    const hours = parseInt(parts[0], 10);
    const mins = parts[1];
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const formattedHours = hours % 12 || 12;
    return `${String(formattedHours).padStart(2, '0')}:${mins} ${ampm}`;
  };

  // Clean, receipt-style WhatsApp quote builder (RULES.md §19 & §20)
  const buildWhatsApp = useCallback((resObj, refId = quoteRefId) => {
    const gearLabel = gear === 'automatic' ? 'Automatic (AT / DCT / EV)' : 'Manual (MT)';
    const formattedTime = formatTime12h(reportingTime);
    const schedStr = travelDate
      ? `${travelDate}${formattedTime ? `, ${formattedTime}` : ''}`
      : (formattedTime || 'To be confirmed');

    if (resObj.type === 'local') {
      const nightLine = resObj.nightCharge > 0
        ? `• Night Duty Allowance (10 PM–5 AM): ₹${resObj.nightCharge}\n`
        : '';
      const msg =
        `*KALIDASS TRAVELS*\n` +
        `Acting Driver — Local City Duty (${resObj.pkgLabel})\n` +
        `Ref: ${refId}\n` +
        `Pickup: ${pickup.trim() || 'Chennai'}\n` +
        `Date & Time: ${schedStr}\n` +
        `Car: ${vehicle.label} (${gearLabel})\n\n` +
        `*BILLING (${resObj.hours} HRS PACKAGE)*\n` +
        `• City Duty (${resObj.hours} Hrs): ₹${resObj.baseFare.toLocaleString('en-IN')}\n` +
        nightLine +
        `• Extra Hour: ₹${resObj.extraHr}/hr (if > ${resObj.hours} hrs)\n` +
        `*Total Fare: ₹${resObj.total.toLocaleString('en-IN')}*\n` +
        `(Driver only — fuel, tolls & parking by car owner)\n\n` +
        `*TO CONFIRM*\n` +
        `• Advance now: ₹${ADVANCE_AMOUNT} (UPI: ${OFFICIAL_UPI_ID})\n` +
        `• Balance to driver: ₹${resObj.balance.toLocaleString('en-IN')}\n` +
        `Call: +91 89395 39211`;
      return buildWhatsAppUrl(msg, isOperatorMode && operatorCallerPhone ? operatorCallerPhone : undefined);
    }

    const route = `${pickup.trim()} ➔ ${drop.trim()}`;
    const distStr = resObj.distKm
      ? ` (~${resObj.type === 'round' ? resObj.distKm * 2 : resObj.distKm} km)`
      : '';
    const tripLabel = resObj.type === 'round'
      ? `Outstation Round Trip — ${resObj.days} Day${resObj.days > 1 ? 's' : ''}`
      : `Outstation One-Way Drop${resObj.bataMultiplier > 1 ? ` (${resObj.bataDaysLabel} Bata)` : ''}`;

    const lines = [];
    if (resObj.type === 'round') {
      lines.push(`• Driver Bata (${resObj.days} ${resObj.days > 1 ? 'Days' : 'Day'} × ₹${resObj.bata.toLocaleString('en-IN')}): ₹${resObj.totalBata.toLocaleString('en-IN')}`);
      lines.push(`• Driver Food (${resObj.days} ${resObj.days > 1 ? 'Days' : 'Day'}): ${resObj.foodProvided ? '₹0 (Provided by you)' : `₹${resObj.totalFood.toLocaleString('en-IN')}`}`);
      if (resObj.nights > 0) {
        lines.push(`• Night Stay (${resObj.nights} ${resObj.nights > 1 ? 'Nights' : 'Night'}): ${resObj.stayProvided ? '₹0 (Hotel dorm provided)' : `₹${resObj.totalStay.toLocaleString('en-IN')}`}`);
      }
    } else {
      lines.push(`• Driver Bata (${resObj.bataDaysLabel || '1 Day'}): ₹${resObj.totalBata.toLocaleString('en-IN')}`);
      lines.push(`• Driver Food: ${resObj.foodProvided ? '₹0 (Provided by you)' : `₹${resObj.totalFood.toLocaleString('en-IN')}`}`);
      lines.push(`• Return Bus Ticket (SETC / Bus): ₹${resObj.busFare.toLocaleString('en-IN')}`);
    }
    if (resObj.nightCharge > 0) {
      lines.push(`• Night Reporting Allowance (10 PM–5 AM): ₹${resObj.nightCharge}`);
    }

    const { pickupPin, directions } = buildMapsLinks(pickup.trim(), drop.trim(), resObj.type);
    const mapsBlock = (pickupPin || directions)
      ? `\n\nMap Links:\n` +
        (pickupPin  ? `• Pickup Pin: ${pickupPin}\n` : '') +
        (directions ? `• Route Map: ${directions}` : '')
      : '';

    const msg =
      `*KALIDASS TRAVELS*\n` +
      `${route}${distStr}\n` +
      `Trip: Acting Driver (${tripLabel})\n` +
      `Ref: ${refId}\n` +
      `Date & Time: ${schedStr}\n` +
      `Car: ${vehicle.label} (${gearLabel})\n\n` +
      `*ESTIMATED FARE*\n` +
      `${lines.join('\n')}\n` +
      `*Total Fare: ₹${resObj.total.toLocaleString('en-IN')}*\n` +
      `(Driver only — fuel, FASTag tolls & parking by car owner)\n\n` +
      `*TO CONFIRM*\n` +
      `• Advance now: ₹${ADVANCE_AMOUNT} (UPI: ${OFFICIAL_UPI_ID})\n` +
      `• Balance to driver: ₹${resObj.balance.toLocaleString('en-IN')}\n` +
      `Call: +91 89395 39211` +
      mapsBlock;

    return buildWhatsAppUrl(msg, isOperatorMode && operatorCallerPhone ? operatorCallerPhone : undefined);
  }, [drop, gear, isOperatorMode, operatorCallerPhone, pickup, quoteRefId, reportingTime, travelDate, vehicle.label]);

  // Pure result builder (used on Calculate and live-reactive modifiers in Results)
  const computeResultObject = useCallback((type, distKm, durationMin, setcFare, targetDays, foodProv, stayProv, targetLocalPkgKey, refId) => {
    const nightCharge = isNightReportingTime(reportingTime) ? NIGHT_ALLOWANCE : 0;

    if (type === 'local') {
      const pkg = LOCAL_PACKAGES.find(p => p.key === targetLocalPkgKey) || LOCAL_PACKAGES[0];
      const total = pkg.fare + nightCharge;
      const baseObj = {
        type: 'local',
        pkgKey: pkg.key,
        pkgLabel: pkg.label,
        hours: pkg.hours,
        baseFare: pkg.fare,
        extraHr: pkg.extraHr,
        nightCharge,
        total,
        balance: Math.max(0, total - ADVANCE_AMOUNT),
      };
      return { ...baseObj, whatsapp: buildWhatsApp(baseObj, refId) };
    }

    const minDaysForDist = type === 'round' ? getMinRoundTripDays(distKm) : 1;
    const rawDays = Math.max(1, parseInt(targetDays, 10) || 1);
    const d = type === 'round' ? Math.max(rawDays, minDaysForDist) : 1;
    const nights = Math.max(0, d - 1);

    if (type === 'round') {
      const totalBata = vehicle.bata * d;
      const totalFood = foodProv ? 0 : FOOD_PER_DAY * d;
      const totalStay = stayProv ? 0 : STAY_PER_NIGHT * nights;
      const total = totalBata + totalFood + totalStay + nightCharge;
      const baseObj = {
        type: 'round',
        distKm: distKm || null,
        durationMin: durationMin || null,
        setcFare: setcFare || null,
        minRecommendedDays: minDaysForDist,
        bata: vehicle.bata,
        totalBata,
        totalFood,
        totalStay,
        nightCharge,
        foodProvided: foodProv,
        stayProvided: stayProv,
        nights,
        days: d,
        total,
        balance: Math.max(0, total - ADVANCE_AMOUNT),
      };
      return { ...baseObj, whatsapp: buildWhatsApp(baseObj, refId) };
    }

    const tier = getOneWayTier(distKm);
    const totalBata = Math.round(vehicle.bata * tier.bataMultiplier);
    const totalFood = foodProv ? 0 : Math.round(FOOD_PER_DAY * tier.foodMultiplier);
    const busFare = setcFare || estimateReturnBusFare(distKm);
    const total = totalBata + totalFood + busFare + nightCharge;
    const baseObj = {
      type: 'oneway',
      distKm: distKm || null,
      durationMin: durationMin || null,
      setcFare: setcFare || null,
      isLongDistance: tier.bataMultiplier > 1,
      bataMultiplier: tier.bataMultiplier,
      bataDaysLabel: tier.bataDaysLabel,
      tierNote: tier.tierNote,
      foodMultiplier: tier.foodMultiplier,
      bata: vehicle.bata,
      totalBata,
      totalFood,
      busFare,
      nightCharge,
      total,
      balance: Math.max(0, total - ADVANCE_AMOUNT),
      foodProvided: foodProv,
    };
    return { ...baseObj, whatsapp: buildWhatsApp(baseObj, refId) };
  }, [buildWhatsApp, reportingTime, vehicle.bata]);

  // Sync calculation payload to window + parent callback
  const broadcastCalculation = useCallback((builtResult, refId) => {
    const tripTypeLabel =
      builtResult.type === 'local'
        ? `Local City (${builtResult.pkgLabel})`
        : builtResult.type === 'round'
        ? `Round Trip (${builtResult.days} Days)`
        : 'One Way Drop';

    const calcData = {
      quoteRefId: refId,
      serviceTitle: `Acting Driver (${tripTypeLabel})`,
      activeTab: 'driver',
      pickup: pickup.trim() || 'Chennai',
      destination: builtResult.type === 'local' ? builtResult.pkgLabel : (drop.trim() || 'Outstation'),
      pickupDateTime: travelDate ? `${travelDate} ${reportingTime}` : '',
      returnDateTime: '',
      durationDays: builtResult.type === 'round' ? builtResult.days : 1,
      vehicleName: vehicle.label,
      passengers: 'Acting Driver',
      distanceKm: builtResult.distKm ? (builtResult.type === 'round' ? builtResult.distKm * 2 : builtResult.distKm) : 0,
      totalFare: builtResult.total,
      formattedFare: `₹${builtResult.total.toLocaleString('en-IN')}`,
      gear,
      timestamp: Date.now()
    };
    if (typeof window !== 'undefined') {
      window.__KT_CURRENT_CALCULATION = calcData;
      window.dispatchEvent(new CustomEvent('kt_calculation_updated', { detail: calcData }));
    }
    onQuoteCalculated?.(calcData);
  }, [drop, gear, onQuoteCalculated, pickup, reportingTime, travelDate, vehicle.label]);

  // Live-reactive recalculation whenever modifiers change while Results are visible
  useEffect(() => {
    if (!showResult || !result) return;
    const updated = computeResultObject(
      result.type,
      result.distKm,
      result.durationMin,
      result.setcFare,
      days,
      foodProvided,
      stayProvided,
      localPkgKey,
      quoteRefId
    );
    setResult(updated);
    broadcastCalculation(updated, quoteRefId);
  }, [days, foodProvided, stayProvided, localPkgKey, vehicleKey, gear, travelDate, reportingTime]);

  const routeApiUnavailableRef = useRef(false);

  // ── Google Routes API First (/api/route-distance), with offline fallback ──
  const resolveOutstationRoute = async (originText, destText) => {
    const known = findKnownDistance(originText, destText);

    // Fast-path block: both pickup and drop are inside Chennai Metro
    if (known?.isLocalChennai) {
      return { distKm: 0, durationMin: 0, setcFare: 0, isLocalChennai: true };
    }

    const originCoords = extractPlainCoords(pickupPlaceRef.current);
    const destCoords = extractPlainCoords(dropPlaceRef.current);
    const isStaticLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      window.location.port === '4321';

    // Call /api/route-distance (Google Routes API v2) first on production / live servers,
    // and on localhost whenever route is not already in the calibrated table.
    const shouldCallRoutesApi =
      typeof fetch === 'function' &&
      !routeApiUnavailableRef.current &&
      !(isStaticLocalhost && known && known.distance > 0 && !originCoords && !destCoords);

    if (shouldCallRoutesApi) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
      try {
        const params = new URLSearchParams({
          originText,
          destText,
        });
        if (originCoords) {
          params.set('originLat', String(originCoords.lat));
          params.set('originLng', String(originCoords.lng));
        }
        if (destCoords) {
          params.set('destLat', String(destCoords.lat));
          params.set('destLng', String(destCoords.lng));
        }
        const res = await fetch(`/api/route-distance?${params.toString()}`, {
          signal: controller?.signal,
        });
        if (timer) clearTimeout(timer);
        if (res.status === 404) {
          routeApiUnavailableRef.current = true;
        } else if (res.ok) {
          const data = await res.json();
          const apiKm = Math.round(Number(data?.oneWayKm || data?.totalKm || 0));
          const apiMins = Math.round(Number(data?.durationMinutes || 0));
          if (apiKm > 0) {
            return {
              distKm: apiKm,
              durationMin: apiMins || null,
              setcFare: known?.setcFare || null,
              source: 'google_routes_api',
            };
          }
        }
      } catch (_) {
        if (timer) clearTimeout(timer);
      }
    }

    // Fallback to calibrated offline lookup
    if (known && known.distance > 0) {
      return {
        distKm: known.distance,
        durationMin: null,
        setcFare: known.setcFare || null,
        source: 'calibrated_table',
      };
    }

    return { distKm: 0, durationMin: null, setcFare: null, source: 'unresolved' };
  };

  // ── Calculation Handler ───────────────────────────────────────────────
  const handleCalculate = async () => {
    setError('');
    setSuggestLocalSwitch(false);

    const cleanPickup = pickup.trim();
    const cleanDrop = drop.trim();
    const newFieldErrors = {};

    if (!cleanPickup) {
      newFieldErrors.pickup = 'Please enter your pickup location.';
    }
    if (activeTab !== 'local' && !cleanDrop) {
      newFieldErrors.drop = activeTab === 'round'
        ? 'Please enter your destination city for Round Trip.'
        : 'Please enter your drop city for One Way trip.';
    }

    if (Object.keys(newFieldErrors).length > 0) {
      setFieldErrors(newFieldErrors);
      setError(newFieldErrors.pickup || newFieldErrors.drop);
      const firstInvalidRef = newFieldErrors.pickup ? pickupRef : dropRef;
      const firstInvalidKey = newFieldErrors.pickup ? 'pickup' : 'drop';
      focusFieldSafely(firstInvalidRef, {
        allowTouchKeyboard: true,
        fieldKey: firstInvalidKey,
        announce: newFieldErrors.pickup || newFieldErrors.drop,
      });
      return;
    }

    // Same pickup & destination guard on outstation tabs
    if (activeTab !== 'local' && cleanPickup.toLowerCase() === cleanDrop.toLowerCase()) {
      const msg = 'Pickup and destination cannot be the same. For within-Chennai errands, use Local Hourly (starts ₹750).';
      setFieldErrors({ drop: msg });
      setError(msg);
      setSuggestLocalSwitch(true);
      focusFieldSafely(dropRef, { allowTouchKeyboard: true, fieldKey: 'drop', announce: msg });
      return;
    }

    setFieldErrors({});
    loadGoogleMaps().then(() => initAutocomplete()).catch(() => {});
    setLoading(true);

    const finalizeCalc = (distKm, durationMin, setcFare) => {
      const generatedQuoteRef = getNextQuotationId();
      setQuoteRefId(generatedQuoteRef);

      const minDaysForDist = activeTab === 'round' ? getMinRoundTripDays(distKm) : 1;
      const effectiveDays = activeTab === 'round'
        ? (userEditedDays ? Math.max(Math.max(1, parseInt(days, 10) || 1), minDaysForDist) : minDaysForDist)
        : 1;
      if (activeTab === 'round' && effectiveDays !== days) {
        setDays(effectiveDays);
      }

      const builtResult = computeResultObject(
        activeTab,
        distKm,
        durationMin,
        setcFare,
        effectiveDays,
        foodProvided,
        stayProvided,
        localPkgKey,
        generatedQuoteRef
      );
      setResult(builtResult);
      broadcastCalculation(builtResult, generatedQuoteRef);

      const tripTypeLabel =
        activeTab === 'local'
          ? `Local City (${builtResult.pkgLabel})`
          : activeTab === 'round'
          ? `Round Trip (${builtResult.days} Days)`
          : 'One Way Drop';

      trackCalculatorQuote({
        quoteId: generatedQuoteRef,
        calculatorId: 'acting_driver',
        calculatorEngine: 'Acting Driver Cost Calculator',
        sourcePage: typeof window !== 'undefined' ? (window.location.pathname || '/services/acting-drivers/') : '/services/acting-drivers/',
        tripType: tripTypeLabel,
        pickup: cleanPickup || 'Chennai',
        drop: activeTab === 'local' ? builtResult.pkgLabel : cleanDrop,
        vehicle: `${vehicle.label} (${gear === 'automatic' ? 'Automatic' : 'Manual'})`,
        distanceKm: distKm ? (activeTab === 'round' ? distKm * 2 : distKm) : '',
        estimatedFare: builtResult.total,
        status: 'Rate Locked',
        meta: {
          quoteRefId: generatedQuoteRef,
          gear,
          days: activeTab === 'round' ? builtResult.days : 1,
          nights: builtResult.nights || 0,
          stayProvided,
          foodProvided,
          nightCharge: builtResult.nightCharge || 0,
          travelSchedule: travelDate ? `${travelDate}${reportingTime ? ' @ ' + reportingTime : ''}` : ''
        }
      });

      setShowResult(true);
      setLoading(false);
      setStatusAnnouncement(`Estimated fare ₹${builtResult.total.toLocaleString('en-IN')} calculated.`);
      setTimeout(() => {
        if (resultRef.current && typeof window !== 'undefined') {
          const yOffset = -76;
          const y = resultRef.current.getBoundingClientRect().top + window.pageYOffset + yOffset;
          window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
      }, 60);
    };

    // Local Hourly mode does not need highway distance lookup
    if (activeTab === 'local') {
      finalizeCalc(null, null, null);
      return;
    }

    const route = await resolveOutstationRoute(cleanPickup, cleanDrop);

    // Both pickup & drop are inside Chennai Metro (or distance < 35 km within city)
    if (route.isLocalChennai || (route.distKm > 0 && route.distKm < 35 && isChennaiArea(cleanPickup) && isChennaiArea(cleanDrop))) {
      const msg = 'Both locations are within Chennai city. Switch to Local Hourly duty (starts ₹750 for 4 hrs) instead of Outstation.';
      setLoading(false);
      setError(msg);
      setSuggestLocalSwitch(true);
      setStatusAnnouncement(msg);
      return;
    }

    // Same-place or ultra-short route (< 15 km) on outstation tab
    if (route.distKm > 0 && route.distKm < 15) {
      const msg = 'Pickup and destination are less than 15 km apart. Please enter an outstation city or switch to Local Hourly.';
      setLoading(false);
      setFieldErrors({ drop: msg });
      setError(msg);
      setSuggestLocalSwitch(true);
      return;
    }

    // Unresolved route guard: never fabricate a fake 150 km / ₹1,900 quote for unknown cities
    if (!route.distKm || route.distKm <= 0) {
      const msg = 'Could not find highway distance for this route. Please pick your city from the dropdown suggestions or use the map pin.';
      setLoading(false);
      setFieldErrors({ drop: msg });
      setError(msg);
      focusFieldSafely(dropRef, { allowTouchKeyboard: true, fieldKey: 'drop', announce: msg });
      return;
    }

    finalizeCalc(route.distKm, route.durationMin, route.setcFare);
  };

  const fmtRs = n => `₹${Number(n).toLocaleString('en-IN')}`;

  const formatDriveDuration = (distKm, durationMin) => {
    const mins = durationMin && durationMin > 0
      ? durationMin
      : (distKm ? Math.max(60, Math.round((distKm / 55) * 60)) : 180);
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs <= 0) return `~${rem} mins driving`;
    return rem >= 15 ? `~${hrs}h ${rem}m driving` : `~${hrs} hrs driving`;
  };

  // ── Shared M3 input styles (high-contrast on white elevated surface) ──
  const inputWrap  = 'relative flex items-center bg-slate-50 hover:bg-slate-100/80 border border-slate-300 rounded-xl px-3 py-2 sm:py-2.5 min-h-[44px] sm:min-h-[46px] focus-within:bg-white focus-within:ring-2 focus-within:ring-m3-primary focus-within:border-m3-primary transition-all';
  const inputField = 'bg-transparent w-full outline-none text-sm font-semibold text-slate-900 pr-8 placeholder:text-slate-500 placeholder:text-xs placeholder:font-normal';
  const labelCls   = 'block text-xs font-semibold text-slate-700 mb-1';

  const outerCls = embedded
    ? 'w-full h-full flex-1 flex flex-col justify-between bg-white text-slate-900 rounded-2xl shadow-m3-2 border border-m3-outline-variant overflow-hidden font-sans'
    : 'w-full max-w-2xl mx-auto bg-white text-slate-900 rounded-2xl shadow-m3-2 border border-m3-outline-variant overflow-hidden font-sans';

  const canSwap = activeTab !== 'local' && Boolean(pickup.trim() && drop.trim());

  return (
    <div ref={cardRootRef} className={outerCls}>
      {/* Live status region for screen readers */}
      <div className="sr-only" aria-live="polite" role="status">
        {statusAnnouncement}
      </div>

      <div>
        {/* ── Header ── */}
        {!embedded && showHeader ? (
          <div className="p-4 pb-1 text-center">
            <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-2">
              <User className="w-5 h-5 text-m3-primary" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 font-heading">{title}</h3>
            <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>
          </div>
        ) : (
          <div className="pt-4 pb-1 text-center px-4">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-heading tracking-tight">
              Book Your Acting Driver
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
              Instant estimate • Driver only for your own car
            </p>
          </div>
        )}

        {/* ── M3 Filled Tonal Segmented Trip Type Tabs ── */}
        <div className="px-3.5 sm:px-5 pt-3 pb-3">
          <div
            role="tablist"
            aria-label="Acting Driver Trip Type"
            className="bg-slate-100 p-1 rounded-full grid grid-cols-3 gap-1 border border-slate-200"
          >
            {[
              { key: 'oneway', label: 'One Way' },
              { key: 'round',  label: 'Round Trip' },
              { key: 'local',  label: 'Local Hourly' },
            ].map(tab => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  id={`acting-driver-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setShowResult(false);
                    setError('');
                    setSuggestLocalSwitch(false);
                    setFieldErrors({});
                  }}
                  className={`py-2 px-2 text-xs rounded-full transition-all min-h-[38px] flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                    isActive
                      ? 'bg-blue-50 text-blue-900 border border-blue-300 font-semibold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 border border-transparent font-medium'
                  }`}
                >
                  {isActive && <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-3.5 sm:px-5 pb-5 space-y-3">
          {/* ── Error Banner ── */}
          {error && (
            <div
              role="alert"
              className="p-2.5 bg-red-50 text-red-700 text-xs font-semibold rounded-xl flex flex-col gap-2 border border-red-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {suggestLocalSwitch && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('local');
                    setError('');
                    setSuggestLocalSwitch(false);
                    setFieldErrors({});
                    setShowResult(false);
                  }}
                  className="self-start ml-6 px-3 py-1.5 rounded-full bg-blue-50 text-blue-900 border border-blue-300 text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  Switch to Local Hourly (₹750 / 4 Hrs)
                </button>
              )}
            </div>
          )}

          {/* ── Pickup & Drop Location Group ── */}
          <div className="space-y-2.5 relative">
            {/* Pickup Location */}
            <div>
              <label htmlFor="acting-driver-pickup-input" className={labelCls}>
                Pickup Location
              </label>
              <div
                className={`${inputWrap} ${
                  fieldErrors.pickup
                    ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40'
                    : guidedField === 'pickup'
                    ? 'ring-2 ring-blue-400 border-blue-500 bg-blue-50/30'
                    : ''
                }`}
              >
                <input
                  id="acting-driver-pickup-input"
                  aria-label="Pickup Location"
                  aria-invalid={Boolean(fieldErrors.pickup)}
                  aria-describedby={fieldErrors.pickup ? 'acting-driver-pickup-error' : undefined}
                  ref={pickupRef}
                  type="text"
                  data-autocomplete-input="true"
                  value={pickup}
                  onChange={e => {
                    pickupPlaceRef.current = null;
                    setPickup(e.target.value);
                    setShowResult(false);
                    setError('');
                    setSuggestLocalSwitch(false);
                    setFieldErrors(prev => ({ ...prev, pickup: undefined }));
                  }}
                  onFocus={handleLocationFocus}
                  placeholder={activeTab === 'local' ? 'e.g. T. Nagar, Adyar, Pallavaram' : 'e.g. Pallavaram, Chennai'}
                  autoComplete="off"
                  className={`${inputField} pr-16 scroll-mt-20 sm:scroll-mt-24`}
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {pickup && (
                    <button
                      type="button"
                      onClick={() => {
                        pickupPlaceRef.current = null;
                        setPickup('');
                        setShowResult(false);
                        focusFieldSafely(pickupRef, { allowTouchKeyboard: true, fieldKey: 'pickup' });
                      }}
                      aria-label="Clear pickup"
                      className="w-7 h-7 flex items-center justify-center hover:bg-slate-200 rounded-full text-slate-500 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePinClick('pickup')}
                    className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-blue-50 text-m3-primary transition-colors cursor-pointer"
                    title="Choose on map"
                    aria-label="Choose pickup location on map"
                  >
                    <MapPin className="w-4 h-4 text-m3-primary" />
                  </button>
                </div>
              </div>
              {fieldErrors.pickup && (
                <p id="acting-driver-pickup-error" className="mt-1 text-xs text-red-600 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.pickup}</span>
                </p>
              )}
            </div>

            {/* Conditional Swap Button (only when both Pickup and Drop have text) */}
            {canSwap && (
              <div className="flex justify-end -my-1.5 relative z-10 pr-2">
                <button
                  type="button"
                  onClick={handleSwapLocations}
                  aria-label="Swap pickup and drop locations"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-900 border border-blue-200 text-[11px] font-semibold hover:bg-blue-100 transition-colors cursor-pointer shadow-2xs"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>Swap</span>
                </button>
              </div>
            )}

            {/* Outstation Drop Location OR Local Hourly Package */}
            {activeTab !== 'local' ? (
              <div>
                <label htmlFor="acting-driver-drop-input" className={labelCls}>
                  {activeTab === 'round' ? 'Destination City' : 'Drop Location'}
                </label>
                <div
                  className={`${inputWrap} ${
                    fieldErrors.drop
                      ? 'border-red-500 ring-2 ring-red-200 bg-red-50/40'
                      : guidedField === 'drop'
                      ? 'ring-2 ring-blue-400 border-blue-500 bg-blue-50/30'
                      : ''
                  }`}
                >
                  <input
                    id="acting-driver-drop-input"
                    aria-label={activeTab === 'round' ? 'Destination City' : 'Drop Location'}
                    aria-invalid={Boolean(fieldErrors.drop)}
                    aria-describedby={fieldErrors.drop ? 'acting-driver-drop-error' : undefined}
                    ref={dropRef}
                    type="text"
                    data-autocomplete-input="true"
                    value={drop}
                    onChange={e => {
                      dropPlaceRef.current = null;
                      setDrop(e.target.value);
                      setUserEditedDays(false);
                      setShowResult(false);
                      setError('');
                      setSuggestLocalSwitch(false);
                      setFieldErrors(prev => ({ ...prev, drop: undefined }));
                    }}
                    onFocus={handleLocationFocus}
                    placeholder={activeTab === 'round' ? 'e.g. Tirupati, Madurai, Ooty' : 'e.g. Pondicherry, Bangalore, Madurai'}
                    autoComplete="off"
                    className={`${inputField} pr-16 scroll-mt-20 sm:scroll-mt-24`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {drop && (
                      <button
                        type="button"
                        onClick={() => {
                          dropPlaceRef.current = null;
                          setDrop('');
                          setUserEditedDays(false);
                          setShowResult(false);
                          focusFieldSafely(dropRef, { allowTouchKeyboard: true, fieldKey: 'drop' });
                        }}
                        aria-label="Clear destination"
                        className="w-7 h-7 flex items-center justify-center hover:bg-slate-200 rounded-full text-slate-500 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handlePinClick('drop')}
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-blue-50 text-m3-primary transition-colors cursor-pointer"
                      title="Choose on map"
                      aria-label="Choose drop location on map"
                    >
                      <MapPin className="w-4 h-4 text-m3-primary" />
                    </button>
                  </div>
                </div>
                {fieldErrors.drop && (
                  <p id="acting-driver-drop-error" className="mt-1 text-xs text-red-600 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.drop}</span>
                  </p>
                )}

                {/* Single-Row Scrollable Popular Destination Chips */}
                <div className="mt-2 flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar pb-0.5">
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">Popular:</span>
                  {POPULAR_DESTINATIONS.map(city => {
                    const isSelected = drop.trim().toLowerCase() === city.toLowerCase();
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => handlePopularChipClick(city)}
                        className={`px-2.5 py-1 rounded-full text-[11px] shrink-0 transition-colors cursor-pointer flex items-center gap-1 ${
                          isSelected
                            ? 'bg-blue-50 text-blue-900 border border-blue-300 font-semibold'
                            : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-blue-50/60 font-medium'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 text-blue-700 shrink-0" />}
                        <span>{city}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <span className={labelCls}>Chennai City Duty Package</span>
                <div className="grid grid-cols-3 gap-2">
                  {LOCAL_PACKAGES.map(pkg => {
                    const isSelected = localPkgKey === pkg.key;
                    return (
                      <button
                        key={pkg.key}
                        type="button"
                        onClick={() => {
                          setLocalPkgKey(pkg.key);
                          setShowResult(false);
                        }}
                        className={`p-2 sm:p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-900 border-blue-300 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] sm:text-xs font-bold flex items-center gap-0.5">
                            {isSelected && <Check className="w-3 h-3 text-blue-700 shrink-0" />}
                            <span>{pkg.hours} Hrs</span>
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmtRs(pkg.fare)}</div>
                        <span className="block text-[10px] sm:text-[11px] text-slate-600">+₹{pkg.extraHr}/hr</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ── Round Trip Days Selector (right on form when Round Trip is active) ── */}
          {activeTab === 'round' && (
            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <div>
                <span className="block text-xs font-semibold text-slate-800">Trip Duration</span>
                <span className="block text-[11px] text-slate-500">Calendar days (up to 14 hrs/day)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease trip days"
                  disabled={days <= 1}
                  onClick={() => {
                    setUserEditedDays(true);
                    setDays(prev => Math.max(1, (parseInt(prev, 10) || 1) - 1));
                    setShowResult(false);
                  }}
                  className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-800 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-bold text-slate-900 min-w-[54px] text-center">
                  {days} Day{days > 1 ? 's' : ''}
                </span>
                <button
                  type="button"
                  aria-label="Increase trip days"
                  onClick={() => {
                    setUserEditedDays(true);
                    setDays(prev => Math.min(30, (parseInt(prev, 10) || 1) + 1));
                    setShowResult(false);
                  }}
                  className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ── Vehicle Type & Transmission (Single Row) ── */}
          <div>
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              {/* Column 1: Vehicle Type */}
              <div>
                <label htmlFor="acting-driver-vehicle-select" className={`${labelCls} truncate flex items-center gap-1.5`}>
                  <Car className="w-3.5 h-3.5 text-m3-primary shrink-0" />
                  <span>Your Car Type</span>
                </label>
                <div className={`${inputWrap} cursor-pointer px-2.5 sm:px-3`}>
                  <select
                    id="acting-driver-vehicle-select"
                    aria-label="Your Car Type"
                    value={vehicleKey}
                    onChange={e => { setVehicleKey(e.target.value); setShowResult(false); }}
                    className="bg-transparent w-full outline-none text-xs sm:text-sm font-semibold text-slate-900 appearance-none cursor-pointer pr-4 sm:pr-6 truncate"
                  >
                    {VEHICLES.map(v => (
                      <option key={v.key} value={v.key}>{v.label}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 shrink-0" />
                </div>
              </div>

              {/* Column 2: Transmission (M3 Filled Tonal Toggle) */}
              <div>
                <span className={`${labelCls} truncate`}>Transmission</span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl min-h-[44px] sm:min-h-[46px] items-center">
                  {[
                    { key: 'manual', label: 'Manual' },
                    { key: 'automatic', label: 'Automatic' },
                  ].map(item => {
                    const isSelected = gear === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => { setGear(item.key); setShowResult(false); }}
                        className={`py-1.5 px-1.5 text-[11px] sm:text-xs rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer min-h-[34px] ${
                          isSelected
                            ? 'bg-blue-50 text-blue-900 border border-blue-300 font-semibold shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/70 border border-transparent font-medium'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 text-blue-700 shrink-0" />}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 mt-1 flex items-center gap-1">
              <span className="font-semibold text-slate-700 shrink-0">Examples:</span>
              <span className="truncate">{vehicle.models}</span>
            </p>
          </div>

          {/* ── Travel Date & Pickup Time (Compact Single Row) ── */}
          <div>
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              <div>
                <label htmlFor="acting-driver-travel-date" className={`${labelCls} truncate flex items-center gap-1.5`}>
                  <Calendar className="w-3.5 h-3.5 text-m3-primary shrink-0" />
                  <span>Travel Date</span>
                </label>
                <div className={`${inputWrap} px-2.5 sm:px-3`}>
                  <input
                    id="acting-driver-travel-date"
                    aria-label="Travel Date"
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={travelDate}
                    onChange={e => { setTravelDate(e.target.value); setShowResult(false); }}
                    className={`${inputField} !pr-0 text-xs sm:text-sm cursor-pointer`}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="acting-driver-time-picker" className={`${labelCls} !mb-0 truncate flex items-center gap-1.5`}>
                    <Clock className="w-3.5 h-3.5 text-m3-primary shrink-0" />
                    <span>Reporting Time</span>
                  </label>
                  {reportingTime && (
                    <span className="hidden sm:inline text-[11px] font-bold text-m3-primary shrink-0 ml-1">
                      {formatTime12h(reportingTime)}
                    </span>
                  )}
                </div>
                <div className={`${inputWrap} px-2.5 sm:px-3`}>
                  <input
                    id="acting-driver-time-picker"
                    aria-label="Reporting Time"
                    type="time"
                    value={reportingTime}
                    onChange={e => { setReportingTime(e.target.value); setShowResult(false); }}
                    className={`${inputField} !pr-0 text-xs sm:text-sm cursor-pointer`}
                  />
                </div>
              </div>
            </div>
            {isNightDuty && (
              <p className="mt-1.5 text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Night reporting (10:00 PM – 5:00 AM): +₹{NIGHT_ALLOWANCE} flat night allowance applies.</span>
              </p>
            )}
          </div>

          {/* ── Primary Action Button (Sole Solid Blue M3 CTA — Clean Plain Text) ── */}
          <button
            id="acting-driver-calc-btn"
            type="button"
            disabled={loading}
            onPointerDown={() => {
              if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
              }
            }}
            onClick={handleCalculate}
            className="w-full bg-m3-primary hover:bg-m3-primary/90 active:bg-m3-primary/80 active:scale-[0.99] text-m3-on-primary font-bold py-3.5 rounded-full transition-all flex items-center justify-center gap-2 shadow-m3-2 hover:shadow-m3-3 text-sm sm:text-base min-h-[48px] cursor-pointer disabled:opacity-75"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Calculating...</span>
              </>
            ) : (
              <span>View Instant Fare</span>
            )}
          </button>

          {/* ── Results — Kalidass Transparent Tariff ── */}
          {showResult && result && (
            <div
              id="acting-driver-result-card"
              ref={resultRef}
              className="border border-slate-200 rounded-2xl p-3.5 sm:p-4 bg-slate-50 shadow-xs text-xs space-y-3 animate-in fade-in slide-in-from-top-2 duration-200"
            >
              {/* Header: Vehicle & Total Fare */}
              <div className="flex justify-between items-start gap-2 pb-2.5 border-b border-slate-200">
                <div>
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                      {vehicle.label}
                    </span>
                    <span className="text-[10px] font-semibold bg-blue-50 text-blue-900 border border-blue-200 px-2 py-0.5 rounded-full shrink-0">
                      {gear === 'automatic' ? 'Automatic' : 'Manual'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    {result.type === 'local'
                      ? `${result.pkgLabel} • + ₹${result.extraHr}/extra hr`
                      : result.type === 'round'
                      ? `${result.distKm ? `~${result.distKm} km one-way (${result.distKm * 2} km RT)` : 'Outstation Round Trip'} • ${result.days} Day${result.days > 1 ? 's' : ''}`
                      : `${result.distKm ? `~${result.distKm} km One-Way Drop` : 'One-Way Drop'} • ${formatDriveDuration(result.distKm, result.durationMin)}`}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-slate-600 font-medium">Estimated Total</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-heading leading-tight">
                    {fmtRs(result.total)}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                    Fuel, tolls &amp; parking by owner
                  </div>
                </div>
              </div>

              {/* Always-Visible Transparent Itemized Breakdown */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs text-slate-700">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pb-1 border-b border-slate-100">
                  Transparent Estimate Breakup
                </div>
                {result.type === 'local' ? (
                  <>
                    <div className="flex justify-between items-center">
                      <span>City Duty Package ({result.hours} Hours):</span>
                      <span className="font-bold text-slate-900">{fmtRs(result.baseFare)}</span>
                    </div>
                    {result.nightCharge > 0 && (
                      <div className="flex justify-between items-center">
                        <span>Night Duty Allowance (10 PM – 5 AM):</span>
                        <span className="font-bold text-slate-900">{fmtRs(result.nightCharge)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span>Extra Hour (beyond {result.hours} hrs):</span>
                      <span className="font-bold text-slate-900">₹{result.extraHr} / hr</span>
                    </div>
                  </>
                ) : result.type === 'round' ? (
                  <>
                    <div className="flex justify-between items-center">
                      <span>Driver Bata ({result.days} {result.days > 1 ? 'Days' : 'Day'} × {fmtRs(result.bata)}):</span>
                      <span className="font-bold text-slate-900">{fmtRs(result.totalBata)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span>Food Allowance ({result.days} {result.days > 1 ? 'Days' : 'Day'}):</span>
                      <span className={`font-bold ${result.foodProvided ? 'text-emerald-700' : 'text-slate-900'}`}>
                        {result.foodProvided ? '₹0 (Provided by you)' : fmtRs(result.totalFood)}
                      </span>
                    </div>
                    {result.nights > 0 && (
                      <div className="flex justify-between items-center">
                        <span>Night Stay ({result.nights} {result.nights > 1 ? 'Nights' : 'Night'}):</span>
                        <span className={`font-bold ${result.stayProvided ? 'text-emerald-700' : 'text-slate-900'}`}>
                          {result.stayProvided ? '₹0 (Hotel dorm provided)' : fmtRs(result.totalStay)}
                        </span>
                      </div>
                    )}
                    {result.nightCharge > 0 && (
                      <div className="flex justify-between items-center">
                        <span>Night Reporting Allowance (10 PM – 5 AM):</span>
                        <span className="font-bold text-slate-900">{fmtRs(result.nightCharge)}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-center">
                      <span>Driver Bata ({result.bataDaysLabel || '1 Day'}{result.tierNote ? ` • ${result.tierNote}` : ''}):</span>
                      <span className="font-bold text-slate-900">{fmtRs(result.totalBata)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span>Food Allowance{result.foodMultiplier > 1 ? ` (${result.foodMultiplier} Days)` : ''}:</span>
                      <span className={`font-bold ${result.foodProvided ? 'text-emerald-700' : 'text-slate-900'}`}>
                        {result.foodProvided ? '₹0 (Provided by you)' : fmtRs(result.totalFood)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span>Return Bus Ticket (Govt SETC / Bus):</span>
                      <span className="font-bold text-slate-900">{fmtRs(result.busFare)}</span>
                    </div>
                    {result.nightCharge > 0 && (
                      <div className="flex justify-between items-center">
                        <span>Night Reporting Allowance (10 PM – 5 AM):</span>
                        <span className="font-bold text-slate-900">{fmtRs(result.nightCharge)}</span>
                      </div>
                    )}
                  </>
                )}
                <div className="flex justify-between items-center pt-1 border-t border-slate-100 text-slate-600">
                  <span>Fuel, FASTag Tolls &amp; Parking:</span>
                  <span className="font-semibold text-slate-800">Paid by car owner</span>
                </div>
              </div>

              {/* Live-Reactive Modifiers in Results View */}
              {result.type === 'round' && (
                <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-3 py-2">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">Adjust Trip Days</span>
                    <span className="block text-[11px] text-slate-500">
                      Min {result.minRecommendedDays} day{result.minRecommendedDays > 1 ? 's' : ''} for this distance
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease result trip days"
                      disabled={days <= result.minRecommendedDays}
                      onClick={() => {
                        setUserEditedDays(true);
                        setDays(prev => Math.max(result.minRecommendedDays, (parseInt(prev, 10) || 1) - 1));
                      }}
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center text-slate-800 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-bold text-slate-900 min-w-[54px] text-center">
                      {result.days} Day{result.days > 1 ? 's' : ''}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase result trip days"
                      onClick={() => {
                        setUserEditedDays(true);
                        setDays(prev => Math.min(30, (parseInt(prev, 10) || 1) + 1));
                      }}
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {result.type !== 'local' && (
                <div className={`grid grid-cols-1 ${result.type === 'round' && result.nights > 0 ? 'sm:grid-cols-2' : ''} gap-2`}>
                  <label className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:border-blue-300 transition-colors bg-white">
                    <div className="relative flex items-center mt-0.5 shrink-0">
                      <input
                        id="acting-driver-food-checkbox"
                        aria-label="I will provide Driver Food"
                        type="checkbox"
                        checked={foodProvided}
                        onChange={e => setFoodProvided(e.target.checked)}
                        className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-slate-400 checked:border-m3-primary checked:bg-m3-primary focus-visible:ring-2 focus-visible:ring-m3-primary transition-all"
                      />
                      <Check className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 text-white opacity-0 peer-checked:opacity-100 pointer-events-none" />
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-slate-800">I will provide Driver Food</span>
                      <span className="block text-[11px] text-slate-500">
                        {result.type === 'round'
                          ? `Saves ${fmtRs(FOOD_PER_DAY)}/day`
                          : `Saves ${fmtRs(Math.round(FOOD_PER_DAY * (result.foodMultiplier || 1)))}`}
                      </span>
                    </div>
                  </label>

                  {result.type === 'round' && result.nights > 0 && (
                    <label className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:border-blue-300 transition-colors bg-white">
                      <div className="relative flex items-center mt-0.5 shrink-0">
                        <input
                          id="acting-driver-stay-checkbox"
                          aria-label="I will provide Driver Stay"
                          type="checkbox"
                          checked={stayProvided}
                          onChange={e => setStayProvided(e.target.checked)}
                          className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-slate-400 checked:border-m3-primary checked:bg-m3-primary focus-visible:ring-2 focus-visible:ring-m3-primary transition-all"
                        />
                        <Check className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 text-white opacity-0 peer-checked:opacity-100 pointer-events-none" />
                      </div>
                      <div>
                        <span className="block text-xs font-semibold text-slate-800">Hotel Driver Dorm Provided</span>
                        <span className="block text-[11px] text-slate-500">Saves {fmtRs(STAY_PER_NIGHT)}/night</span>
                      </div>
                    </label>
                  )}
                </div>
              )}

              {/* Verified Advance & Balance Policy (RULES.md §14 & §20) */}
              <div className="text-xs bg-emerald-50 border border-emerald-200/80 rounded-xl px-3 py-2.5 space-y-1">
                <div className="font-semibold text-emerald-900 flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>₹{ADVANCE_AMOUNT} Advance Locks Driver (100% Deducted from Bill • Fully Refundable up to 6h Prior)</span>
                </div>
                <div className="pl-5 text-[11px] font-semibold text-emerald-800">
                  Balance Payable at Drop: {fmtRs(result.balance)}
                </div>
              </div>

              {/* Billing Policy Note */}
              <div className="flex items-start gap-1.5 text-[11px] text-slate-500 px-1">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {result.type === 'round'
                    ? '1 Day = Calendar day (12:00 AM – 11:59 PM, up to 14 hrs duty). Police-verified chauffeur assigned.'
                    : result.type === 'local'
                    ? 'Unlimited KM within Chennai Metro limits. Extra duty billed at ₹120/hr.'
                    : 'Includes police-verified chauffeur, food allowance & return bus ticket. Fuel & tolls by car owner.'}
                </span>
              </div>

              {/* Direct Booking Actions */}
              <div className="pt-1 space-y-2">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2">
                  <WhatsAppButton
                    href={result.whatsapp}
                    onClick={() => {
                      const usedQuoteId = quoteRefId;

                      if (typeof fetch === 'function') {
                        fetch('/api/next-quote-id', {
                          method: 'POST',
                          keepalive: true
                        })
                          .then((res) => (res.ok ? res.json() : null))
                          .then((data) => {
                            if (data && data.quoteId) {
                              setQuoteRefId(data.nextQuoteId || data.quoteId);
                            }
                          })
                          .catch(() => {});
                      }

                      markQuoteConverted(usedQuoteId, {
                        quoteId: usedQuoteId,
                        sourcePage: '/services/acting-drivers/',
                        calculatorEngine: 'Acting Driver Cost Calculator',
                        tripType: result.type === 'local' ? `Local City (${result.pkgLabel})` : result.type === 'round' ? `Round Trip (${result.days} Days)` : 'One Way Drop',
                        pickup: pickup.trim(),
                        drop: result.type === 'local' ? result.pkgLabel : drop.trim(),
                        distanceKm: result.distKm ? (result.type === 'round' ? result.distKm * 2 : result.distKm) : '',
                        vehicle: `${vehicle.label} (${gear === 'automatic' ? 'Automatic' : 'Manual'})`,
                        estimatedFare: result.total,
                        travelDate: travelDate ? `${travelDate}${reportingTime ? ' @ ' + reportingTime : ''}` : '',
                        status: 'WhatsApp Clicked'
                      });
                      trackEvent('booking_conversion_whatsapp', {
                        engine: 'acting_driver_estimator',
                        trip_type: result.type,
                        vehicle: vehicle.label,
                        fare: result.total,
                        quote_id: usedQuoteId
                      });
                    }}
                    variant="filled"
                    size="md"
                    data-direct-whatsapp="true"
                    data-ads-tracked="true"
                    className="w-full sm:flex-1 px-5 py-3.5 min-h-[46px] text-sm font-bold shadow-m3-1 justify-center active:scale-[0.99]"
                    text="Book on WhatsApp"
                  />

                  <a
                    href="tel:+918939539211"
                    data-ads-tracked="true"
                    onClick={() => {
                      if (typeof window !== 'undefined' && typeof window.reportGoogleAdsConversion === 'function') {
                        window.reportGoogleAdsConversion('call', {
                          value: Number(result.total || 1.0),
                          fare: Number(result.total || 1.0),
                          quoteId: quoteRefId,
                          event_label: `Acting Driver Estimator Call - ${vehicle.label}`
                        });
                      }
                      markQuoteConverted(quoteRefId, {
                        quoteId: quoteRefId,
                        sourcePage: '/services/acting-drivers/',
                        calculatorEngine: 'Acting Driver Cost Calculator',
                        tripType: result.type === 'local' ? `Local City (${result.pkgLabel})` : result.type === 'round' ? `Round Trip (${result.days} Days)` : 'One Way Drop',
                        pickup: pickup.trim(),
                        drop: result.type === 'local' ? result.pkgLabel : drop.trim(),
                        distanceKm: result.distKm ? (result.type === 'round' ? result.distKm * 2 : result.distKm) : '',
                        vehicle: `${vehicle.label} (${gear === 'automatic' ? 'Automatic' : 'Manual'})`,
                        estimatedFare: result.total,
                        travelDate: travelDate ? `${travelDate}${reportingTime ? ' @ ' + reportingTime : ''}` : '',
                        status: 'Call Desk Clicked'
                      });
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[46px] bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-900 font-semibold text-sm rounded-full border border-slate-300 shadow-2xs transition-colors shrink-0 cursor-pointer"
                    aria-label="Call +91 89395 39211"
                  >
                    <Phone className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>Call Desk</span>
                  </a>
                </div>
                <p className="text-[11px] text-slate-500 text-center font-medium">
                  Rate locked for 24 hours ({quoteRefId})
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {locationPickerOpen && (
        <LocationPicker
          isOpen={locationPickerOpen}
          onClose={() => setLocationPickerOpen(false)}
          onConfirm={handleLocationConfirm}
          type={pickerField}
          initialAddress={pickerField === 'pickup' ? pickup : drop}
        />
      )}
    </div>
  );
}
