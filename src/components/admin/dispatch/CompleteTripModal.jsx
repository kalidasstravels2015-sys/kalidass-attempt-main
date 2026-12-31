import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  CheckCircle2,
  Send,
  Copy,
  Check,
  ClipboardPaste,
  MessageCircle,
  Gauge,
  ChevronDown,
  Clock,
  FileText,
  Upload,
  Loader2,
  MapPin,
  AlertTriangle
} from 'lucide-react';
import { computeTripClosingMath } from './dispatchStore.js';
import {
  parseDriverClosingText,
  buildCustomerOdoCheckWA,
  buildCustomerFinalBillWA,
  formatShortDate
} from '../../../utils/adminBookingHelper.js';
import {
  parseFastagFile,
  parseFastagStatementText,
  formatIsoToShortDayMonth
} from '../../../utils/fastagStatementParser.js';

const DRIVER_REPLY_TEMPLATE = `Send Start & Close ODO photo + slips
St Km:
Cl Km:
St Time:
Cl Time:
Toll:
Permit:
Parking:`;

const INTERSTATE_ROUTE_RE =
  /\b(pondicherry|puducherry|pondy|auroville|karaikal|tirupati|tirumala|srikalahasti|kanipakam|nellore|chittoor|vijayawada|tada|sullurpeta|renigunta|andhra|bangalore|bengaluru|mysore|mysuru|coorg|madikeri|mangalore|udupi|chikmagalur|hoskote|attibele|karnataka|kerala|kochi|cochin|ernakulam|trivandrum|munnar|alleppey|thekkady|kumily|wayanad|thrissur|guruvayur|palakkad|sabarimala|pamba|nilakkal|hyderabad|telangana)\b/i;

function cleanDigits(raw, maxLen = 6) {
  return String(raw ?? '').replace(/[^\d]/g, '').slice(0, maxLen);
}

function formatNowIST() {
  try {
    const now = new Date();
    const d = now.toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short'
    });
    const t = now.toLocaleTimeString('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
    return `${d}, ${t}`;
  } catch (_) {
    return '';
  }
}

/**
 * Infers default Early Drop stop and Return Origin from a trip's route string.
 * Example: "Porur, Chennai → Madurai → Vellore → Porur, Chennai"
 *   -> dropStop: "Vellore", returnOrigin: "Porur, Chennai"
 */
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
  onSendOdoCheck,
  onSendFinalBill,
  onCopySuccess
}) {
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const dropOdoInputRef = useRef(null);
  const dropLocInputRef = useRef(null);

  const [pasteText, setPasteText] = useState('');
  const [pasteNotice, setPasteNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState(''); // 'odo' | 'bill' | 'fmt' | ''

  // FASTag PDF / Slip reader state
  const [fastagLoading, setFastagLoading] = useState(false);
  const [fastagSummary, setFastagSummary] = useState(null);
  const [fastagError, setFastagError] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Step 2: ODO & Timing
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

  // Step 2: Extras
  const [tollCharges, setTollCharges] = useState('');
  const [tollPlazaCount, setTollPlazaCount] = useState(0);
  const [permitCharges, setPermitCharges] = useState('');
  const [parkingCharges, setParkingCharges] = useState('');
  const [otherExtras, setOtherExtras] = useState('');

  // More options (collapsed by default)
  const [showMore, setShowMore] = useState(false);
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
      setPasteText('');
      setPasteNotice('');
      setCopiedKey('');
      setFastagLoading(false);
      setFastagSummary(null);
      setFastagError('');
      setDragActive(false);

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

      const defaultStart =
        trip.startDateTime ||
        [trip.pickupDate ? formatShortDate(trip.pickupDate) : '', trip.pickupTime || '']
          .filter(Boolean)
          .join(', ');
      const defaultClose =
        trip.closeDateTime ||
        [trip.returnDate ? formatShortDate(trip.returnDate) : '', trip.returnTime || '']
          .filter(Boolean)
          .join(', ');
      setStartDateTime(defaultStart);
      setCloseDateTime(defaultClose);
      setActualDays(String(trip.actualDays || trip.days || ''));
      setActualHrs(trip.actualHrs > 0 ? String(trip.actualHrs) : '');

      setTollCharges(m.tollCharges > 0 ? String(m.tollCharges) : '');
      setTollPlazaCount(Number(trip.tollPlazaCount) > 0 ? Number(trip.tollPlazaCount) : 0);
      setPermitCharges(m.permitCharges > 0 ? String(m.permitCharges) : '');
      setParkingCharges(m.parkingCharges > 0 ? String(m.parkingCharges) : '');
      setOtherExtras(m.otherExtras > 0 ? String(m.otherExtras) : '');

      setCustomerFuelAdvance(m.customerFuelAdvance > 0 ? String(m.customerFuelAdvance) : '');
      setOfficeFuelAdvance(m.officeFuelAdvance > 0 ? String(m.officeFuelAdvance) : '');
      setExtraChargesNote(trip.extraChargesNote || '');
      setPaymentCollector(trip.paymentCollector === 'Office' ? 'Office' : 'Driver');
      setDriverSettledOffline(Boolean(trip.driverSettledOffline || trip.commissionSettled));
      setShowMore(
        Boolean(
          m.customerFuelAdvance > 0 ||
            m.officeFuelAdvance > 0 ||
            trip.extraChargesNote ||
            trip.paymentCollector === 'Office'
        )
      );
    } else if (dlg.open) {
      dlg.close();
    }
  }, [trip]);

  if (!trip) return null;

  const isLocalPkg = Number(trip.includedHrs) > 0;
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
  const custFuelNum = Number(customerFuelAdvance) || 0;
  const officeFuelNum = Number(officeFuelAdvance) || 0;

  const math = computeTripClosingMath(trip, {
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

  const applyFastagResult = (res) => {
    if (!res?.ok || !(res.totalToll > 0)) return false;
    setTollCharges(String(res.totalToll));
    setTollPlazaCount(Number(res.plazaCount) || 0);
    if (!isLocalPkg && res.actualDays > 0) {
      setActualDays(String(res.actualDays));
    }
    if (!startDateTime.trim() && res.firstDateTime) {
      setStartDateTime(res.firstDateTime);
    }
    if (!closeDateTime.trim() && res.lastDateTime) {
      setCloseDateTime(res.lastDateTime);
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
        setFastagError(res?.error || 'Could not detect FASTag toll rows from this file.');
      }
    } catch (_) {
      setFastagError('Could not read file. Try another PDF/image or type Toll (₹) below.');
    } finally {
      setFastagLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const fetchGoogleReturnKm = async (fromPlace, toPlace) => {
    const cleanFrom = String(fromPlace || '').trim();
    const cleanTo = String(toPlace || '').trim();
    if (!cleanFrom || !cleanTo) {
      setReturnRouteNote('Enter both Drop City and Return Origin');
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
        setReturnRouteNote('Could not resolve route — enter return km manually');
      }
    } catch (_) {
      setReturnRouteNote('Network error — enter return km manually');
    } finally {
      setReturnRouteLoading(false);
    }
  };

  const handleToggleEarlyDrop = (checked) => {
    setEarlyDropEnabled(checked);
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

  const applyParsedDriverText = (raw) => {
    // Also detect raw copied FASTag PDF text pasted straight into the box
    if (/FASTag|at\s+Plaza\s+|Wallet\s*Summary|Trip\s*Count/i.test(raw)) {
      const ft = parseFastagStatementText(raw, {
        tripStartDate: trip.pickupDate || '',
        tripEndDate: trip.returnDate || ''
      });
      if (applyFastagResult(ft)) {
        setPasteNotice(
          `FASTag parsed: ₹${ft.totalToll.toLocaleString('en-IN')}${ft.plazaCount ? ` (${ft.plazaCount} Plazas)` : ''}${ft.actualDays ? ` · ${ft.actualDays}d` : ''}`
        );
        return;
      }
    }

    const parsed = parseDriverClosingText(raw);
    const hits = [];
    if (parsed.startKm) {
      setStartKm(String(parsed.startKm));
      hits.push('Start Km');
    }
    if (parsed.closeKm) {
      if (earlyDropEnabled) {
        setDropOdoKm(String(parsed.closeKm));
      } else {
        setCloseKm(String(parsed.closeKm));
      }
      hits.push(earlyDropEnabled ? 'Drop Km' : 'Close Km');
    }
    if (parsed.startDateTime) {
      setStartDateTime(parsed.startDateTime);
      hits.push('Start Time');
    }
    if (parsed.closeDateTime) {
      setCloseDateTime(parsed.closeDateTime);
      hits.push('Close Time');
    }
    if (parsed.actualDays) {
      setActualDays(String(parsed.actualDays));
      hits.push(`${parsed.actualDays}d`);
    }
    if (parsed.actualHrs) {
      setActualHrs(String(parsed.actualHrs));
      hits.push(`${parsed.actualHrs}h`);
    }
    if (parsed.tollCharges) {
      setTollCharges(String(parsed.tollCharges));
      setTollPlazaCount(0);
      hits.push('Toll');
    }
    if (parsed.permitCharges) {
      setPermitCharges(String(parsed.permitCharges));
      hits.push('Permit');
    }
    if (parsed.parkingCharges) {
      setParkingCharges(String(parsed.parkingCharges));
      hits.push('Parking');
    }
    if (parsed.customerFuelAdvance) {
      setCustomerFuelAdvance(String(parsed.customerFuelAdvance));
      setShowMore(true);
      hits.push('Fuel Adv');
    }
    setPasteNotice(hits.length > 0 ? `Filled: ${hits.join(', ')}` : 'No reading fields found — type Start & Close Km below');
  };

  const handleOneClickPaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setPasteText(clip);
        applyParsedDriverText(clip);
      } else {
        setPasteNotice('Clipboard is empty — copy driver WhatsApp message first');
      }
    } catch (_) {
      setPasteNotice('Press Ctrl+V inside the box to paste');
    }
  };

  const buildClosingPayload = () => ({
    startKm: startKmNum,
    closeKm: math.closeKm,
    dropOdoKm: earlyDropEnabled ? dropOdoKmNum : 0,
    emptyReturnKm: earlyDropEnabled ? emptyReturnKmNum : 0,
    earlyDropLocation: earlyDropEnabled ? earlyDropLocation.trim() : '',
    emptyReturnDest: earlyDropEnabled ? emptyReturnDest.trim() : '',
    totalKm: math.actualKm,
    startDateTime: startDateTime.trim(),
    closeDateTime: closeDateTime.trim(),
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

  const copyText = async (key, text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onCopySuccess?.(`${label} copied — Ctrl+V in WhatsApp!`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch (_) {
      setPasteNotice(`Could not access clipboard for ${label}`);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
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
      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] pb-2.5">
          <div className="min-w-0">
            <h1 id="close-trip-dialog-title" className="font-semibold text-base text-[var(--md-sys-color-on-surface)]">
              Close Customer Trip
            </h1>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
              #{trip.id} · {trip.customerName} · {trip.driverName || 'Driver'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: Paste Driver Reply OR Drop FASTag PDF / Slip */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragActive) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const f = e.dataTransfer?.files?.[0];
            if (f) handleFastagFileSelect(f);
          }}
          className={`bg-[var(--md-sys-color-surface-container)] border rounded-2xl p-3 space-y-2 transition-colors ${
            dragActive
              ? 'border-blue-600 ring-2 ring-blue-500/30'
              : 'border-[var(--md-sys-color-outline-variant)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              1. Driver Reply &amp; FASTag PDF
            </span>
            <button
              type="button"
              onClick={() => copyText('fmt', DRIVER_REPLY_TEMPLATE, 'Driver reply format')}
              className="text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline inline-flex items-center gap-1"
              title="Copy 7-line format to send driver"
            >
              {copiedKey === 'fmt' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'fmt' ? 'Format copied' : 'Copy driver format'}</span>
            </button>
          </div>

          {/* FASTag PDF / Slip Drop & Upload Row */}
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              id="adm-fastag-pdf-upload"
              name="fastagFile"
              type="file"
              accept=".pdf,application/pdf,image/*"
              onChange={(e) => handleFastagFileSelect(e.target.files?.[0])}
              className="sr-only"
            />
            <label
              htmlFor="adm-fastag-pdf-upload"
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 border border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer select-none"
            >
              {fastagLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Reading FASTag statement...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Drop or Upload FASTag PDF / Slip</span>
                </>
              )}
            </label>
          </div>

          <div role="status" aria-live="polite" className="empty:hidden space-y-1">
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
                    {fastagSummary.plazaCount > 0 ? ` (${fastagSummary.plazaCount} Plazas)` : ''}
                  </span>
                </div>
                {(fastagSummary.fromDate || fastagSummary.actualDays > 0) && (
                  <p className="text-[10px] text-emerald-800 dark:text-emerald-300">
                    {formatIsoToShortDayMonth(fastagSummary.fromDate)}
                    {fastagSummary.toDate && fastagSummary.toDate !== fastagSummary.fromDate
                      ? ` – ${formatIsoToShortDayMonth(fastagSummary.toDate)}`
                      : ''}
                    {fastagSummary.actualDays > 0 ? ` · ${fastagSummary.actualDays} Calendar Days auto-filled` : ''}
                    {fastagSummary.filteredToTripWindow ? ' (filtered to trip dates)' : ''}
                  </p>
                )}
                {hasPlateDiff && (
                  <p className="text-[10px] font-medium text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>
                      FASTag plate ({slipPlateClean}) differs from assigned cab ({tripPlateClean})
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

          <div className="flex items-stretch gap-2">
            <label htmlFor="adm-paste-driver-close" className="sr-only">
              Paste driver closing WhatsApp message
            </label>
            <textarea
              id="adm-paste-driver-close"
              name="driverClosingPaste"
              rows={2}
              value={pasteText}
              onChange={(e) => {
                const v = e.target.value;
                setPasteText(v);
                if (v.trim().length >= 8) applyParsedDriverText(v);
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData('text') || '';
                if (pasted) {
                  e.preventDefault();
                  setPasteText(pasted);
                  applyParsedDriverText(pasted);
                }
              }}
              placeholder="Or paste driver WhatsApp reply (St Km / Cl Km / Toll / Parking)..."
              className="flex-1 px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs text-slate-900 dark:text-[#E3E3E3] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            <button
              type="button"
              onClick={handleOneClickPaste}
              className="min-w-[74px] px-3 rounded-xl bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] text-xs font-bold flex flex-col items-center justify-center gap-1 shrink-0"
            >
              <ClipboardPaste className="w-4 h-4" />
              <span>Paste</span>
            </button>
          </div>

          {pasteNotice && (
            <p role="status" aria-live="polite" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {pasteNotice}
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* STEP 2: Odometer, Time & Extras */}
          <div className="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)] inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5" />
                <span>2. Reading &amp; Extras</span>
              </span>

              <div className="flex items-center gap-2">
                {!isLocalPkg && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-full cursor-pointer select-none">
                    <input
                      type="checkbox"
                      name="earlyDropEnabled"
                      checked={earlyDropEnabled}
                      onChange={(e) => handleToggleEarlyDrop(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-blue-700"
                    />
                    <span>Early Drop + Return Km</span>
                  </label>
                )}
                {math.actualKm > 0 && (
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                    {math.actualKm.toLocaleString('en-IN')} km
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="adm-start-km" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                  Start Km
                </label>
                <input
                  id="adm-start-km"
                  name="startKm"
                  type="text"
                  inputMode="numeric"
                  enterKeyHint="next"
                  placeholder="41122"
                  value={startKm}
                  onChange={(e) => setStartKm(cleanDigits(e.target.value, 7))}
                  className="w-full min-h-[44px] px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>

              {earlyDropEnabled ? (
                <div>
                  <label htmlFor="adm-drop-odo-km" className="block text-[11px] font-bold text-blue-800 dark:text-blue-300 mb-1">
                    Customer Drop ODO Km
                  </label>
                  <input
                    ref={dropOdoInputRef}
                    id="adm-drop-odo-km"
                    name="dropOdoKm"
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="next"
                    placeholder="42151"
                    value={dropOdoKm}
                    onChange={(e) => setDropOdoKm(cleanDigits(e.target.value, 7))}
                    className="w-full min-h-[44px] px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-blue-400 dark:border-blue-700 rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="adm-close-km" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                    Close Km
                  </label>
                  <input
                    id="adm-close-km"
                    name="closeKm"
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="next"
                    placeholder="42275"
                    value={closeKm}
                    onChange={(e) => setCloseKm(cleanDigits(e.target.value, 7))}
                    className="w-full min-h-[44px] px-2.5 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                  />
                </div>
              )}
            </div>

            {/* Early Drop + Google Routes Empty Return Km Box */}
            {earlyDropEnabled && (
              <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="adm-early-drop-loc" className="block text-[10px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-0.5">
                      Dropped Customer At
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
                      Empty Return To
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
                      Empty Return Km (+Km)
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
                      Drop run {math.dropRunKm.toLocaleString('en-IN')} km + Return {emptyReturnKmNum.toLocaleString('en-IN')} km ={' '}
                      {math.actualKm.toLocaleString('en-IN')} km
                    </p>
                  )}
                </div>
              </div>
            )}

            {math.actualKm > 0 && math.includedKm > 0 && (
              <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                {math.extraKm > 0
                  ? `Min/Quoted ${math.includedKm.toLocaleString('en-IN')} km · Total ${math.actualKm.toLocaleString('en-IN')} km (+${math.extraKm.toLocaleString('en-IN')} extra km @ ₹${math.extraKmRate}/km)`
                  : `Within ${math.includedKm.toLocaleString('en-IN')} km package minimum`}
              </p>
            )}

            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-2">
                <label htmlFor="adm-start-dt" className="block text-[11px] font-medium text-slate-500 dark:text-[#9AA0A6] mb-1">
                  Start Time
                </label>
                <input
                  id="adm-start-dt"
                  name="startDateTime"
                  type="text"
                  placeholder="26 Dec, 06:00 AM"
                  value={startDateTime}
                  onChange={(e) => setStartDateTime(e.target.value)}
                  className="w-full min-h-[40px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
              <div className="col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="adm-close-dt" className="text-[11px] font-medium text-slate-500 dark:text-[#9AA0A6]">
                    Close Time
                  </label>
                  <button
                    type="button"
                    onClick={() => setCloseDateTime(formatNowIST())}
                    className="text-[10px] font-bold text-[var(--md-sys-color-primary)] hover:underline inline-flex items-center gap-0.5"
                  >
                    <Clock className="w-2.5 h-2.5" />
                    <span>Now</span>
                  </button>
                </div>
                <input
                  id="adm-close-dt"
                  name="closeDateTime"
                  type="text"
                  placeholder="29 Dec, 06:30 PM"
                  value={closeDateTime}
                  onChange={(e) => setCloseDateTime(e.target.value)}
                  className="w-full min-h-[40px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
              <div className="col-span-1">
                <label htmlFor="adm-duration" className="block text-[11px] font-medium text-slate-500 dark:text-[#9AA0A6] mb-1">
                  {isLocalPkg ? 'Hrs' : 'Days'}
                </label>
                <input
                  id="adm-duration"
                  name={isLocalPkg ? 'actualHrs' : 'actualDays'}
                  type="text"
                  inputMode="numeric"
                  placeholder={isLocalPkg ? String(trip.includedHrs || 8) : String(trip.days || 1)}
                  value={isLocalPkg ? actualHrs : actualDays}
                  onChange={(e) =>
                    isLocalPkg
                      ? setActualHrs(cleanDigits(e.target.value, 2))
                      : setActualDays(cleanDigits(e.target.value, 2))
                  }
                  className="w-full min-h-[40px] px-2 py-1.5 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs font-mono font-bold text-center text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1">
              <div>
                <label htmlFor="adm-toll" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1 truncate">
                  {tollPlazaCount > 0 ? `Toll (${tollPlazaCount}P)` : 'Toll (₹)'}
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
                  className="w-full min-h-[44px] px-2 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
              <div>
                <label htmlFor="adm-permit" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                  Permit (₹)
                </label>
                <input
                  id="adm-permit"
                  name="permitCharges"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="next"
                  placeholder="0"
                  value={permitCharges}
                  onChange={(e) => setPermitCharges(cleanDigits(e.target.value))}
                  className={`w-full min-h-[44px] px-2 py-2 bg-white dark:bg-[#1E1F20] border rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3] ${
                    showTnPermitWarning
                      ? 'border-amber-500 ring-1 ring-amber-500/40'
                      : 'border-slate-300 dark:border-[#4A4E52]'
                  }`}
                />
              </div>
              <div>
                <label htmlFor="adm-parking" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                  Parking (₹)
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
                  className="w-full min-h-[44px] px-2 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
              <div>
                <label htmlFor="adm-other" className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                  Other (₹)
                </label>
                <input
                  id="adm-other"
                  name="otherExtras"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="done"
                  placeholder="0"
                  value={otherExtras}
                  onChange={(e) => setOtherExtras(cleanDigits(e.target.value))}
                  className="w-full min-h-[44px] px-2 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
            </div>

            {showTnPermitWarning && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Route appears 100% inside Tamil Nadu — check if Permit applies.</span>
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

          {/* STEP 3: Live Customer Bill + 1-Click Copy / WhatsApp */}
          <div className="bg-slate-900 text-white rounded-2xl p-3.5 text-xs space-y-1">
            {math.earlyDropActive && (
              <div className="flex justify-between text-blue-300 pb-1 mb-1 border-b border-slate-800 text-[11px]">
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
                  <span>Base ({math.billableKm.toLocaleString('en-IN')} km × ₹{math.extraKmRate}):</span>
                  <span className="font-mono">₹{math.kmBaseAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>
                    {math.effectiveDays > 1 && math.perDayBata > 0
                      ? `Driver Bata (${math.effectiveDays} × ₹${math.perDayBata.toLocaleString('en-IN')}):`
                      : 'Driver Bata:'}
                  </span>
                  <span className="font-mono">₹{math.driverBata.toLocaleString('en-IN')}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-slate-300">
                <span>Base Fare{math.includedKm > 0 ? ` (${math.includedKm} km)` : ''}:</span>
                <span className="font-mono">₹{math.baseFare.toLocaleString('en-IN')}</span>
              </div>
            )}
            {!math.isItemizedOutstation && math.extraKmCharge > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Extra ({math.extraKm} km × ₹{math.extraKmRate}):</span>
                <span className="font-mono">+₹{math.extraKmCharge.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.extraHrCharge > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Extra ({math.extraHrs} hr × ₹{math.extraHrRate}):</span>
                <span className="font-mono">+₹{math.extraHrCharge.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.tollCharges > 0 && (
              <div className="flex justify-between text-slate-300">
                <span>
                  {tollPlazaCount > 0
                    ? `Tolls (${tollPlazaCount} ${tollPlazaCount === 1 ? 'Plaza' : 'Plazas'}, FASTag):`
                    : 'Tolls:'}
                </span>
                <span className="font-mono">₹{math.tollCharges.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.permitCharges > 0 && (
              <div className="flex justify-between text-slate-300">
                <span>Permit:</span>
                <span className="font-mono">₹{math.permitCharges.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.parkingCharges > 0 && (
              <div className="flex justify-between text-slate-300">
                <span>Parking:</span>
                <span className="font-mono">₹{math.parkingCharges.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.otherExtras > 0 && (
              <div className="flex justify-between text-slate-300">
                <span>Other:</span>
                <span className="font-mono">₹{math.otherExtras.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-200 font-semibold pt-1 border-t border-slate-800">
              <span>Total Fare:</span>
              <span className="font-mono">₹{math.grossCustomerBill.toLocaleString('en-IN')}</span>
            </div>
            {math.bookingAdvance > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Advance Paid:</span>
                <span className="font-mono">-₹{math.bookingAdvance.toLocaleString('en-IN')}</span>
              </div>
            )}
            {math.customerFuelAdvance > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Fuel/Cash Paid:</span>
                <span className="font-mono">-₹{math.customerFuelAdvance.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between items-center border-t border-slate-700 pt-2 mt-1">
              <span className="font-bold text-slate-200">Balance:</span>
              <strong className="font-mono text-base text-white">
                ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
              </strong>
            </div>
          </div>

          {/* 1-Click Copy (for WhatsApp Web) + Optional WA Direct Open */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-stretch gap-1">
              <button
                type="button"
                disabled={!canSendOdoCheck}
                onClick={() =>
                  copyText('odo', buildCustomerOdoCheckWA(trip, buildClosingPayload()), 'ODO Check')
                }
                className="flex-1 min-h-[44px] px-2.5 py-2 rounded-xl bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {copiedKey === 'odo' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'odo' ? 'Copied!' : 'Copy ODO'}</span>
              </button>
              {onSendOdoCheck && (
                <button
                  type="button"
                  disabled={!canSendOdoCheck}
                  onClick={() => onSendOdoCheck(trip, buildClosingPayload())}
                  title="Open ODO Check in WhatsApp"
                  aria-label="Open ODO Check in WhatsApp"
                  className="min-h-[44px] min-w-[40px] rounded-xl bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] flex items-center justify-center shrink-0"
                >
                  <MessageCircle className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-stretch gap-1">
              <button
                type="button"
                onClick={() =>
                  copyText('bill', buildCustomerFinalBillWA(trip, math, buildClosingPayload()), 'Final Bill')
                }
                className="flex-1 min-h-[44px] px-2.5 py-2 rounded-xl bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {copiedKey === 'bill' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'bill' ? 'Copied!' : 'Copy Bill'}</span>
              </button>
              {onSendFinalBill && (
                <button
                  type="button"
                  onClick={() => onSendFinalBill(trip, math, buildClosingPayload())}
                  title="Open Final Bill in WhatsApp"
                  aria-label="Open Final Bill in WhatsApp"
                  className="min-h-[44px] min-w-[40px] rounded-xl bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Collapsible More Options (Fuel Advance, Collector, Note, Settlement) */}
          <div className="border border-[var(--md-sys-color-outline-variant)] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              aria-expanded={showMore}
              className="w-full min-h-[42px] px-3.5 py-2 bg-[var(--md-sys-color-surface-container)] flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]"
            >
              <span>More (Fuel advance, Collector, Settlement)</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showMore ? 'rotate-180' : ''}`}
              />
            </button>

            {showMore && (
              <div className="p-3 space-y-3 bg-[var(--md-sys-color-surface-container-low)] border-t border-[var(--md-sys-color-outline-variant)]">
                <div>
                  <label htmlFor="adm-cust-fuel" className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                    Customer Paid Driver (Fuel / Cash on Trip ₹)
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
                  <label htmlFor="adm-extra-note" className="sr-only">
                    Optional note
                  </label>
                  <input
                    id="adm-extra-note"
                    name="extraChargesNote"
                    type="text"
                    value={extraChargesNote}
                    onChange={(e) => setExtraChargesNote(e.target.value)}
                    placeholder="Note (optional, e.g. temple parking, waiting)"
                    className="w-full min-h-[40px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs text-slate-900 dark:text-[#E3E3E3]"
                  />
                </div>

                <fieldset className="space-y-1.5">
                  <legend className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">
                    Who Collected Customer Balance?
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: 'Driver', label: 'Driver (Cash / UPI)' },
                      { value: 'Office', label: 'Office QR / UPI' }
                    ].map((opt) => (
                      <label
                        key={opt.value}
                        className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer text-center ${
                          paymentCollector === opt.value
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 dark:bg-[#242628] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="adminPaymentCollector"
                          value={opt.value}
                          checked={paymentCollector === opt.value}
                          onChange={() => setPaymentCollector(opt.value)}
                          className="sr-only"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl p-3 space-y-2">
                  <div>
                    <label htmlFor="adm-office-fuel" className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                      Office Fuel Advance to Driver (₹) — Internal Only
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
                    <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6] mt-0.5">
                      Driver total cash: ₹{math.totalCashWithDriver.toLocaleString('en-IN')}.
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-[#C4C7C5] cursor-pointer">
                    <input
                      type="checkbox"
                      name="driverSettledOffline"
                      checked={driverSettledOffline}
                      onChange={(e) => setDriverSettledOffline(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-700"
                    />
                    <span>Driver already settled offline</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#C4C7C5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 sm:flex-none px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Close Customer Trip</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
