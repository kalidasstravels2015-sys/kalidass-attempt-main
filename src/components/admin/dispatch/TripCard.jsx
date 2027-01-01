import React, { useId, useRef, useEffect } from 'react';
import {
  Phone,
  MessageCircle,
  Edit3,
  ArrowLeftRight,
  ArrowUpRight,
  Send,
  Users,
  IndianRupee,
  CheckCircle2,
  Link2,
  MoreVertical,
  MapPin,
  X
} from 'lucide-react';
import {
  formatShortDate,
  formatPhoneForDisplay,
  normalizeManifestStatus,
  isOverdueWithoutDriver,
  getCleanNotes,
  formatTripRouteDisplay,
  toIsoDate,
  normalizeUnifiedTripId,
  computeTripDays,
  isLocalPackageTrip,
  formatLocalPackageLabel
} from '../../../utils/adminBookingHelper.js';
import { computeTripClosingMath } from './dispatchStore.js';

/**
 * Converts verbose vehicle names into compact, zero-truncation labels.
 */
export function formatCompactVehicleChip(rawVehicle = '', paxCount = '') {
  const s = String(rawVehicle || '').trim();
  const low = s.toLowerCase();
  if (!s) return 'Cab';

  if (/\bacting\s*driver\b/.test(low)) return 'Acting Driver';
  if (/\bbada\s*dost|mini\s*truck|cargo\b/.test(low)) return 'Bada Dost';
  if (/\bvintage\b/.test(low)) return 'Vintage';
  if (/\burbania\b/.test(low)) {
    const sm = low.match(/\b(\d{1,2})\s*(?:-?\s*seater|s\b|\+1)/);
    return sm ? `${sm[1]}S Urbania` : '16S Urbania';
  }
  if (/\bmini\s*bus|minibus|coach\b/.test(low)) {
    const sm = low.match(/\b(\d{1,2})\s*(?:-?\s*seater|s\b|\+1)/);
    return sm ? `${sm[1]}S Mini Bus` : '26S Mini Bus';
  }
  const seatMatch = low.match(/\b(\d{1,2})\s*(?:-?\s*seater|s\b|\+1)/);
  if (/\btempo|traveller|traveler\b/.test(low) || (seatMatch && Number(seatMatch[1]) >= 9)) {
    const seats = seatMatch ? Number(seatMatch[1]) : (Number(String(paxCount || '').replace(/\D/g, '')) >= 13 ? 17 : 12);
    if (seats >= 24) return `${seats}S Coach`;
    return `${seats}S Tempo`;
  }
  if (low.includes('hycross')) return 'Hycross';
  if (low.includes('crysta')) return 'Crysta';
  if (low.includes('innova')) return 'Innova';
  if (low.includes('carens')) return 'Carens';
  if (low.includes('ertiga') || low.includes('xl6')) return 'Ertiga';
  if (low.includes('etios')) return 'Etios';
  if (low.includes('dzire') || low.includes('sedan')) return 'Dzire';
  if (low.includes('suv')) return 'SUV';

  return s.replace(/\s+AC\b/i, '').replace(/\s*\([^)]*\)\s*/g, '').slice(0, 16).trim() || 'Cab';
}

export function formatNormalizedTime(rawTime = '') {
  const s = String(rawTime || '').trim();
  if (!s) return 'ASAP';
  const m = s.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/);
  if (m) {
    return `${m[1].padStart(2, '0')}:${m[2]} ${m[3].toUpperCase()}`;
  }
  return s;
}

export function formatCompactScheduleSpan(trip) {
  const startIso = toIsoDate(trip.pickupDate);
  const endIso = toIsoDate(trip.returnDate);
  const startShort = formatShortDate(trip.pickupDate);
  const endShort = trip.returnDate ? formatShortDate(trip.returnDate) : '';

  let datePart = startShort || 'Date TBD';
  if (startShort && endShort && endShort !== startShort) {
    const sm = startShort.match(/^(\d{1,2})\s+([A-Za-z]{3})$/);
    const em = endShort.match(/^(\d{1,2})\s+([A-Za-z]{3})$/);
    if (sm && em && sm[2].toLowerCase() === em[2].toLowerCase()) {
      datePart = `${Number(sm[1])}–${Number(em[1])} ${em[2]}`;
    } else {
      datePart = `${startShort}–${endShort}`;
    }
  } else if (startShort) {
    const sm = startShort.match(/^(\d{1,2})\s+([A-Za-z]{3})$/);
    if (sm) datePart = `${Number(sm[1])} ${sm[2]}`;
  }

  if (isLocalPackageTrip(trip)) {
    const pkg = formatLocalPackageLabel(trip)
      .replace(/\s*Hrs?\s*\/\s*/i, 'h/')
      .replace(/\s*Km\b/i, 'km')
      .replace(/\s+/g, '');
    return { datePart, durationTag: pkg || 'Local' };
  }

  const days =
    Number(trip.days) > 0
      ? Number(trip.days)
      : startIso && endIso
        ? computeTripDays(startIso, endIso)
        : 1;
  return { datePart, durationTag: `${Math.max(1, days)}D` };
}

function shortenEndpointForCard(segment = '') {
  let s = String(segment || '').trim();
  if (!s) return '';

  if (/\b(chennai\s+international\s+airport|meenambakkam\s+airport|maa\s+airport|chennai\s+airport)\b/i.test(s)) {
    return 'Airport (MAA)';
  }
  if (/\b(kempegowda\s+international\s+airport|bengaluru\s+airport|bangalore\s+airport)\b/i.test(s)) {
    return 'BLR Airport';
  }
  if (/\b(puratchi\s+thalaivar.*central|mgr\s+central|chennai\s+central)\b/i.test(s)) {
    return 'Chennai Central';
  }
  if (/\b(egmore\s+railway|chennai\s+egmore)\b/i.test(s)) {
    return 'Egmore';
  }
  if (/\b(indian\s+institute\s+of\s+technology|iit\s*[-–]?\s*madras)\b/i.test(s) || /^madras\s*\(iit\b/i.test(s)) {
    return 'IIT Madras';
  }

  s = s.replace(/\s*\((?:chennai|tamil\s*nadu|india)\)\s*$/i, '').trim();
  s = s
    .replace(/,\s*(?:Tamil\s*Nadu|Andhra\s*Pradesh|Karnataka|Kerala|Puducherry|Telangana|India)(?:\s*\d{6})?\b/gi, '')
    .replace(/\s+\d{6}\b/g, '')
    .trim();

  const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return parts[0];
  }
  return s;
}

export function formatScannableRouteHeadline(rawHeadline = '', trip = {}) {
  if (isLocalPackageTrip(trip)) {
    const pickup = shortenEndpointForCard(trip.pickupLocation || 'Chennai');
    const pkg = formatLocalPackageLabel(trip) || 'Local Package';
    return pickup && !/^chennai$/i.test(pickup) ? `${pickup} · ${pkg}` : `Chennai · ${pkg}`;
  }

  const raw = String(rawHeadline || '')
    .trim()
    .replace(/\(([^()]*?)\s*(?:→|➔|->|>)\s*([^()]*?)\)/g, '($1 - $2)');
  if (!raw) return 'Trip Route';

  const stops = raw
    .split(/\s*(?:→|➔|->|>)\s*/)
    .map(shortenEndpointForCard)
    .filter(Boolean);

  if (stops.length <= 1) return stops[0] || raw;

  if (
    stops.length >= 3 &&
    stops[0].toLowerCase() === stops[stops.length - 1].toLowerCase()
  ) {
    return `${stops.slice(0, -1).join(' → ')} ↺`;
  }

  return stops.join(' → ');
}

export function formatScannableCustomerName(rawName = '', routeText = '') {
  let s = String(rawName || '')
    .replace(/_/g, ' ')
    .replace(/\s+(?:cus|cust|customer|client|lead|guest)\b\.?$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return 'Customer';

  const words = s.split(' ');
  if (words.length >= 3 && routeText) {
    const lastWord = words[words.length - 1];
    if (lastWord.length >= 4 && routeText.toLowerCase().includes(lastWord.toLowerCase())) {
      words.pop();
      s = words.join(' ');
    }
  }

  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function TripCard({
  trip,
  fallbackDriverPhone = '',
  onConfirmAdvance,
  onAssignDriver,
  onStartTrip,
  onCompleteTrip,
  onSendCloseLink,
  onEditTrip,
  onSendDutySlip,
  onSendGuestInfo,
  onSendQuoteReminder,
  onSendAdvanceRequest,
  onTogglePaid,
  onSendReview,
  onAttachMapPin,
  onRequestBrokerCar
}) {
  const reactId = useId();
  const safeId = reactId.replace(/:/g, '');
  const dialogId = `m3-trip-actions-${safeId}`;
  const dialogTitleId = `m3-trip-actions-title-${safeId}`;
  const callDialogId = `m3-trip-call-${safeId}`;
  const callDialogTitleId = `m3-trip-call-title-${safeId}`;
  const dialogRef = useRef(null);
  const callDialogRef = useRef(null);

  const stage = normalizeManifestStatus(trip.manifestStatus);
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  const overdue = isOverdueWithoutDriver(trip);
  const math = computeTripClosingMath(trip);
  const cleanNote = getCleanNotes(trip.notes);
  const driverSettled = Boolean(trip.driverSettledOffline || trip.commissionSettled);
  const rawRouteHeadline = formatTripRouteDisplay(trip) || trip.route || trip.tripCategory || 'Trip';
  const scannableRoute = formatScannableRouteHeadline(rawRouteHeadline, trip);
  const cleanCustomer = formatScannableCustomerName(trip.customerName, scannableRoute);
  const displayRef = normalizeUnifiedTripId(trip.id || trip.quoteRef) || trip.id;
  const vehicleChip = formatCompactVehicleChip(trip.vehicle, trip.paxCount);
  const { datePart, durationTag } = formatCompactScheduleSpan(trip);
  const displayTime = formatNormalizedTime(trip.pickupTime);
  const compactPlate = String(trip.vehicleNumber || '').replace(/\s+/g, '');

  useEffect(() => {
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;

    const attachLightDismiss = (dlg) => {
      if (!dlg) return () => {};
      const isOutside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const handlePointerDown = (e) => {
        pressedOutside = isOutside(e);
      };
      const handlePointerUp = (e) => {
        if (pressedOutside && isOutside(e) && dlg.open) {
          dlg.close();
        }
        pressedOutside = false;
      };
      dlg.addEventListener('pointerdown', handlePointerDown);
      dlg.addEventListener('pointerup', handlePointerUp);
      return () => {
        dlg.removeEventListener('pointerdown', handlePointerDown);
        dlg.removeEventListener('pointerup', handlePointerUp);
      };
    };

    const cleanup1 = attachLightDismiss(dialogRef.current);
    const cleanup2 = attachLightDismiss(callDialogRef.current);
    return () => {
      cleanup1();
      cleanup2();
    };
  }, []);

  const openMenu = () => {
    const dlg = dialogRef.current;
    if (!dlg || dlg.open) return;
    try {
      dlg.showModal();
    } catch (_) {}
  };

  const closeMenu = () => {
    const dlg = dialogRef.current;
    if (!dlg || !dlg.open) return;
    try {
      dlg.close();
    } catch (_) {}
  };

  const openCallPicker = () => {
    const dlg = callDialogRef.current;
    if (!dlg || dlg.open) return;
    try {
      dlg.showModal();
    } catch (_) {}
  };

  const closeCallPicker = () => {
    const dlg = callDialogRef.current;
    if (!dlg || !dlg.open) return;
    try {
      dlg.close();
    } catch (_) {}
  };

  const primaryAction = (() => {
    if (stage === 'Quotation') {
      return {
        label: 'Confirm & advance',
        icon: CheckCircle2,
        cls: 'bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)]',
        onClick: () => onConfirmAdvance(trip)
      };
    }
    if (stage === 'Confirmed' && !hasDriver) {
      return {
        label: 'Assign car & driver',
        icon: Users,
        cls: overdue
          ? 'bg-[var(--md-sys-color-error-container)] hover:brightness-105 text-[var(--md-sys-color-on-error-container)]'
          : 'bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)]',
        onClick: () => onAssignDriver(trip)
      };
    }
    if (stage === 'Confirmed' && hasDriver) {
      if (!trip.dutySlipSentAt) {
        return {
          label: 'Send duty slip (Driver)',
          icon: Send,
          cls: 'bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)]',
          onClick: () => onSendDutySlip(trip)
        };
      }
      if (!trip.guestInfoSentAt) {
        return {
          label: 'Send cab details (Guest)',
          icon: MessageCircle,
          cls: 'bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)]',
          onClick: () => onSendGuestInfo(trip)
        };
      }
      return {
        label: 'Start trip',
        icon: ArrowUpRight,
        cls: 'bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]',
        onClick: () => onStartTrip(trip)
      };
    }
    if (stage === 'On Trip') {
      return {
        label: 'Close trip',
        icon: IndianRupee,
        cls: 'bg-[var(--md-sys-color-primary-container)] hover:brightness-105 text-[var(--md-sys-color-on-primary-container)]',
        onClick: () => onCompleteTrip(trip)
      };
    }
    if (!driverSettled) {
      return {
        label: 'Mark driver settled',
        icon: CheckCircle2,
        cls: 'bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]',
        onClick: () => onTogglePaid(trip)
      };
    }
    return {
      label: trip.reviewSent ? 'Bill & review sent' : 'Send bill & review',
      icon: MessageCircle,
      cls: trip.reviewSent
        ? 'bg-transparent border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
        : 'bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]',
      onClick: () => onSendReview(trip)
    };
  })();

  const PrimaryIcon = primaryAction.icon;
  const formattedPhone = trip.phone ? formatPhoneForDisplay(trip.phone) : '';
  const cleanTel = formattedPhone
    ? formattedPhone.replace(/[^\d+]/g, '') || trip.phone
    : '';

  const rawDriverPhone = trip.driverPhone || fallbackDriverPhone || '';
  const formattedDriverPhone = rawDriverPhone ? formatPhoneForDisplay(rawDriverPhone) : '';
  const cleanDriverTel = formattedDriverPhone
    ? formattedDriverPhone.replace(/[^\d+]/g, '') || rawDriverPhone
    : '';

  const formattedGuestPhone =
    trip.guestPhone && trip.guestPhone !== trip.phone
      ? formatPhoneForDisplay(trip.guestPhone)
      : '';
  const cleanGuestTel =
    formattedGuestPhone && formattedGuestPhone.replace(/[^\d+]/g, '') !== cleanTel
      ? formattedGuestPhone.replace(/[^\d+]/g, '')
      : '';

  const callTargets = [
    ...(cleanDriverTel
      ? [
          {
            role: 'Driver',
            name: trip.driverName || 'Driver',
            tel: cleanDriverTel,
            displayPhone: formattedDriverPhone || cleanDriverTel
          }
        ]
      : []),
    ...(cleanTel
      ? [
          {
            role: 'Customer',
            name: cleanCustomer,
            tel: cleanTel,
            displayPhone: formattedPhone || cleanTel
          }
        ]
      : []),
    ...(cleanGuestTel
      ? [
          {
            role: 'Passenger',
            name: trip.guestName ? formatScannableCustomerName(trip.guestName) : 'Passenger',
            tel: cleanGuestTel,
            displayPhone: formattedGuestPhone || cleanGuestTel
          }
        ]
      : [])
  ];

  const flightTag = [trip.terminal, trip.flightNumber].filter(Boolean).join(' ');
  const isUnpaidConfirmed = stage !== 'Quotation' && stage !== 'Completed' && math.bookingAdvance <= 0 && !trip.isServiceBlock;

  const menuItemClass =
    'w-full min-h-[50px] px-3.5 rounded-2xl text-left text-sm font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] active:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-3.5 transition-colors';

  return (
    <article
      className={`bg-[var(--md-sys-color-surface-container-low)] rounded-2xl p-4 border space-y-2.5 transition-colors ${
        overdue
          ? 'border-[var(--md-sys-color-error)]/70'
          : 'border-[var(--md-sys-color-outline-variant)]'
      }`}
    >
      {/* Row 1: Single-Line Date + Duration + Time (Left) | Vehicle Chip (Right) */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <span className="font-bold text-[12.5px] text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
            {datePart} ({durationTag})
          </span>
          <span aria-hidden="true" className="text-[var(--md-sys-color-on-surface-variant)]">·</span>
          <span className="font-mono font-medium text-[12px] text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
            {displayTime}
          </span>
        </div>

        <span
          title={trip.vehicle || vehicleChip}
          className="text-[11.5px] font-semibold px-2.5 py-0.5 rounded-lg bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]/70 whitespace-nowrap shrink-0"
        >
          {vehicleChip}
          {compactPlate ? (
            <span className="font-mono font-normal text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {' · '}
              {compactPlate}
            </span>
          ) : null}
        </span>
      </div>

      {/* Row 2: Route -> Customer -> Driver/Notes (Left) | Amount Stack (Right) */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3
            title={rawRouteHeadline}
            className="font-bold text-[15px] leading-snug text-[var(--md-sys-color-on-surface)] line-clamp-2"
          >
            {scannableRoute}
          </h3>

          <div className="flex items-center gap-1.5 min-w-0 text-[12.5px] text-[var(--md-sys-color-on-surface-variant)]">
            <span className="font-medium text-[var(--md-sys-color-on-surface)]/90 truncate">
              {cleanCustomer}
            </span>
            {displayRef && (
              <>
                <span aria-hidden="true" className="shrink-0">·</span>
                <span className="text-[11px] font-mono shrink-0">
                  #{displayRef}
                </span>
              </>
            )}
          </div>

          {(trip.driverName || flightTag || cleanNote) && (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate pt-0.5">
              {[
                trip.driverName ? `Driver: ${trip.driverName}` : '',
                flightTag ? `Flight: ${flightTag}` : '',
                cleanNote || ''
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        <div className="text-right shrink-0 pl-1">
          <div className="flex items-baseline justify-end gap-1">
            <span className="text-[10.5px] font-medium uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              {stage === 'Completed'
                ? 'Total'
                : stage === 'Quotation'
                  ? 'Est'
                  : 'Bal'}
            </span>
            <span className="font-mono font-bold text-[15px] text-[var(--md-sys-color-on-surface)]">
              ₹{(stage === 'Completed' ? math.grossCustomerBill : math.customerBalanceToCollect).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="text-[11px] font-mono mt-0.5 text-[var(--md-sys-color-on-surface-variant)]">
            {stage === 'Completed' ? (
              <span>{math.collector === 'Office' ? 'Office QR' : 'Driver cash'}</span>
            ) : math.bookingAdvance > 0 ? (
              <span>Adv ₹{math.bookingAdvance.toLocaleString('en-IN')}</span>
            ) : isUnpaidConfirmed ? (
              <span className="text-amber-600 dark:text-amber-400 font-semibold font-sans">
                Adv ₹0
              </span>
            ) : (
              <span className="font-sans">Quote</span>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: Primary Action + 1 Call Button + More Menu (Zero Duplicate Call Triggers) */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={primaryAction.onClick}
          className={`flex-1 min-h-[48px] px-4 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.985] ${primaryAction.cls}`}
        >
          <PrimaryIcon className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate">{primaryAction.label}</span>
        </button>

        {stage === 'Quotation' && (onSendAdvanceRequest || onSendQuoteReminder) && (
          <button
            type="button"
            onClick={() => (onSendAdvanceRequest ? onSendAdvanceRequest(trip) : onSendQuoteReminder(trip))}
            className="min-h-[48px] px-3.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 shrink-0"
            title="Send advance UPI request on WhatsApp"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Ask adv</span>
          </button>
        )}

        {stage === 'Confirmed' && !hasDriver && onRequestBrokerCar && (
          <button
            type="button"
            onClick={() => onRequestBrokerCar(trip)}
            className="min-h-[48px] px-3.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 shrink-0"
            title="Send private allotment link to 3rd-party vendor on WhatsApp"
          >
            <Link2 className="w-4 h-4 shrink-0" />
            <span>Vendor</span>
          </button>
        )}

        {callTargets.length === 1 && (
          <a
            href={`tel:${callTargets[0].tel}`}
            title={`Call ${callTargets[0].role.toLowerCase()} ${callTargets[0].name}`}
            aria-label={`Call ${callTargets[0].role.toLowerCase()} ${callTargets[0].name}`}
            className="min-h-[48px] min-w-[48px] rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center transition active:scale-95 shrink-0"
          >
            <Phone className="w-[18px] h-[18px]" />
          </a>
        )}

        {callTargets.length >= 2 && (
          <button
            type="button"
            onClick={openCallPicker}
            aria-haspopup="dialog"
            aria-controls={callDialogId}
            title="Call"
            aria-label="Call driver or customer"
            className="min-h-[48px] min-w-[48px] rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center transition active:scale-95 shrink-0"
          >
            <Phone className="w-[18px] h-[18px]" />
          </button>
        )}

        <button
          type="button"
          onClick={openMenu}
          aria-haspopup="dialog"
          aria-controls={dialogId}
          className="min-h-[48px] min-w-[48px] rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] flex items-center justify-center transition active:scale-95 shrink-0"
          title="More actions"
          aria-label="More trip actions"
        >
          <MoreVertical className="w-5 h-5" />
        </button>

        {/* More Trip Actions Dialog (No duplicate Call items; only actions relevant to current stage) */}
        <dialog
          ref={dialogRef}
          id={dialogId}
          closedby="any"
          aria-labelledby={dialogTitleId}
          onClose={() => {
            if (dialogRef.current) dialogRef.current.returnValue = '';
          }}
          className="m3-centered-dialog w-[min(360px,calc(100vw-32px))] max-h-[85dvh] rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] shadow-[0_20px_50px_rgba(0,0,0,0.35)] text-[var(--md-sys-color-on-surface)] overflow-hidden"
        >
          <div className="flex flex-col max-h-[85dvh]">
            <div className="px-5 pt-4 pb-3 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1
                  id={dialogTitleId}
                  className="font-semibold text-[15px] leading-snug text-[var(--md-sys-color-on-surface)] truncate"
                >
                  {cleanCustomer} · #{displayRef}
                </h1>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate mt-0.5">
                  {scannableRoute}
                </p>
              </div>
              <button
                type="button"
                onClick={closeMenu}
                className="min-h-[44px] min-w-[44px] -mr-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] flex items-center justify-center shrink-0 transition active:scale-95"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-2 overflow-y-auto space-y-0.5">
              {stage === 'Quotation' && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onSendQuoteReminder(trip);
                  }}
                  className={menuItemClass}
                >
                  <MessageCircle className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>WhatsApp follow-up</span>
                </button>
              )}

              {hasDriver && stage !== 'Quotation' && stage !== 'Completed' && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onSendDutySlip(trip);
                  }}
                  className={menuItemClass}
                >
                  <Send className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>Send driver duty slip</span>
                </button>
              )}

              {hasDriver && stage === 'Confirmed' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onSendGuestInfo(trip);
                    }}
                    className={menuItemClass}
                  >
                    <MessageCircle className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                    <span>{trip.guestInfoSentAt ? 'Resend cab details (Guest)' : 'Send cab details (Guest)'}</span>
                  </button>
                  {(!trip.dutySlipSentAt || !trip.guestInfoSentAt) && (
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        onStartTrip(trip);
                      }}
                      className={menuItemClass}
                    >
                      <ArrowUpRight className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                      <span>Start trip now</span>
                    </button>
                  )}
                </>
              )}

              {stage === 'On Trip' && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onSendCloseLink(trip);
                  }}
                  className={menuItemClass}
                >
                  <Link2 className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>Send driver self-close link</span>
                </button>
              )}

              {stage !== 'Quotation' && stage !== 'Completed' && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onAssignDriver(trip);
                  }}
                  className={menuItemClass}
                >
                  <ArrowLeftRight className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>{hasDriver ? 'Swap car / driver' : 'Assign car & driver'}</span>
                </button>
              )}

              {stage === 'Confirmed' && onRequestBrokerCar && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onRequestBrokerCar(trip);
                  }}
                  className={menuItemClass}
                >
                  <Link2 className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>Request car details (Vendor link)</span>
                </button>
              )}

              {stage === 'Confirmed' && onAttachMapPin && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onAttachMapPin(trip);
                  }}
                  className={menuItemClass}
                >
                  <MapPin className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>{trip.pickupMapUrl ? 'Update pickup map pin' : 'Paste pickup map pin'}</span>
                </button>
              )}

              {stage === 'Completed' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onTogglePaid(trip);
                    }}
                    className={menuItemClass}
                  >
                    <CheckCircle2 className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                    <span>{driverSettled ? 'Mark driver pending' : 'Mark driver settled'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onSendReview(trip);
                    }}
                    className={menuItemClass}
                  >
                    <MessageCircle className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                    <span>Send bill &amp; review</span>
                  </button>
                </>
              )}

              <hr aria-hidden="true" className="my-1.5 mx-2 border-[var(--md-sys-color-outline-variant)]" />

              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onEditTrip(trip);
                }}
                className={menuItemClass}
              >
                <Edit3 className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                <span>Edit trip / delete</span>
              </button>
            </div>
          </div>
        </dialog>

        {/* Minimal Call Sheet (Only when 2+ numbers exist — plain tap-to-call rows, zero extra buttons) */}
        {callTargets.length >= 2 && (
          <dialog
            ref={callDialogRef}
            id={callDialogId}
            closedby="any"
            aria-labelledby={callDialogTitleId}
            onClose={() => {
              if (callDialogRef.current) callDialogRef.current.returnValue = '';
            }}
            className="m3-centered-dialog w-[min(320px,calc(100vw-32px))] rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] shadow-[0_20px_50px_rgba(0,0,0,0.38)] text-[var(--md-sys-color-on-surface)] overflow-hidden"
          >
            <div className="px-4 pt-3.5 pb-2.5 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2">
              <h1 id={callDialogTitleId} className="font-semibold text-sm text-[var(--md-sys-color-on-surface)]">
                Call
              </h1>
              <button
                type="button"
                onClick={closeCallPicker}
                className="min-h-[36px] min-w-[36px] -mr-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2 space-y-1">
              {callTargets.map((target) => (
                <a
                  key={`${target.role}-${target.tel}`}
                  href={`tel:${target.tel}`}
                  onClick={closeCallPicker}
                  className="w-full min-h-[52px] px-3.5 py-2 rounded-2xl hover:bg-[var(--md-sys-color-surface-container-high)] flex items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                      {target.role}
                    </div>
                    <div className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] truncate">
                      {target.name}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                    {target.displayPhone}
                  </span>
                </a>
              ))}
            </div>
          </dialog>
        )}
      </div>
    </article>
  );
}
