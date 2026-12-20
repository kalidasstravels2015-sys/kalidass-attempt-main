import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Car, MapPin, Calendar, Check, ArrowUpDown,
  ChevronDown, Info, User, X, Minus, Plus,
  CheckCircle2, Clock, AlertCircle, Phone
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

// ── Calibrated highway distances from Chennai (km) ────────────────────────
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

// ── Coordinates for inter-city routes when neither origin nor dest is Chennai ──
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
  { key: '4h', label: '4 Hrs City Duty', hours: 4, fare: 750, extraHr: 120, note: 'Errands, airport drop, hospital visits' },
  { key: '8h', label: '8 Hrs Full Day', hours: 8, fare: 1200, extraHr: 120, note: 'Meetings, functions, full-day city use' },
];

const ADVANCE_AMOUNT = 500;
const OFFICIAL_UPI_ID = 'saravn.appu@okhdfcbank';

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

const CHENNAI_FORMS = [
  'chennai', 'airport', 'tambaram', 'guindy', 'koyambedu', 'egmore', 'central',
  'pallavaram', 'velachery', 'porur', 'annanagar', 'anna nagar', 't nagar', 't. nagar',
  'sholinganallur', 'omr', 'ecr', 'perungudi', 'thiruvanmiyur', 'adyar', 'mylapore',
  'chromepet', 'medavakkam', 'madipakkam', 'alandur', 'vadapalani', 'ambattur', 'avadi',
  'poonamallee', 'kolathur', 'redhills', 'kilpauk', 'nungambakkam', 'triplicane', 'royapettah',
  'pallikaranai', 'vandalur', 'guduvanchery', 'siruseri', 'navalur', 'meenambakkam'
];

const estimateReturnBusFare = (km) => Math.max(150, Math.round((km * 1.1) / 10) * 10);

const getOneWayTier = (distKm) => {
  const km = distKm || 150;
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

const findKnownDistance = (origin, dest) => {
  const o = (origin || '').toLowerCase().trim();
  const d = (dest || '').toLowerCase().trim();
  if (!o && !d) return null;

  const isOChennai = CHENNAI_FORMS.some(k => o.includes(k));
  const isDChennai = CHENNAI_FORMS.some(k => d.includes(k));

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

  if ((isOChennai || isDChennai) && !(isOChennai && isDChennai)) {
    const target = isOChennai ? d : o;
    if (isKaraikalEnclave(target)) {
      return { distance: 285, setcFare: 330 };
    }
  }

  // 1. tnBusFares table lookup (when one side is Chennai and the other is outstation)
  if (o && d && !(isOChennai && isDChennai)) {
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
  }

  const matchesWord = (text, keyword) => {
    if (!text || !keyword) return false;
    const escaped = String(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
  };

  // 2. One side is Chennai Metro and the other is a known city
  if ((isOChennai || isDChennai) && !(isOChennai && isDChennai)) {
    const other = isOChennai ? d : o;
    if (isKaraikalEnclave(other)) {
      return { distance: 285, setcFare: 330 };
    }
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
  if (o && d && !isOChennai && !isDChennai) {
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

  // 4. Both inside Chennai Metro
  if (isOChennai && isDChennai) {
    return { distance: 35, setcFare: 150 };
  }

  return null;
};

// ── Vehicle data (from Single Master Tariff) ──
const VEHICLES = tariffConfig.acting_drivers?.vehicles || [
  { key: 'hatchback', label: 'Hatchback & Sedan', models: 'Dzire, Etios, Honda City, Verna', bata: 1400 },
  { key: 'suv',       label: 'Compact SUV / MPV', models: 'Ertiga, Creta, Seltos, Carens',   bata: 1500 },
  { key: 'premium',   label: 'Premium SUV / MUV', models: 'Innova Crysta, Fortuner, Safari', bata: 1600 },
  { key: 'luxury',    label: 'Luxury European',   models: 'BMW, Mercedes-Benz, Audi',        bata: 1900 },
];

const FOOD_PER_DAY   = tariffConfig.acting_drivers?.food_per_day || 300;
const STAY_PER_NIGHT = tariffConfig.acting_drivers?.stay_per_night || 300;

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
  const [days,          setDays]          = useState(2);
  const [foodProvided,  setFoodProvided]  = useState(false);
  const [stayProvided,  setStayProvided]  = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [showResult,    setShowResult]    = useState(false);
  const [showFeeBreakup, setShowFeeBreakup] = useState(false);
  const [result,        setResult]        = useState(null);
  const [error,         setError]         = useState('');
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
  const autocompleteRef = useRef(false);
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
    if (typeof fetch === 'function') {
      fetch('/api/next-quote-id')
        .then(res => res.json())
        .then(data => {
          if (data && data.quoteId) setQuoteRefId(data.quoteId);
        })
        .catch(() => {});
    }
  }, []);

  const handlePinClick = (field = 'pickup') => {
    loadGoogleMaps().catch(() => {});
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
          announce: 'Pickup selected. Enter your drop location.',
        });
      }
    } else {
      dropPlaceRef.current = placeMeta;
      setDrop(clean);
      setFieldErrors(prev => ({ ...prev, drop: undefined }));
      if (clean && !pickupValRef.current.trim()) {
        focusFieldSafely(pickupRef, {
          allowTouchKeyboard: false,
          fieldKey: 'pickup',
          announce: 'Destination selected. Enter your pickup location.',
        });
      }
    }
    setShowResult(false);
    setLocationPickerOpen(false);
  };

  const handleLocationFocus = (e) => {
    loadGoogleMaps().catch(() => {});
    const inputEl = e.currentTarget;
    if (typeof window !== 'undefined' && (window.innerWidth <= 768 || 'ontouchstart' in window || navigator.maxTouchPoints > 0)) {
      scrollInputAboveKeyboard(inputEl, 250);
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
    setShowResult(false);
    setStatusAnnouncement('Pickup and drop locations swapped.');
  };

  const handlePopularChipClick = (cityName) => {
    dropPlaceRef.current = null;
    setDrop(cityName);
    setFieldErrors(prev => ({ ...prev, drop: undefined }));
    setError('');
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

  // ── Google Maps Autocomplete ───────────────────────────────────────────
  useEffect(() => {
    loadGoogleMaps().catch(() => {});
    const init = () => {
      if (autocompleteRef.current) return;
      if (!window.google?.maps?.places) return;
      const opts = { componentRestrictions: { country: 'in' }, fields: ['name', 'formatted_address', 'address_components', 'geometry'] };
      if (pickupRef.current) {
        const ac = new window.google.maps.places.Autocomplete(pickupRef.current, opts);
        ac.addListener('place_changed', () => {
          const p = ac.getPlace();
          pickupPlaceRef.current = p;
          const formatted = formatPickedPlaceName(p);
          setPickup(formatted);
          setShowResult(false);
          setFieldErrors(prev => ({ ...prev, pickup: undefined }));
          if (formatted && activeTabRef.current !== 'local' && !dropValRef.current.trim()) {
            focusFieldSafely(dropRef, {
              allowTouchKeyboard: false,
              fieldKey: 'drop',
              announce: 'Pickup set. Enter your drop location.',
            });
          }
        });
      }
      if (dropRef.current) {
        const ac = new window.google.maps.places.Autocomplete(dropRef.current, opts);
        ac.addListener('place_changed', () => {
          const p = ac.getPlace();
          dropPlaceRef.current = p;
          const formatted = formatPickedPlaceName(p);
          setDrop(formatted);
          setShowResult(false);
          setFieldErrors(prev => ({ ...prev, drop: undefined }));
          if (formatted && !pickupValRef.current.trim()) {
            focusFieldSafely(pickupRef, {
              allowTouchKeyboard: false,
              fieldKey: 'pickup',
              announce: 'Destination set. Enter your pickup location.',
            });
          }
        });
      }
      autocompleteRef.current = true;
    };
    window.addEventListener('google-maps-loaded', init);
    const id = setInterval(() => {
      if (window.google?.maps?.places) { init(); clearInterval(id); }
    }, 300);
    return () => { window.removeEventListener('google-maps-loaded', init); clearInterval(id); };
  }, [focusFieldSafely]);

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

  // Clean, plain-label WhatsApp quote builder (RULES.md §20 & communication-tone.md §7-9)
  const buildWhatsApp = useCallback((type, total, calcDays, distKm, tier = null, foodProv = false, stayProv = false, refId = quoteRefId, pkgObj = localPkg) => {
    const balance = Math.max(0, total - ADVANCE_AMOUNT);
    const gearLabel = gear === 'automatic' ? 'Automatic (AT / DCT / EV)' : 'Manual (MT)';
    const formattedTime = formatTime12h(reportingTime);
    const schedStr = travelDate ? `${travelDate}${formattedTime ? `, ${formattedTime}` : ''}` : (formattedTime ? formattedTime : 'To be confirmed');

    if (type === 'local') {
      const msg =
        `*KALIDASS TRAVELS*\n` +
        `Acting Driver — Local City Duty (${pkgObj.label})\n` +
        `Ref: ${refId}\n` +
        `Pickup: ${pickup.trim() || 'Chennai'}\n` +
        `Date & Time: ${schedStr}\n` +
        `Car: ${vehicle.label} (${gearLabel})\n\n` +
        `*BILLING (${pkgObj.hours} HRS PACKAGE)*\n` +
        `• City Duty (${pkgObj.hours} Hrs): ₹${pkgObj.fare.toLocaleString('en-IN')}\n` +
        `• Extra Hour: ₹${pkgObj.extraHr}/hr (if > ${pkgObj.hours} hrs)\n` +
        `*Total Fare: ₹${total.toLocaleString('en-IN')}*\n` +
        `(Driver only — fuel, tolls & parking by car owner)\n\n` +
        `*TO CONFIRM*\n` +
        `• Advance now: ₹${ADVANCE_AMOUNT} (UPI: ${OFFICIAL_UPI_ID})\n` +
        `• Balance to driver: ₹${balance.toLocaleString('en-IN')}\n` +
        `Call: +91 89395 39211`;
      return buildWhatsAppUrl(msg, isOperatorMode && operatorCallerPhone ? operatorCallerPhone : undefined);
    }

    const route = drop.trim() ? `${pickup.trim()} ➔ ${drop.trim()}` : pickup.trim();
    const distStr = distKm ? ` (~${type === 'round' ? distKm * 2 : distKm} km)` : '';
    const tripLabel = type === 'round'
      ? `Outstation Round Trip — ${calcDays} Day${calcDays > 1 ? 's' : ''}`
      : `Outstation One-Way Drop${tier && tier.bataMultiplier > 1 ? ` (${tier.bataDaysLabel} Bata)` : ''}`;

    const foodNote = foodProv
      ? 'Provided by customer (₹0)'
      : 'Included in total';
    const stayNote = type === 'round' && calcDays > 1
      ? (stayProv ? 'Hotel driver dorm provided by customer (₹0)' : 'Included in total (₹300/night)')
      : null;

    const { pickupPin, directions } = buildMapsLinks(pickup.trim(), drop.trim(), type);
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
      `• Driver Meals: ${foodNote}\n` +
      (stayNote ? `• Driver Stay: ${stayNote}\n` : '') +
      `*Total Fare: ₹${total.toLocaleString('en-IN')}*\n` +
      `(Driver only — fuel, FASTag tolls & parking by car owner)\n\n` +
      `*TO CONFIRM*\n` +
      `• Advance now: ₹${ADVANCE_AMOUNT} (UPI: ${OFFICIAL_UPI_ID})\n` +
      `• Balance to driver: ₹${balance.toLocaleString('en-IN')}\n` +
      `Call: +91 89395 39211` +
      mapsBlock;

    return buildWhatsAppUrl(msg, isOperatorMode && operatorCallerPhone ? operatorCallerPhone : undefined);
  }, [drop, gear, isOperatorMode, localPkg, operatorCallerPhone, pickup, quoteRefId, reportingTime, travelDate, vehicle.label]);

  // Pure result builder (used both on initial Calculate and for live-reactive Result modifiers)
  const computeResultObject = useCallback((type, distKm, setcFare, targetDays, foodProv, stayProv, targetLocalPkgKey, refId) => {
    if (type === 'local') {
      const pkg = LOCAL_PACKAGES.find(p => p.key === targetLocalPkgKey) || LOCAL_PACKAGES[0];
      return {
        type: 'local',
        pkgKey: pkg.key,
        pkgLabel: pkg.label,
        hours: pkg.hours,
        extraHr: pkg.extraHr,
        total: pkg.fare,
        balance: Math.max(0, pkg.fare - ADVANCE_AMOUNT),
        whatsapp: buildWhatsApp('local', pkg.fare, 1, null, null, false, false, refId, pkg),
      };
    }

    const minDaysForDist = type === 'round' && distKm ? (distKm > 520 ? 3 : distKm > 220 ? 2 : 1) : 1;
    const rawDays = Math.max(1, parseInt(targetDays, 10) || 1);
    const d = type === 'round' ? Math.max(rawDays, minDaysForDist) : 1;
    const nights = Math.max(0, d - 1);

    if (type === 'round') {
      const totalBata = vehicle.bata * d;
      const totalFood = foodProv ? 0 : FOOD_PER_DAY * d;
      const totalStay = stayProv ? 0 : STAY_PER_NIGHT * nights;
      const total = totalBata + totalFood + totalStay;
      return {
        type: 'round',
        distKm: distKm || null,
        setcFare: setcFare || null,
        minRecommendedDays: minDaysForDist,
        bata: vehicle.bata,
        totalBata,
        totalFood,
        totalStay,
        foodProvided: foodProv,
        stayProvided: stayProv,
        nights,
        days: d,
        total,
        balance: Math.max(0, total - ADVANCE_AMOUNT),
        whatsapp: buildWhatsApp('round', total, d, distKm, null, foodProv, stayProv, refId),
      };
    }

    const tier = getOneWayTier(distKm);
    const totalBata = Math.round(vehicle.bata * tier.bataMultiplier);
    const totalFood = foodProv ? 0 : Math.round(FOOD_PER_DAY * tier.foodMultiplier);
    const busFare = setcFare || (distKm ? estimateReturnBusFare(distKm) : 200);
    const total = totalBata + totalFood + busFare;
    return {
      type: 'oneway',
      distKm: distKm || null,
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
      total,
      balance: Math.max(0, total - ADVANCE_AMOUNT),
      foodProvided: foodProv,
      whatsapp: buildWhatsApp('oneway', total, 1, distKm, tier, foodProv, false, refId),
    };
  }, [buildWhatsApp, vehicle.bata]);

  // Live-reactive recalculation whenever secondary modifiers change while Results are visible
  useEffect(() => {
    if (!showResult || !result) return;
    const updated = computeResultObject(
      result.type,
      result.distKm,
      result.setcFare,
      days,
      foodProvided,
      stayProvided,
      localPkgKey,
      quoteRefId
    );
    setResult(updated);
  }, [days, foodProvided, stayProvided, localPkgKey, vehicleKey, gear, travelDate, reportingTime]);

  // ── Calculation Logic ─────────────────────────────────────────────────
  const handleCalculate = () => {
    setError('');
    const newFieldErrors = {};
    if (!pickup.trim()) {
      newFieldErrors.pickup = 'Please enter your pickup location.';
    }
    if (activeTab === 'oneway' && !drop.trim()) {
      newFieldErrors.drop = 'Please enter the drop location for One Way trip.';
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

    setFieldErrors({});
    loadGoogleMaps().catch(() => {});
    setLoading(true);

    const finalizeCalc = (distKm, setcFare) => {
      const generatedQuoteRef = getNextQuotationId();
      setQuoteRefId(generatedQuoteRef);

      const minDaysForDist = activeTab === 'round' && distKm ? (distKm > 520 ? 3 : distKm > 220 ? 2 : 1) : 1;
      const effectiveDays = activeTab === 'round' ? Math.max(Math.max(1, parseInt(days, 10) || 1), minDaysForDist) : 1;
      if (activeTab === 'round' && effectiveDays !== days) setDays(effectiveDays);

      const builtResult = computeResultObject(
        activeTab,
        distKm,
        setcFare,
        effectiveDays,
        foodProvided,
        stayProvided,
        localPkgKey,
        generatedQuoteRef
      );
      setResult(builtResult);

      const tripTypeLabel =
        activeTab === 'local'
          ? `Local City (${builtResult.pkgLabel})`
          : activeTab === 'round'
          ? `Round Trip (${builtResult.days} Days)`
          : 'One Way Drop';

      const calcData = {
        quoteRefId: generatedQuoteRef,
        serviceTitle: `Acting Driver (${tripTypeLabel})`,
        activeTab: 'driver',
        pickup: pickup.trim() || 'Chennai',
        destination: activeTab === 'local' ? builtResult.pkgLabel : (drop.trim() || 'Outstation'),
        pickupDateTime: travelDate ? `${travelDate} ${reportingTime}` : '',
        returnDateTime: '',
        durationDays: activeTab === 'round' ? builtResult.days : 1,
        vehicleName: vehicle.label,
        passengers: 'Acting Driver',
        distanceKm: distKm ? (activeTab === 'round' ? distKm * 2 : distKm) : 0,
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

      trackCalculatorQuote({
        quoteId: generatedQuoteRef,
        calculatorId: 'acting_driver',
        calculatorEngine: 'Acting Driver Cost Calculator',
        sourcePage: typeof window !== 'undefined' ? (window.location.pathname || '/services/acting-drivers/') : '/services/acting-drivers/',
        tripType: tripTypeLabel,
        pickup: pickup.trim() || 'Chennai',
        drop: activeTab === 'local' ? builtResult.pkgLabel : (drop.trim() || 'N/A'),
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
      finalizeCalc(null, null);
      return;
    }

    // 1. Google Distance Matrix (Primary Real-time Highway km)
    if (typeof window !== 'undefined' && window.google?.maps && drop.trim() && pickup.trim()) {
      try {
        const originReq = (pickupPlaceRef.current && pickupPlaceRef.current.geometry?.location)
          ? pickupPlaceRef.current.geometry.location
          : pickup.trim();
        const destReq = (dropPlaceRef.current && dropPlaceRef.current.geometry?.location)
          ? dropPlaceRef.current.geometry.location
          : drop.trim();

        const svc = new window.google.maps.DistanceMatrixService();
        svc.getDistanceMatrix(
          { origins: [originReq], destinations: [destReq], travelMode: 'DRIVING', unitSystem: 0 },
          (res, status) => {
            if (status === 'OK' && res?.rows?.[0]?.elements?.[0]?.status === 'OK') {
              const km = Math.round(res.rows[0].elements[0].distance.value / 1000);
              const known = findKnownDistance(pickup, drop);
              finalizeCalc(km, known?.setcFare || null);
            } else {
              const known = findKnownDistance(pickup, drop);
              finalizeCalc(known?.distance || null, known?.setcFare || null);
            }
          }
        );
        return;
      } catch (err) {
        console.warn('DriverFeeEstimator: DistanceMatrixService error, falling back:', err);
      }
    }

    // 2. Offline / Fast fallback lookup
    const known = findKnownDistance(pickup, drop);
    if (known) {
      setTimeout(() => finalizeCalc(known.distance, known.setcFare), 80);
      return;
    }

    // 3. Fallback when route is unknown or round trip without drop
    finalizeCalc(null, null);
  };

  const fmtRs = n => `₹${Number(n).toLocaleString('en-IN')}`;

  // ── Shared M3 input styles (high-contrast on white elevated surface) ──
  const inputWrap  = 'relative flex items-center bg-slate-50 hover:bg-slate-100/80 border border-slate-300 rounded-xl px-3 py-2 sm:py-2.5 min-h-[44px] sm:min-h-[46px] focus-within:bg-white focus-within:ring-2 focus-within:ring-m3-primary focus-within:border-m3-primary transition-all';
  const inputField = 'bg-transparent w-full outline-none text-sm font-semibold text-slate-900 pr-8 placeholder:text-slate-500 placeholder:text-xs placeholder:font-normal';
  const labelCls   = 'block text-xs font-semibold text-slate-700 mb-1';

  // Always preserve white M3 elevated card surface (both standalone and embedded on navy hero)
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
              className="p-2.5 bg-red-50 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2 border border-red-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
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
                  ref={pickupRef}
                  type="text"
                  data-autocomplete-input="true"
                  value={pickup}
                  onChange={e => {
                    pickupPlaceRef.current = null;
                    setPickup(e.target.value);
                    setShowResult(false);
                    setError('');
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
                <p className="mt-1 text-xs text-red-600 font-medium flex items-center gap-1">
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
                  {activeTab === 'round' ? (
                    <span>
                      Destination City{' '}
                      <span className="font-normal text-slate-500 text-[11px]">(optional for round trip)</span>
                    </span>
                  ) : (
                    <span>Drop Location</span>
                  )}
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
                    ref={dropRef}
                    type="text"
                    data-autocomplete-input="true"
                    value={drop}
                    onChange={e => {
                      dropPlaceRef.current = null;
                      setDrop(e.target.value);
                      setShowResult(false);
                      setError('');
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
                  <p className="mt-1 text-xs text-red-600 font-medium flex items-center gap-1">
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
                <div className="grid grid-cols-2 gap-2">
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
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-blue-900 border-blue-300 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold flex items-center gap-1">
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-700 shrink-0" />}
                            <span>{pkg.hours} Hours</span>
                          </span>
                          <span className="text-sm font-extrabold text-slate-900">{fmtRs(pkg.fare)}</span>
                        </div>
                        <span className="block text-[11px] text-slate-600 mt-0.5">+ ₹{pkg.extraHr}/extra hr</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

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
                      : `${result.distKm ? `~${result.distKm} km One-Way Drop` : 'One-Way Drop'} • ~${result.distKm ? Math.max(1, Math.round(result.distKm / 50)) : 3} hrs driving`}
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

              {/* Live-Reactive Modifiers (Progressive Disclosure in Results View) */}
              {result.type === 'round' && (
                <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-3 py-2">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">Trip Duration</span>
                    <span className="block text-[11px] text-slate-500">
                      Min {result.minRecommendedDays} day{result.minRecommendedDays > 1 ? 's' : ''} for this distance
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease trip days"
                      disabled={days <= result.minRecommendedDays}
                      onClick={() => setDays(prev => Math.max(result.minRecommendedDays, (parseInt(prev, 10) || 1) - 1))}
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center text-slate-800 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-bold text-slate-900 min-w-[54px] text-center">
                      {result.days} Day{result.days > 1 ? 's' : ''}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase trip days"
                      onClick={() => setDays(prev => Math.min(30, (parseInt(prev, 10) || 1) + 1))}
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

              {/* Expandable Complete Fee Breakup */}
              <div className="pt-1 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowFeeBreakup(!showFeeBreakup)}
                  className="w-full flex items-center justify-between py-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <span>View Complete Fee Breakup &amp; Inclusions</span>
                  <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${showFeeBreakup ? 'rotate-180' : ''}`} />
                </button>

                {showFeeBreakup && (
                  <div className="pt-2 pb-1 space-y-2 text-xs border-t border-slate-200/60 animate-in fade-in duration-150">
                    <div className="space-y-1.5 text-slate-600">
                      {result.type === 'local' ? (
                        <>
                          <div className="flex justify-between items-center py-0.5">
                            <span>City Duty Package ({result.hours} Hours):</span>
                            <span className="font-bold text-slate-900">{fmtRs(result.total)}</span>
                          </div>
                          <div className="flex justify-between items-center py-0.5">
                            <span>Extra Hour (beyond {result.hours} hrs):</span>
                            <span className="font-bold text-slate-900">₹{result.extraHr} / hr</span>
                          </div>
                        </>
                      ) : result.type === 'round' ? (
                        <>
                          <div className="flex justify-between items-center py-0.5">
                            <span>Driver Bata ({result.days} {result.days > 1 ? 'Days' : 'Day'} • {fmtRs(result.bata)}/day):</span>
                            <span className="font-bold text-slate-900">{fmtRs(result.totalBata)}</span>
                          </div>
                          <div className="flex justify-between items-center py-0.5">
                            <span>Food Allowance ({result.days} {result.days > 1 ? 'Days' : 'Day'}):</span>
                            <span className={`font-bold ${result.foodProvided ? 'text-emerald-700' : 'text-slate-900'}`}>
                              {result.foodProvided ? '₹0 (Provided by you)' : fmtRs(result.totalFood)}
                            </span>
                          </div>
                          {result.nights > 0 && (
                            <div className="flex justify-between items-center py-0.5">
                              <span>Night Stay ({result.nights} {result.nights > 1 ? 'Nights' : 'Night'}):</span>
                              <span className={`font-bold ${result.stayProvided ? 'text-emerald-700' : 'text-slate-900'}`}>
                                {result.stayProvided ? '₹0 (Provided by you)' : fmtRs(result.totalStay)}
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between items-center py-0.5">
                            <span>Driver Bata ({result.bataDaysLabel || '1 Day'}{result.tierNote ? ` • ${result.tierNote}` : ''}):</span>
                            <span className="font-bold text-slate-900">{fmtRs(result.totalBata)}</span>
                          </div>
                          <div className="flex justify-between items-center py-0.5">
                            <span>Food Allowance{result.foodMultiplier > 1 ? ` (${result.foodMultiplier} Days)` : ''}:</span>
                            <span className={`font-bold ${result.foodProvided ? 'text-emerald-700' : 'text-slate-900'}`}>
                              {result.foodProvided ? '₹0 (Provided by you)' : fmtRs(result.totalFood)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center py-0.5">
                            <span>Return Bus Ticket (Govt SETC / Bus):</span>
                            <span className="font-bold text-slate-900">{fmtRs(result.busFare)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between items-center py-0.5">
                        <span>Fuel, Tolls &amp; Parking:</span>
                        <span className="font-bold text-slate-900">Paid directly by car owner</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-dashed border-slate-200 text-xs text-slate-600 space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-800 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          {result.type === 'local'
                            ? 'Police-verified city acting driver for your personal car.'
                            : `Verified Chauffeur Duty, Food Allowance${result.type === 'oneway' ? ' & Return Bus Fare' : ''} included.`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          {result.type === 'round'
                            ? '1 Day = Up to 12 hrs duty. Hours above package are billed extra.'
                            : 'Advance of ₹500 via UPI locks your verified driver and is 100% deducted from final bill.'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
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
                    className="w-full sm:flex-1 px-5 py-3.5 min-h-[46px] text-sm font-bold shadow-m3-1 justify-center active:scale-[0.99]"
                    text="Book on WhatsApp"
                  />

                  <a
                    href="tel:+918939539211"
                    onClick={() => {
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
