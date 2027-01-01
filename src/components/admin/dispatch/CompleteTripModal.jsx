import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowLeft,
  CheckCircle2,
  Send,
  Copy,
  Check,
  MessageCircle,
  ChevronDown,
  Clock,
  FileText,
  Upload,
  Loader2,
  MapPin,
  AlertTriangle,
  Calendar
} from 'lucide-react';
import { computeTripClosingMath } from './dispatchStore.js';
import { getStandardAdvanceForVehicle } from '../../../utils/tripSchema.js';
import {
  buildCustomerOdoCheckWA,
  buildCustomerFinalBillWA,
  computeTripDays,
  toIsoDate
} from '../../../utils/adminBookingHelper.js';
import {
  parseFastagFile,
  formatIsoToShortDayMonth
} from '../../../utils/fastagStatementParser.js';

const INTERSTATE_ROUTE_RE =
  /\b(pondicherry|puducherry|pondy|auroville|karaikal|tirupati|tirumala|srikalahasti|kanipakam|nellore|chittoor|vijayawada|tada|sullurpeta|renigunta|andhra|bangalore|bengaluru|mysore|mysuru|coorg|madikeri|mangalore|udupi|chikmagalur|hoskote|attibele|karnataka|kerala|kochi|cochin|ernakulam|trivandrum|munnar|alleppey|thekkady|kumily|wayanad|thrissur|guruvayur|palakkad|sabarimala|pamba|nilakkal|hyderabad|telangana)\b/i;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_INDEX = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};

const TIME_12H_OPTIONS = (() => {
  const opts = [];
  for (let h24 = 0; h24 < 24; h24++) {
    const ap = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    for (const m of [0, 15, 30, 45]) {
      const value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const label = `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
      opts.push({ value, label });
    }
  }
  return opts;
})();

function format24hTo12h(hhmm = '') {
  const m = String(hhmm || '').match(/^(\d{2}):(\d{2})/);
  if (!m) return '';
  const h24 = parseInt(m[1], 10);
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${m[2]} ${ap}`;
}

function getTimeOptionsWithCustom(currentHHmm = '') {
  if (!currentHHmm || TIME_12H_OPTIONS.some((o) => o.value === currentHHmm)) {
    return TIME_12H_OPTIONS;
  }
  const custom = { value: currentHHmm, label: format24hTo12h(currentHHmm) };
  return [...TIME_12H_OPTIONS, custom].sort((a, b) => a.value.localeCompare(b.value));
}

function splitDateTimeLocal(dtLocal = '') {
  const s = String(dtLocal || '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!m) return { date: '', time: '' };
  return { date: m[1], time: m[2] };
}

function combineDateTimeLocal(dateStr = '', timeStr = '') {
  const d = String(dateStr || '').trim();
  const t = String(timeStr || '').trim();
  if (!d) return '';
  return `${d}T${t || '06:00'}`;
}

function cleanDigits(raw, maxLen = 6) {
  return String(raw ?? '').replace(/[^\d]/g, '').slice(0, maxLen);
}

function getNowDateTimeLocalIST() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const hh = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day}T${hh}:${map.minute}`;
  } catch (_) {
    return '';
  }
}

function parseTimeTo24h(rawTime = '') {
  const m = String(rawTime || '').match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!m) return '';
  let hh = parseInt(m[1], 10);
  const mm = m[2] ? parseInt(m[2], 10) : 0;
  const ap = (m[3] || '').toLowerCase();
  if (Number.isNaN(hh) || Number.isNaN(mm) || mm > 59) return '';
  if (ap === 'pm' && hh < 12) hh += 12;
  if (ap === 'am' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function parseToDateTimeLocal(rawStr = '', fallbackDate = '', fallbackTime = '') {
  const s = String(rawStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s.slice(0, 16);

  const fallbackIso = toIsoDate(fallbackDate) || getNowDateTimeLocalIST().slice(0, 10);
  const fallbackYear = Number(fallbackIso.slice(0, 4)) || new Date().getFullYear();

  let isoDate = '';
  let hhmm = '';

  if (s) {
    const isoMatch = s.match(/(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) {
      isoDate = isoMatch[1];
    } else {
      const dm = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})(?:[,\s]+(\d{2,4}))?\b/);
      if (dm) {
        const mIdx = MONTH_INDEX[dm[2].toLowerCase()];
        if (mIdx !== undefined) {
          const dd = String(parseInt(dm[1], 10)).padStart(2, '0');
          const mm = String(mIdx + 1).padStart(2, '0');
          const yyyy = dm[3] ? (dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : String(fallbackYear);
          isoDate = `${yyyy}-${mm}-${dd}`;
        }
      }
    }
    const timePart = s.match(/(\d{1,2}:\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))/i);
    if (timePart) hhmm = parseTimeTo24h(timePart[1]);
  }

  if (!isoDate && fallbackDate) isoDate = toIsoDate(fallbackDate);
  if (!hhmm && fallbackTime) hhmm = parseTimeTo24h(fallbackTime);

  if (!isoDate) return '';
  return `${isoDate}T${hhmm || '06:00'}`;
}

function formatDateTimeLocalForDisplay(dtLocal = '') {
  const s = String(dtLocal || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return s;
  const day = parseInt(m[3], 10);
  const mon = MONTH_NAMES[parseInt(m[2], 10) - 1] || '';
  const hh24 = parseInt(m[4], 10);
  const mm = m[5];
  const ap = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${day} ${mon}, ${String(hh12).padStart(2, '0')}:${mm} ${ap}`;
}

function inferEarlyDropEndpoints(trip) {
  const rawRoute = String(trip?.route || trip?.dropLocation || '').trim();
  const rawPickup = String(trip?.pickupLocation || '').split(/\r?\n|https?:\/\//)[0].trim();
  const parts = rawRoute
    .split(/\s*(?:→|➔|->|>|\|)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const returnOrigin = parts[0] || rawPickup || 'Chennai';
  const originBase = returnOrigin.split(',')[0].trim().toLowerCase();

  let dropStop = '';
  for (let i = parts.length - 1; i >= 1; i--) {
    const base = parts[i].split(',')[0].trim().toLowerCase();
    if (base && base !== originBase) {
      dropStop = parts[i];
      break;
    }
  }
  if (!dropStop && trip?.dropLocation) {
    const dl = String(trip.dropLocation).trim();
    if (dl.split(',')[0].trim().toLowerCase() !== originBase) dropStop = dl;
  }

  return { dropStop, returnOrigin };
}

export default function CompleteTripModal({
  trip,
  onClose,
  onConfirmComplete,
  onSaveProgress,
  onSendOdoCheck,
  onSendFinalBill,
  onCopySuccess
}) {
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const dropOdoInputRef = useRef(null);
  const dropLocInputRef = useRef(null);
  const advanceInputRef = useRef(null);
  const stepHeadingRef = useRef(null);

  // 2-Step Ola/Uber Flow: Step 1 = Enter Reading & Extras, Step 2 = Show Bill & Collect
  const [step, setStep] = useState(1);
  const [stepError, setStepError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // Progressive disclosure toggles (kept closed during normal 1-min drop-off)
  const [showDateTime, setShowDateTime] = useState(false);
  const [showMore, setShowMore] = useState(false);

  // Optional FASTag PDF reader
  const [fastagLoading, setFastagLoading] = useState(false);
  const [fastagSummary, setFastagSummary] = useState(null);
  const [fastagError, setFastagError] = useState('');

  // ODO & Timing
  const [startKm, setStartKm] = useState('');
  const [closeKm, setCloseKm] = useState('');
  const [earlyDropEnabled, setEarlyDropEnabled] = useState(false);
  const [dropOdoKm, setDropOdoKm] = useState('');
  const [earlyDropLocation, setEarlyDropLocation] = useState('');
  const [emptyReturnDest, setEmptyReturnDest] = useState('');
  const [emptyReturnKm, setEmptyReturnKm] = useState('');
  const [returnRouteLoading, setReturnRouteLoading] = useState(false);
  const [returnRouteNote, setReturnRouteNote] = useState('');

  const [startDateTime, setStartDateTime] = useState('');
  const [closeDateTime, setCloseDateTime] = useState('');
  const [actualDays, setActualDays] = useState('');
  const [actualHrs, setActualHrs] = useState('');

  // Extras
  const [tollCharges, setTollCharges] = useState('');
  const [tollPlazaCount, setTollPlazaCount] = useState(0);
  const [permitCharges, setPermitCharges] = useState('');
  const [parkingCharges, setParkingCharges] = useState('');
  const [otherExtras, setOtherExtras] = useState('');

  // Payment & Office Settlement
  const [bookingAdvance, setBookingAdvance] = useState('');
  const [customerFuelAdvance, setCustomerFuelAdvance] = useState('');
  const [officeFuelAdvance, setOfficeFuelAdvance] = useState('');
  const [extraChargesNote, setExtraChargesNote] = useState('');
  const [paymentCollector, setPaymentCollector] = useState('Driver');
  const [driverSettledOffline, setDriverSettledOffline] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (trip) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch (_) {}
      }
      const m = computeTripClosingMath(trip);
      setStep(1);
      setStepError('');
      setCopiedKey('');
      setFastagLoading(false);
      setFastagSummary(null);
      setFastagError('');

      setStartKm(m.startKm > 0 ? String(m.startKm) : '');
      const hasSavedEarlyDrop = Number(trip.dropOdoKm) > 0 && Number(trip.emptyReturnKm) > 0;
      const endpoints = inferEarlyDropEndpoints(trip);
      setEarlyDropEnabled(hasSavedEarlyDrop);
      setDropOdoKm(Number(trip.dropOdoKm) > 0 ? String(trip.dropOdoKm) : '');
      setEarlyDropLocation(trip.earlyDropLocation || endpoints.dropStop || '');
      setEmptyReturnDest(trip.emptyReturnDest || endpoints.returnOrigin || 'Chennai');
      setEmptyReturnKm(Number(trip.emptyReturnKm) > 0 ? String(trip.emptyReturnKm) : '');
      setReturnRouteLoading(false);
      setReturnRouteNote('');
      setCloseKm(!hasSavedEarlyDrop && m.closeKm > 0 ? String(m.closeKm) : '');

      const defaultStart = parseToDateTimeLocal(
        trip.startDateTime,
        trip.pickupDate,
        trip.pickupTime
      );
      const defaultClose = parseToDateTimeLocal(
        trip.closeDateTime,
        trip.returnDate || '',
        trip.returnTime || ''
      );
      setStartDateTime(defaultStart);
      setCloseDateTime(defaultClose);
      setActualDays(String(trip.actualDays || trip.days || ''));
      setActualHrs(trip.actualHrs > 0 ? String(trip.actualHrs) : '');
      setShowDateTime(false);

      setTollCharges(m.tollCharges > 0 ? String(m.tollCharges) : '');
      setTollPlazaCount(Number(trip.tollPlazaCount) > 0 ? Number(trip.tollPlazaCount) : 0);
      setPermitCharges(m.permitCharges > 0 ? String(m.permitCharges) : '');
      setParkingCharges(m.parkingCharges > 0 ? String(m.parkingCharges) : '');
      setOtherExtras(m.otherExtras > 0 ? String(m.otherExtras) : '');

      setBookingAdvance(m.bookingAdvance > 0 ? String(m.bookingAdvance) : '');
      setCustomerFuelAdvance(m.customerFuelAdvance > 0 ? String(m.customerFuelAdvance) : '');
      setOfficeFuelAdvance(m.officeFuelAdvance > 0 ? String(m.officeFuelAdvance) : '');
      setExtraChargesNote(trip.extraChargesNote || '');
      setPaymentCollector(trip.paymentCollector === 'Office' ? 'Office' : 'Driver');
      setDriverSettledOffline(Boolean(trip.driverSettledOffline || trip.commissionSettled));
      setShowMore(false);
    } else if (dlg.open) {
      dlg.close();
    }
  }, [trip]);

  if (!trip) return null;

  const isLocalPkg = Number(trip.includedHrs) > 0;
  const catLower = String(trip.tripCategory || '').toLowerCase();
  const isOutstationRoundTrip =
    !isLocalPkg &&
    !catLower.includes('airport') &&
    !catLower.includes('one-way') &&
    !catLower.includes('oneway') &&
    !catLower.includes('local') &&
    !catLower.includes('acting');
  const startKmNum = Number(startKm) || 0;
  const closeKmNum = Number(closeKm) || 0;
  const dropOdoKmNum = earlyDropEnabled ? Number(dropOdoKm) || 0 : 0;
  const emptyReturnKmNum = earlyDropEnabled ? Number(emptyReturnKm) || 0 : 0;
  const actualDaysNum = Number(actualDays) || 0;
  const actualHrsNum = Number(actualHrs) || 0;
  const tollNum = Number(tollCharges) || 0;
  const permitNum = Number(permitCharges) || 0;
  const parkingNum = Number(parkingCharges) || 0;
  const otherNum = Number(otherExtras) || 0;
  const advanceNum = Number(bookingAdvance) || 0;
  const custFuelNum = Number(customerFuelAdvance) || 0;
  const officeFuelNum = Number(officeFuelAdvance) || 0;
  const suggestedAdv =
    Number(trip.suggestedAdvance) || getStandardAdvanceForVehicle(trip.vehicle) || 500;
  const advChoices = Array.from(new Set([0, 500, 1000, suggestedAdv])).sort((a, b) => a - b);

  const math = computeTripClosingMath(trip, {
    advance: advanceNum,
    startKm: startKmNum,
    closeKm: closeKmNum,
    dropOdoKm: dropOdoKmNum,
    emptyReturnKm: emptyReturnKmNum,
    actualDays: isLocalPkg ? undefined : (actualDaysNum > 0 ? actualDaysNum : undefined),
    actualHrs: actualHrsNum,
    tollCharges: tollNum,
    tollPlazaCount,
    permitCharges: permitNum,
    parkingCharges: parkingNum,
    otherExtras: otherNum,
    customerFuelAdvance: custFuelNum,
    officeFuelAdvance: officeFuelNum,
    paymentCollector
  });

  const routeCheckStr = `${trip.route || ''} ${trip.dropLocation || ''} ${trip.pickupLocation || ''}`;
  const isPureTamilNaduTrip = !INTERSTATE_ROUTE_RE.test(routeCheckStr) && !(Number(trip.statePermit) > 0);
  const showTnPermitWarning = isPureTamilNaduTrip && permitNum > 0;

  const hasOdoOrderError = earlyDropEnabled
    ? startKmNum > 0 && dropOdoKmNum > 0 && dropOdoKmNum < startKmNum
    : startKmNum > 0 && closeKmNum > 0 && closeKmNum < startKmNum;

  const syncDurationFromPickers = (nextStart, nextClose) => {
    if (!nextStart || !nextClose) return;
    if (isLocalPkg) {
      const ms = Date.parse(nextClose) - Date.parse(nextStart);
      if (ms > 0) {
        const hrs = Math.max(1, Math.ceil(ms / 3600000));
        setActualHrs(String(hrs));
      }
    } else {
      const startIso = nextStart.slice(0, 10);
      const closeIso = nextClose.slice(0, 10);
      if (startIso && closeIso && closeIso >= startIso) {
        const d = computeTripDays(startIso, closeIso);
        if (d >= 1) setActualDays(String(d));
      }
    }
  };

  const handleStartPickerChange = (val) => {
    setStartDateTime(val);
    syncDurationFromPickers(val, closeDateTime);
  };

  const handleClosePickerChange = (val) => {
    setCloseDateTime(val);
    syncDurationFromPickers(startDateTime, val);
  };

  const applyFastagResult = (res) => {
    if (!res?.ok || !(res.totalToll > 0)) return false;
    setTollCharges(String(res.totalToll));
    setTollPlazaCount(Number(res.plazaCount) || 0);
    if (!isLocalPkg && res.actualDays > 0) {
      setActualDays(String(res.actualDays));
    }
    if (!startDateTime.trim() && res.firstDateTime) {
      setStartDateTime(parseToDateTimeLocal(res.firstDateTime, res.fromDate || trip.pickupDate));
    }
    if (!closeDateTime.trim() && res.lastDateTime) {
      setCloseDateTime(parseToDateTimeLocal(res.lastDateTime, res.toDate || trip.returnDate || trip.pickupDate));
    }
    setFastagSummary(res);
    setFastagError('');
    return true;
  };

  const handleFastagFileSelect = async (file) => {
    if (!file) return;
    setFastagLoading(true);
    setFastagError('');
    try {
      const res = await parseFastagFile(file, {
        tripStartDate: trip.pickupDate || '',
        tripEndDate: trip.returnDate || ''
      });
      if (!applyFastagResult(res)) {
        setFastagError(res?.error || 'Could not detect toll total from this PDF.');
      }
    } catch (_) {
      setFastagError('Could not read PDF — enter Toll (₹) directly.');
    } finally {
      setFastagLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const fetchGoogleReturnKm = async (fromPlace, toPlace) => {
    const cleanFrom = String(fromPlace || '').trim();
    const cleanTo = String(toPlace || '').trim();
    if (!cleanFrom || !cleanTo) {
      setReturnRouteNote('Enter Drop City and Return City');
      return;
    }
    setReturnRouteLoading(true);
    setReturnRouteNote('');
    try {
      const params = new URLSearchParams({
        originText: cleanFrom,
        destText: cleanTo
      });
      const res = await fetch(`/api/route-distance?${params.toString()}`);
      const data = res.ok ? await res.json() : null;
      const km = Math.round(Number(data?.oneWayKm || data?.totalKm || 0));
      if (km > 0) {
        setEmptyReturnKm(String(km));
        setReturnRouteNote(
          `Google Routes: ${cleanFrom.split(',')[0]} → ${cleanTo.split(',')[0]} = +${km} km`
        );
      } else {
        setReturnRouteNote('Could not find route — type return km');
      }
    } catch (_) {
      setReturnRouteNote('Network error — type return km');
    } finally {
      setReturnRouteLoading(false);
    }
  };

  const handleToggleEarlyDrop = (checked) => {
    setEarlyDropEnabled(checked);
    setStepError('');
    if (checked) {
      if (!dropOdoKm && closeKm) {
        setDropOdoKm(closeKm);
      }
      const endpoints = inferEarlyDropEndpoints(trip);
      const nextFrom = earlyDropLocation || endpoints.dropStop;
      const nextTo = emptyReturnDest || endpoints.returnOrigin || 'Chennai';
      if (!earlyDropLocation && nextFrom) setEarlyDropLocation(nextFrom);
      if (!emptyReturnDest && nextTo) setEmptyReturnDest(nextTo);

      if (!emptyReturnKm && nextFrom && nextTo) {
        fetchGoogleReturnKm(nextFrom, nextTo);
      }

      if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
        requestAnimationFrame(() => {
          if (!dropOdoKm && !closeKm && dropOdoInputRef.current) {
            dropOdoInputRef.current.focus({ preventScroll: true });
          } else if (!nextFrom && dropLocInputRef.current) {
            dropLocInputRef.current.focus({ preventScroll: true });
          }
        });
      }
    }
  };

  const buildClosingPayload = (advOverride = advanceNum) => ({
    advance: advOverride,
    startKm: startKmNum,
    closeKm: math.closeKm,
    dropOdoKm: earlyDropEnabled ? dropOdoKmNum : 0,
    emptyReturnKm: earlyDropEnabled ? emptyReturnKmNum : 0,
    earlyDropLocation: earlyDropEnabled ? earlyDropLocation.trim() : '',
    emptyReturnDest: earlyDropEnabled ? emptyReturnDest.trim() : '',
    totalKm: math.actualKm,
    startDateTime: formatDateTimeLocalForDisplay(startDateTime),
    closeDateTime: formatDateTimeLocalForDisplay(closeDateTime),
    actualDays: actualDaysNum,
    actualHrs: actualHrsNum,
    tollCharges: tollNum,
    tollPlazaCount: tollNum > 0 ? tollPlazaCount : 0,
    permitCharges: permitNum,
    parkingCharges: parkingNum,
    otherExtras: otherNum,
    driverBata: math.driverBata,
    includedKm: math.includedKm,
    extraKmCharge: math.extraKmCharge,
    extraHrCharge: math.extraHrCharge,
    extraCharges: math.totalExtras,
    customerFuelAdvance: custFuelNum,
    officeFuelAdvance: officeFuelNum,
    extraChargesNote: extraChargesNote.trim(),
    paymentCollector
  });

  const persistDraftProgress = (advOverride = advanceNum) => {
    if (!onSaveProgress) return;
    const nextMath =
      advOverride === advanceNum
        ? math
        : computeTripClosingMath(trip, {
            advance: advOverride,
            startKm: startKmNum,
            closeKm: closeKmNum,
            dropOdoKm: dropOdoKmNum,
            emptyReturnKm: emptyReturnKmNum,
            actualDays: isLocalPkg ? undefined : (actualDaysNum > 0 ? actualDaysNum : undefined),
            actualHrs: actualHrsNum,
            tollCharges: tollNum,
            tollPlazaCount,
            permitCharges: permitNum,
            parkingCharges: parkingNum,
            otherExtras: otherNum,
            customerFuelAdvance: custFuelNum,
            officeFuelAdvance: officeFuelNum,
            paymentCollector
          });
    onSaveProgress({
      ...trip,
      ...buildClosingPayload(advOverride),
      balance: nextMath.customerBalanceToCollect,
      updatedAt: new Date().toISOString()
    });
  };

  const goToStep = (nextStep) => {
    if (nextStep === 2 && hasOdoOrderError) {
      setStepError('Close Km cannot be less than Start Km.');
      return;
    }
    setStepError('');
    if (nextStep === 2) {
      persistDraftProgress();
    }
    setStep(nextStep);
    requestAnimationFrame(() => {
      if (dialogRef.current) dialogRef.current.scrollTop = 0;
      stepHeadingRef.current?.focus({ preventScroll: true });
    });
  };

  const openAdvanceEditor = () => {
    setShowMore(true);
    requestAnimationFrame(() => {
      if (advanceInputRef.current) {
        advanceInputRef.current.focus({ preventScroll: false });
        advanceInputRef.current.select?.();
      }
    });
  };

  const copyText = async (key, text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onCopySuccess?.(`${label} copied — Ctrl+V in WhatsApp!`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch (_) {}
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (step === 1) {
      goToStep(2);
      return;
    }
    const nowIso = new Date().toISOString();
    onConfirmComplete({
      ...trip,
      ...buildClosingPayload(),
      manifestStatus: 'Completed',
      closedBy: trip.closedBy || 'admin',
      driverCloseLocked: true,
      driverSettledOffline,
      commissionSettled: driverSettledOffline,
      driverSettledAt: driverSettledOffline ? trip.driverSettledAt || nowIso : '',
      commissionSettledAt: driverSettledOffline ? trip.driverSettledAt || nowIso : '',
      finalCollected: math.customerBalanceToCollect,
      balance: 0,
      completedAt: trip.completedAt || nowIso,
      updatedAt: nowIso
    });
  };

  const canSendOdoCheck = Boolean(
    startKmNum > 0 || math.closeKm > 0 || math.actualKm > 0 || startDateTime.trim() || closeDateTime.trim()
  );

  const tripPlateClean = String(trip.vehicleNumber || '').replace(/\s+/g, '').toUpperCase();
  const slipPlateClean = String(fastagSummary?.vehicleNumber || '').replace(/\s+/g, '').toUpperCase();
  const hasPlateDiff = Boolean(tripPlateClean && slipPlateClean && tripPlateClean !== slipPlateClean);

  const compactDateSummary = [
    startDateTime ? formatDateTimeLocalForDisplay(startDateTime) : '',
    closeDateTime ? formatDateTimeLocalForDisplay(closeDateTime) : ''
  ]
    .filter(Boolean)
    .join(' → ');

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="close-trip-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="p-0 m-auto bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] max-w-md w-[calc(100%-24px)] sm:w-full shadow-2xl max-h-[92dvh] overflow-y-auto overscroll-contain text-[var(--md-sys-color-on-surface)]"
    >
      <div className="p-4 sm:p-5 space-y-4">
        {/* Clean Step Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] pb-3">
          <div className="flex items-center gap-2 min-w-0">
            {step === 2 && (
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="min-h-[40px] min-w-[40px] -ml-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center shrink-0"
                aria-label="Back to reading"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  id="close-trip-dialog-title"
                  className="font-semibold text-base text-[var(--md-sys-color-on-surface)] outline-none"
                >
                  {step === 1 ? 'Enter Reading' : 'Collect & Close'}
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                  Step {step} of 2
                </span>
              </div>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate mt-0.5">
                #{trip.id} · {trip.customerName}
                {trip.driverName ? ` · ${trip.driverName}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 1 ? (
            /* ============================================================
               STEP 1: ENTER NUMBERS ONLY (15 Seconds — Zero Clutter)
               ============================================================ */
            <>
              {/* 1. Odometer */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                    Odometer (Km)
                  </span>
                  {math.actualKm > 0 && (
                    <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      {math.actualKm.toLocaleString('en-IN')} km
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="adm-start-km" className="block text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1">
                      Start Km
                    </label>
                    <input
                      id="adm-start-km"
                      name="startKm"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      placeholder="0"
                      value={startKm}
                      onChange={(e) => {
                        setStartKm(cleanDigits(e.target.value, 7));
                        if (stepError) setStepError('');
                      }}
                      className="w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                    />
                  </div>

                  {earlyDropEnabled ? (
                    <div>
                      <label htmlFor="adm-drop-odo-km" className="block text-[11px] font-semibold text-blue-700 dark:text-blue-300 mb-1">
                        Drop ODO Km
                      </label>
                      <input
                        ref={dropOdoInputRef}
                        id="adm-drop-odo-km"
                        name="dropOdoKm"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={dropOdoKm}
                        onChange={(e) => {
                          setDropOdoKm(cleanDigits(e.target.value, 7));
                          if (stepError) setStepError('');
                        }}
                        className="w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-blue-400 dark:border-blue-700 rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="adm-close-km" className="block text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1">
                        Close Km
                      </label>
                      <input
                        id="adm-close-km"
                        name="closeKm"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={closeKm}
                        onChange={(e) => {
                          setCloseKm(cleanDigits(e.target.value, 7));
                          if (stepError) setStepError('');
                        }}
                        aria-invalid={hasOdoOrderError ? 'true' : undefined}
                        className={`w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3] ${
                          hasOdoOrderError
                            ? 'border-amber-500 ring-1 ring-amber-500/40'
                            : 'border-slate-300 dark:border-[#4A4E52]'
                        }`}
                      />
                    </div>
                  )}
                </div>

                {math.actualKm > 0 && math.includedKm > 0 && (
                  <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                    {math.extraKm > 0
                      ? `Included ${math.includedKm.toLocaleString('en-IN')} km · +${math.extraKm.toLocaleString('en-IN')} extra km @ ₹${math.extraKmRate}/km`
                      : `Within ${math.includedKm.toLocaleString('en-IN')} km minimum`}
                  </p>
                )}

                {/* Early Drop + Return Km (only revealed if toggled) */}
                {earlyDropEnabled && (
                  <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 p-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="adm-early-drop-loc" className="block text-[10px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-0.5">
                          Dropped At
                        </label>
                        <input
                          ref={dropLocInputRef}
                          id="adm-early-drop-loc"
                          name="earlyDropLocation"
                          type="text"
                          placeholder="Vellore"
                          value={earlyDropLocation}
                          onChange={(e) => setEarlyDropLocation(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-lg text-xs text-slate-900 dark:text-[#E3E3E3]"
                        />
                      </div>
                      <div>
                        <label htmlFor="adm-return-dest" className="block text-[10px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-0.5">
                          Return To
                        </label>
                        <input
                          id="adm-return-dest"
                          name="emptyReturnDest"
                          type="text"
                          placeholder="Porur, Chennai"
                          value={emptyReturnDest}
                          onChange={(e) => setEmptyReturnDest(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-lg text-xs text-slate-900 dark:text-[#E3E3E3]"
                        />
                      </div>
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label htmlFor="adm-empty-return-km" className="block text-[10px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-0.5">
                          Empty Return (+Km)
                        </label>
                        <input
                          id="adm-empty-return-km"
                          name="emptyReturnKm"
                          type="text"
                          inputMode="numeric"
                          placeholder="124"
                          value={emptyReturnKm}
                          onChange={(e) => setEmptyReturnKm(cleanDigits(e.target.value, 4))}
                          className="w-full min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-lg text-xs font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={returnRouteLoading}
                        onClick={() => fetchGoogleReturnKm(earlyDropLocation, emptyReturnDest)}
                        className="min-h-[38px] px-3 rounded-lg bg-blue-100 dark:bg-blue-900/60 hover:bg-blue-200/80 text-blue-900 dark:text-blue-100 border border-blue-300 dark:border-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        {returnRouteLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MapPin className="w-3.5 h-3.5" />
                        )}
                        <span>Google Km</span>
                      </button>
                    </div>

                    <div role="status" aria-live="polite" className="text-[11px] text-blue-900 dark:text-blue-200 space-y-0.5">
                      {returnRouteNote && <p>{returnRouteNote}</p>}
                      {math.dropRunKm > 0 && emptyReturnKmNum > 0 && (
                        <p className="font-mono font-semibold">
                          Drop {math.dropRunKm.toLocaleString('en-IN')} km + Return {emptyReturnKmNum.toLocaleString('en-IN')} km = {math.actualKm.toLocaleString('en-IN')} km
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Extras (Toll, Parking, Permit) */}
              <div className="space-y-2 pt-3 border-t border-[var(--md-sys-color-outline-variant)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                    Extras (₹)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      id="adm-fastag-pdf-upload"
                      name="fastagFile"
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => handleFastagFileSelect(e.target.files?.[0])}
                      className="sr-only"
                    />
                    <label
                      htmlFor="adm-fastag-pdf-upload"
                      className="text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer select-none"
                    >
                      {fastagLoading ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Reading PDF...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3 h-3" />
                          <span>FASTag PDF</span>
                        </>
                      )}
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="adm-toll" className="block text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1 truncate">
                      {tollPlazaCount > 0 ? `Toll (${tollPlazaCount}P)` : 'Toll'}
                    </label>
                    <input
                      id="adm-toll"
                      name="tollCharges"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      placeholder="0"
                      value={tollCharges}
                      onChange={(e) => {
                        const next = cleanDigits(e.target.value);
                        setTollCharges(next);
                        if (fastagSummary && Number(next) !== fastagSummary.totalToll) {
                          setTollPlazaCount(0);
                        }
                      }}
                      className="w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-parking" className="block text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1">
                      Parking
                    </label>
                    <input
                      id="adm-parking"
                      name="parkingCharges"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      placeholder="0"
                      value={parkingCharges}
                      onChange={(e) => setParkingCharges(cleanDigits(e.target.value))}
                      className="w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-permit" className="block text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] mb-1">
                      Permit
                    </label>
                    <input
                      id="adm-permit"
                      name="permitCharges"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="done"
                      placeholder="0"
                      value={permitCharges}
                      onChange={(e) => setPermitCharges(cleanDigits(e.target.value))}
                      className={`w-full min-h-[48px] px-3 py-2 bg-white dark:bg-[#1E1F20] border rounded-xl text-base font-mono font-bold text-slate-900 dark:text-[#E3E3E3] ${
                        showTnPermitWarning
                          ? 'border-amber-500 ring-1 ring-amber-500/40'
                          : 'border-slate-300 dark:border-[#4A4E52]'
                      }`}
                    />
                  </div>
                </div>

                {/* FASTag status & TN Permit guard */}
                <div role="status" aria-live="polite" className="empty:hidden space-y-1.5">
                  {fastagSummary && (
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span className="inline-flex items-center gap-1 truncate">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {fastagSummary.bank}
                            {fastagSummary.vehicleNumber ? ` · ${fastagSummary.vehicleNumber}` : ''}
                          </span>
                        </span>
                        <span className="font-mono shrink-0">
                          ₹{fastagSummary.totalToll.toLocaleString('en-IN')}
                          {fastagSummary.plazaCount > 0 ? ` (${fastagSummary.plazaCount}P)` : ''}
                        </span>
                      </div>
                      {(fastagSummary.fromDate || fastagSummary.actualDays > 0) && (
                        <p className="text-[10px] text-emerald-800 dark:text-emerald-300">
                          {formatIsoToShortDayMonth(fastagSummary.fromDate)}
                          {fastagSummary.toDate && fastagSummary.toDate !== fastagSummary.fromDate
                            ? ` – ${formatIsoToShortDayMonth(fastagSummary.toDate)}`
                            : ''}
                          {fastagSummary.actualDays > 0 ? ` · ${fastagSummary.actualDays} Days` : ''}
                        </p>
                      )}
                      {hasPlateDiff && (
                        <p className="text-[10px] font-medium text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>
                            FASTag plate ({slipPlateClean}) differs from cab ({tripPlateClean})
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                  {fastagError && (
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {fastagError}
                    </p>
                  )}
                </div>

                {showTnPermitWarning && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>100% Tamil Nadu trip — Permit may not apply.</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPermitCharges('')}
                      className="font-bold underline shrink-0"
                    >
                      Clear ₹{permitNum}
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Quiet Compact Trip Time & Optional Toggles Row */}
              <div className="pt-2 border-t border-[var(--md-sys-color-outline-variant)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                  <button
                    type="button"
                    onClick={() => setShowDateTime((v) => !v)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {isLocalPkg
                        ? `${actualHrs || trip.includedHrs || 8} Hrs`
                        : `${actualDays || trip.days || 1} ${(Number(actualDays || trip.days || 1) === 1 ? 'Day' : 'Days')}`}
                      {compactDateSummary ? ` · ${compactDateSummary}` : ''}
                    </span>
                    <span className="text-[var(--md-sys-color-primary)] underline">
                      {showDateTime ? 'Hide' : 'Edit'}
                    </span>
                  </button>

                  {isOutstationRoundTrip && (
                    <button
                      type="button"
                      onClick={() => handleToggleEarlyDrop(!earlyDropEnabled)}
                      className={`font-semibold ${
                        earlyDropEnabled
                          ? 'text-blue-700 dark:text-blue-300 underline'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      {earlyDropEnabled ? '✓ Early Drop' : '+ Early Drop'}
                    </button>
                  )}
                </div>

                {showDateTime && (() => {
                  const st = splitDateTimeLocal(startDateTime);
                  const cl = splitDateTimeLocal(closeDateTime);
                  const fallbackDate = st.date || toIsoDate(trip.pickupDate) || getNowDateTimeLocalIST().slice(0, 10);
                  return (
                    <div className="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#9AA0A6]">
                            Start Date &amp; Time
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#9AA0A6]">
                            {isLocalPkg ? 'Hrs' : 'Days'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[1fr_108px_56px] gap-1.5">
                          <input
                            id="adm-start-date"
                            name="startDate"
                            aria-label="Start Date"
                            type="date"
                            value={st.date}
                            onChange={(e) =>
                              handleStartPickerChange(combineDateTimeLocal(e.target.value, st.time || '06:00'))
                            }
                            className="w-full min-h-[42px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-900 dark:text-[#E3E3E3]"
                          />
                          <select
                            id="adm-start-time"
                            name="startTime"
                            aria-label="Start Time (AM/PM)"
                            value={st.time}
                            onChange={(e) =>
                              handleStartPickerChange(combineDateTimeLocal(st.date || fallbackDate, e.target.value))
                            }
                            className="w-full min-h-[42px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-900 dark:text-[#E3E3E3]"
                          >
                            <option value="">Time</option>
                            {getTimeOptionsWithCustom(st.time).map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          <input
                            id="adm-duration"
                            name={isLocalPkg ? 'actualHrs' : 'actualDays'}
                            aria-label={isLocalPkg ? 'Hours' : 'Days'}
                            type="text"
                            inputMode="numeric"
                            placeholder={isLocalPkg ? String(trip.includedHrs || 8) : String(trip.days || 1)}
                            value={isLocalPkg ? actualHrs : actualDays}
                            onChange={(e) =>
                              isLocalPkg
                                ? setActualHrs(cleanDigits(e.target.value, 2))
                                : setActualDays(cleanDigits(e.target.value, 2))
                            }
                            className="w-full min-h-[42px] px-1.5 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold text-center text-slate-900 dark:text-[#E3E3E3]"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#9AA0A6]">
                            Close Date &amp; Time
                          </span>
                          <button
                            type="button"
                            onClick={() => handleClosePickerChange(getNowDateTimeLocalIST())}
                            className="text-[11px] font-bold text-[var(--md-sys-color-primary)] hover:underline inline-flex items-center gap-0.5"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Set Now</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-[1fr_108px] gap-1.5">
                          <input
                            id="adm-close-date"
                            name="closeDate"
                            aria-label="Close Date"
                            type="date"
                            value={cl.date}
                            onChange={(e) =>
                              handleClosePickerChange(combineDateTimeLocal(e.target.value, cl.time || '21:00'))
                            }
                            className="w-full min-h-[42px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-900 dark:text-[#E3E3E3]"
                          />
                          <select
                            id="adm-close-time"
                            name="closeTime"
                            aria-label="Close Time (AM/PM)"
                            value={cl.time}
                            onChange={(e) =>
                              handleClosePickerChange(combineDateTimeLocal(cl.date || fallbackDate, e.target.value))
                            }
                            className="w-full min-h-[42px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-900 dark:text-[#E3E3E3]"
                          >
                            <option value="">Time</option>
                            {getTimeOptionsWithCustom(cl.time).map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {stepError && (
                <p role="status" aria-live="polite" className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {stepError}
                </p>
              )}

              {/* Step 1 Sticky Footer: Live Balance + 1 Primary CTA */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--md-sys-color-outline-variant)]">
                <div>
                  <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                    Balance
                  </span>
                  <strong className="font-mono text-lg font-extrabold text-[var(--md-sys-color-on-surface)]">
                    ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
                  </strong>
                </div>
                <button
                  type="submit"
                  className="min-h-[48px] px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold"
                >
                  Review Bill
                </button>
              </div>
            </>
          ) : (
            /* ============================================================
               STEP 2: SHOW BILL & COLLECT (Customer-Facing Clarity)
               ============================================================ */
            <>
              {/* Hero Balance Card (Ola / Uber "Collect Cash" Pattern) */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3">
                <div className="text-center pb-3 border-b border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Balance to Collect
                  </p>
                  <p className="font-mono text-3xl font-extrabold tracking-tight text-white mt-0.5">
                    ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
                  </p>
                  {math.actualKm > 0 && (
                    <p className="text-[11px] text-slate-400 mt-1">
                      {math.actualKm.toLocaleString('en-IN')} km
                      {!isLocalPkg && math.effectiveDays > 0 ? ` · ${math.effectiveDays} ${math.effectiveDays === 1 ? 'Day' : 'Days'}` : ''}
                      {isLocalPkg && actualHrsNum > 0 ? ` · ${actualHrsNum} Hrs` : ''}
                    </p>
                  )}
                </div>

                {/* Clean Itemized Breakdown */}
                <div className="text-xs space-y-1.5">
                  {math.earlyDropActive && (
                    <div className="flex justify-between text-blue-300 text-[11px] pb-1 border-b border-slate-800">
                      <span>
                        ODO {startKmNum > 0 ? `${startKmNum.toLocaleString('en-IN')} → ` : ''}
                        {dropOdoKmNum.toLocaleString('en-IN')}
                        {earlyDropLocation ? ` (${earlyDropLocation.split(',')[0]})` : ''} + {emptyReturnKmNum} km return
                      </span>
                      <span className="font-mono font-bold">{math.actualKm.toLocaleString('en-IN')} km</span>
                    </div>
                  )}

                  {math.isItemizedOutstation ? (
                    <>
                      <div className="flex justify-between text-slate-300">
                        <span>Base ({math.billableKm.toLocaleString('en-IN')} km × ₹{math.extraKmRate})</span>
                        <span className="font-mono">₹{math.kmBaseAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>
                          {math.effectiveDays > 1 && math.perDayBata > 0
                            ? `Driver Bata (${math.effectiveDays} × ₹${math.perDayBata.toLocaleString('en-IN')})`
                            : 'Driver Bata'}
                        </span>
                        <span className="font-mono">₹{math.driverBata.toLocaleString('en-IN')}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-slate-300">
                      <span>Base Fare{math.includedKm > 0 ? ` (${math.includedKm} km)` : ''}</span>
                      <span className="font-mono">₹{math.baseFare.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {!math.isItemizedOutstation && math.extraKmCharge > 0 && (
                    <div className="flex justify-between text-amber-300">
                      <span>Extra ({math.extraKm} km × ₹{math.extraKmRate})</span>
                      <span className="font-mono">+₹{math.extraKmCharge.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.extraHrCharge > 0 && (
                    <div className="flex justify-between text-amber-300">
                      <span>Extra ({math.extraHrs} hr × ₹{math.extraHrRate})</span>
                      <span className="font-mono">+₹{math.extraHrCharge.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.tollCharges > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>
                        {tollPlazaCount > 0
                          ? `Tolls (${tollPlazaCount} ${tollPlazaCount === 1 ? 'Plaza' : 'Plazas'})`
                          : 'Tolls'}
                      </span>
                      <span className="font-mono">₹{math.tollCharges.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.permitCharges > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Permit</span>
                      <span className="font-mono">₹{math.permitCharges.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.parkingCharges > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Parking</span>
                      <span className="font-mono">₹{math.parkingCharges.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.otherExtras > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Other</span>
                      <span className="font-mono">₹{math.otherExtras.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {(math.isItemizedOutstation || math.totalExtras > 0) && (
                    <div className="flex justify-between text-slate-200 font-semibold pt-1.5 border-t border-slate-800">
                      <span>Total Fare</span>
                      <span className="font-mono">₹{math.grossCustomerBill.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {math.bookingAdvance > 0 ? (
                    <div className="flex items-center justify-between text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span>Advance Paid</span>
                        <button
                          type="button"
                          onClick={openAdvanceEditor}
                          className="text-[10px] font-semibold text-slate-300 hover:text-white underline underline-offset-2"
                        >
                          Edit
                        </button>
                      </span>
                      <span className="font-mono">-₹{math.bookingAdvance.toLocaleString('en-IN')}</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                      <span>Advance Paid: ₹0</span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setBookingAdvance(String(suggestedAdv));
                            persistDraftProgress(suggestedAdv);
                          }}
                          className="px-2 py-0.5 rounded-full bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/70 text-[11px] font-semibold"
                        >
                          + Add ₹{suggestedAdv.toLocaleString('en-IN')}
                        </button>
                        <button
                          type="button"
                          onClick={openAdvanceEditor}
                          className="text-[10px] font-semibold text-slate-300 hover:text-white underline underline-offset-2"
                        >
                          Other
                        </button>
                      </div>
                    </div>
                  )}

                  {math.customerFuelAdvance > 0 && (
                    <div className="flex justify-between text-emerald-300">
                      <span>Cash Paid on Trip</span>
                      <span className="font-mono">-₹{math.customerFuelAdvance.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 1 Primary CTA: Close Trip */}
              <button
                type="submit"
                className="w-full min-h-[52px] px-5 py-3 bg-emerald-700 hover:bg-emerald-600 text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Close Trip</span>
              </button>

              {/* Quiet Secondary Share Row (WhatsApp + Copy) */}
              <div className="flex items-center justify-center gap-4 pt-0.5">
                {onSendFinalBill && (
                  <button
                    type="button"
                    onClick={() => {
                      persistDraftProgress();
                      onSendFinalBill({ ...trip, advance: advanceNum }, math, buildClosingPayload());
                    }}
                    className="min-h-[38px] px-3 text-xs font-semibold text-[var(--md-sys-color-primary)] hover:underline inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Bill on WhatsApp</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    persistDraftProgress();
                    copyText(
                      'bill',
                      buildCustomerFinalBillWA({ ...trip, advance: advanceNum }, math, buildClosingPayload()),
                      'Final Bill'
                    );
                  }}
                  className="min-h-[38px] px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1.5"
                >
                  {copiedKey === 'bill' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'bill' ? 'Copied' : 'Copy Bill'}</span>
                </button>
              </div>

              {/* Quiet Collapsible More Options (Hidden unless needed) */}
              <div className="border-t border-[var(--md-sys-color-outline-variant)] pt-2">
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  aria-expanded={showMore}
                  className="w-full min-h-[36px] flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                >
                  <span>More options</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showMore ? 'rotate-180' : ''}`} />
                </button>

                {showMore && (
                  <div className="mt-2.5 p-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] space-y-3">
                    <fieldset className="space-y-1.5">
                      <legend className="block text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                        Who received the balance?
                      </legend>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { value: 'Driver', label: 'Driver' },
                          { value: 'Office', label: 'Office UPI' }
                        ].map((opt) => {
                          const active = paymentCollector === opt.value;
                          return (
                            <label
                              key={opt.value}
                              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer text-center ${
                                active
                                  ? 'bg-blue-50 text-blue-900 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700'
                                  : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-300 dark:border-[#4A4E52]'
                              }`}
                            >
                              <input
                                type="radio"
                                name="adminPaymentCollector"
                                value={opt.value}
                                checked={active}
                                onChange={() => setPaymentCollector(opt.value)}
                                className="sr-only"
                              />
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                              <span>{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                    {canSendOdoCheck && (
                      <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--md-sys-color-outline-variant)]">
                        <button
                          type="button"
                          onClick={() => {
                            persistDraftProgress();
                            copyText(
                              'odo',
                              buildCustomerOdoCheckWA({ ...trip, advance: advanceNum }, buildClosingPayload()),
                              'ODO Check'
                            );
                          }}
                          className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          {copiedKey === 'odo' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'odo' ? 'ODO Copied' : 'Copy ODO Check'}</span>
                        </button>
                        {onSendOdoCheck && (
                          <button
                            type="button"
                            onClick={() => {
                              persistDraftProgress();
                              onSendOdoCheck({ ...trip, advance: advanceNum }, buildClosingPayload());
                            }}
                            className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp ODO</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                        <label htmlFor="adm-booking-advance" className="block text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                          Advance Paid (₹)
                        </label>
                        <div className="flex items-center gap-1">
                          {advChoices.map((amt) => {
                            const isSelected = advanceNum === amt;
                            return (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => {
                                  const nextVal = amt > 0 ? String(amt) : '';
                                  setBookingAdvance(nextVal);
                                  persistDraftProgress(amt);
                                }}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 ${
                                  isSelected
                                    ? 'bg-blue-50 text-blue-900 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700'
                                    : 'bg-white dark:bg-[#1E1F20] text-slate-600 dark:text-[#C4C7C5] border-slate-300 dark:border-[#4A4E52]'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 shrink-0" />}
                                <span>₹{amt.toLocaleString('en-IN')}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <input
                        ref={advanceInputRef}
                        id="adm-booking-advance"
                        name="advance"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={bookingAdvance}
                        onChange={(e) => setBookingAdvance(cleanDigits(e.target.value))}
                        onBlur={() => persistDraftProgress()}
                        className="w-full min-h-[42px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                      />
                    </div>

                    <div>
                      <label htmlFor="adm-cust-fuel" className="block text-xs font-semibold text-[var(--md-sys-color-on-surface)] mb-1">
                        Customer Paid Driver on Trip (₹)
                      </label>
                      <input
                        id="adm-cust-fuel"
                        name="customerFuelAdvance"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={customerFuelAdvance}
                        onChange={(e) => setCustomerFuelAdvance(cleanDigits(e.target.value))}
                        className="w-full min-h-[42px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                      />
                    </div>

                    <div>
                      <label htmlFor="adm-other" className="block text-xs font-semibold text-[var(--md-sys-color-on-surface)] mb-1">
                        Other Charges (₹)
                      </label>
                      <input
                        id="adm-other"
                        name="otherExtras"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={otherExtras}
                        onChange={(e) => setOtherExtras(cleanDigits(e.target.value))}
                        className="w-full min-h-[42px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                      />
                    </div>

                    <div>
                      <label htmlFor="adm-extra-note" className="block text-xs font-semibold text-[var(--md-sys-color-on-surface)] mb-1">
                        Bill Note (Optional)
                      </label>
                      <input
                        id="adm-extra-note"
                        name="extraChargesNote"
                        type="text"
                        value={extraChargesNote}
                        onChange={(e) => setExtraChargesNote(e.target.value)}
                        placeholder="e.g. Temple parking, waiting"
                        className="w-full min-h-[40px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs text-slate-900 dark:text-[#E3E3E3]"
                      />
                    </div>

                    <div className="pt-2.5 border-t border-[var(--md-sys-color-outline-variant)] space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#9AA0A6]">
                        Office Only (Not on Customer Bill)
                      </p>
                      <div>
                        <label htmlFor="adm-office-fuel" className="block text-xs font-semibold text-[var(--md-sys-color-on-surface)] mb-1">
                          Office Gave Driver for Fuel (₹)
                        </label>
                        <input
                          id="adm-office-fuel"
                          name="officeFuelAdvance"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          enterKeyHint="done"
                          placeholder="0"
                          value={officeFuelAdvance}
                          onChange={(e) => setOfficeFuelAdvance(cleanDigits(e.target.value))}
                          className="w-full min-h-[40px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6] mt-1">
                          Total cash with driver:{' '}
                          <strong className="font-mono text-[var(--md-sys-color-on-surface)]">
                            ₹{math.totalCashWithDriver.toLocaleString('en-IN')}
                          </strong>
                        </p>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface)] cursor-pointer">
                        <input
                          type="checkbox"
                          name="driverSettledOffline"
                          checked={driverSettledOffline}
                          onChange={(e) => setDriverSettledOffline(e.target.checked)}
                          className="w-4 h-4 rounded accent-emerald-700"
                        />
                        <span>Driver account settled</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </form>
      </div>
    </dialog>
  );
}
