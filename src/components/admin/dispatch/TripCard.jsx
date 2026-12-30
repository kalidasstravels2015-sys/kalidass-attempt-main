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
  getTodayIsoIST,
  toIsoDate
} from '../../../utils/adminBookingHelper.js';
import { computeTripClosingMath } from './dispatchStore.js';

export default function TripCard({
  trip,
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
  const dialogRef = useRef(null);

  const stage = normalizeManifestStatus(trip.manifestStatus);
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  const overdue = isOverdueWithoutDriver(trip);
  const math = computeTripClosingMath(trip);
  const cleanNote = getCleanNotes(trip.notes);
  const driverSettled = Boolean(trip.driverSettledOffline || trip.commissionSettled);
  const routeHeadline = formatTripRouteDisplay(trip) || trip.route || trip.tripCategory || 'Trip';

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari)
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;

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

  // Calm M3 status label — monochrome neutral surfaces; muted error tone ONLY when truly overdue
  const statusPill = (() => {
    if (trip.isServiceBlock) {
      return {
        label: 'Service',
        cls: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
      };
    }
    if (stage === 'Quotation') {
      return {
        label: 'Quote',
        cls: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
      };
    }
    if (stage === 'Confirmed' && !hasDriver) {
      return {
        label: overdue ? 'Overdue' : 'Needs car',
        cls: overdue
          ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
          : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
      };
    }
    if (stage === 'Confirmed') {
      const bothSent = Boolean(trip.dutySlipSentAt && trip.guestInfoSentAt);
      const slipPending = !trip.dutySlipSentAt;
      return {
        label: bothSent ? 'Ready' : slipPending ? 'Slip pending' : 'Guest pending',
        cls: bothSent
          ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
          : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
      };
    }
    if (stage === 'On Trip') {
      if (trip.driverReadingSubmitted) {
        return {
          label: Number(trip.totalKm) > 0 ? `Reading: ${Number(trip.totalKm).toLocaleString('en-IN')} km` : 'Reading ready',
          cls: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
        };
      }
      const endIso = toIsoDate(trip.returnDate) || toIsoDate(trip.pickupDate);
      const todayIso = getTodayIsoIST(0);
      if (endIso && endIso < todayIso) {
        return {
          label: 'Close overdue',
          cls: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
        };
      }
      if (endIso && endIso === todayIso) {
        return {
          label: 'Closing today',
          cls: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
        };
      }
      return {
        label: 'On trip',
        cls: 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]'
      };
    }
    return {
      label: driverSettled ? 'Settled' : 'Closed',
      cls: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
    };
  })();

  // True M3 Pill Primary CTA (48dp fat-thumb height, single calm accent reserved for highest-priority action)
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

  const menuItemClass =
    'w-full min-h-[50px] px-3.5 rounded-2xl text-left text-sm font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] active:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-3.5 transition-colors';

  return (
    <article
      className={`bg-[var(--md-sys-color-surface-container-low)] rounded-2xl p-4 border space-y-3 transition-colors ${
        overdue
          ? 'border-[var(--md-sys-color-error)]/60'
          : 'border-[var(--md-sys-color-outline-variant)]'
      }`}
    >
      {/* Row 1: Schedule, Plate/Vehicle & Calm Status Label */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap text-[var(--md-sys-color-on-surface-variant)]">
          <span className="font-semibold text-[var(--md-sys-color-on-surface)]">
            {formatShortDate(trip.pickupDate)}
            {trip.returnDate && trip.returnDate !== trip.pickupDate
              ? `–${formatShortDate(trip.returnDate)}`
              : ''}
          </span>
          <span aria-hidden="true">·</span>
          <span>{trip.pickupTime || 'ASAP'}</span>
          {trip.vehicleNumber ? (
            <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
              {trip.vehicleNumber}
            </span>
          ) : (
            trip.vehicle && (
              <span className="truncate max-w-[140px]">{trip.vehicle}</span>
            )
          )}
        </div>
        <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full shrink-0 ${statusPill.cls}`}>
          {statusPill.label}
        </span>
      </div>

      {/* Row 2: Customer, Route & Amount */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="font-semibold text-[15px] leading-snug text-[var(--md-sys-color-on-surface)] truncate">
              {trip.customerName || 'Customer'}
            </h4>
            <span className="text-[11px] font-mono text-[var(--md-sys-color-on-surface-variant)] shrink-0">
              #{trip.id}
            </span>
          </div>
          <p className="text-[13px] text-[var(--md-sys-color-on-surface-variant)] truncate">
            {routeHeadline}
          </p>
          {(trip.driverName || cleanNote) && (
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate pt-0.5">
              {trip.driverName ? `Driver: ${trip.driverName}` : ''}
              {trip.driverName && cleanNote ? ' · ' : ''}
              {cleanNote || ''}
            </p>
          )}
        </div>

        <div className="text-right shrink-0">
          <div className="font-mono font-semibold text-[15px] text-[var(--md-sys-color-on-surface)]">
            {stage === 'Completed'
              ? `₹${math.grossCustomerBill.toLocaleString('en-IN')}`
              : `₹${math.customerBalanceToCollect.toLocaleString('en-IN')}`}
          </div>
          <div className="text-[11px] font-mono text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
            {stage === 'Completed'
              ? math.collector === 'Office'
                ? 'Office QR'
                : 'Driver cash'
              : math.bookingAdvance > 0
              ? `Adv ₹${math.bookingAdvance.toLocaleString('en-IN')}`
              : 'Bal due'}
          </div>
        </div>
      </div>

      {/* Row 3: Fat-Thumb 48dp M3 Pill Primary CTA + Contextual 1-Tap Helper + 48dp More Actions Trigger */}
      <div className="flex items-center gap-2 pt-0.5">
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

        {/* Native M3 Centered Modal Dialog — opens centered in the middle of the viewport */}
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
            {/* Dialog Header */}
            <div className="px-5 pt-4 pb-3 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1
                  id={dialogTitleId}
                  className="font-semibold text-[15px] leading-snug text-[var(--md-sys-color-on-surface)] truncate"
                >
                  {trip.customerName || 'Customer'} · #{trip.id}
                </h1>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate mt-0.5">
                  {routeHeadline}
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

            {/* Action List */}
            <div className="p-2 overflow-y-auto space-y-0.5">
              {cleanTel && (
                <a
                  href={`tel:${cleanTel}`}
                  onClick={closeMenu}
                  className={menuItemClass}
                >
                  <Phone className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>Call customer</span>
                  {formattedPhone && (
                    <span className="ml-auto shrink-0 whitespace-nowrap text-xs font-mono text-[var(--md-sys-color-on-surface-variant)]">
                      {formattedPhone}
                    </span>
                  )}
                </a>
              )}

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

              {hasDriver && stage !== 'Quotation' && (
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    onSendDutySlip(trip);
                  }}
                  className={menuItemClass}
                >
                  <Send className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                  <span>Send driver duty slip (WA)</span>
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

              {stage !== 'Quotation' && (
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

              {stage !== 'Quotation' && stage !== 'Completed' && onRequestBrokerCar && (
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

              {stage !== 'Completed' && onAttachMapPin && (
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
      </div>
    </article>
  );
}
