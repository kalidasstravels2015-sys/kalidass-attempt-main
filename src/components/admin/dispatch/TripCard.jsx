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
  MoreVertical
} from 'lucide-react';
import {
  formatShortDate,
  formatPhoneForDisplay,
  normalizeManifestStatus,
  isOverdueWithoutDriver,
  getCleanNotes,
  formatTripRouteDisplay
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
  onTogglePaid,
  onSendReview
}) {
  const reactId = useId();
  const menuId = `m3-trip-menu-${reactId.replace(/:/g, '')}`;
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const stage = normalizeManifestStatus(trip.manifestStatus);
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  const overdue = isOverdueWithoutDriver(trip);
  const math = computeTripClosingMath(trip);
  const cleanNote = getCleanNotes(trip.notes);
  const driverSettled = Boolean(trip.driverSettledOffline || trip.commissionSettled);
  const routeHeadline = formatTripRouteDisplay(trip) || trip.route || trip.tripCategory || 'Trip';

  // Fallback anchor positioning for browsers without CSS Anchor Positioning (`position-area`)
  useEffect(() => {
    const pop = popoverRef.current;
    const trig = triggerRef.current;
    if (!pop || !trig) return;

    const handleToggle = (e) => {
      const isOpen = e.newState === 'open';
      trig.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      if (!isOpen) return;

      const supportsAnchor = typeof CSS !== 'undefined' && CSS.supports?.('position-area: block-end');
      if (supportsAnchor) return;

      const rect = trig.getBoundingClientRect();
      const menuWidth = Math.min(248, window.innerWidth - 24);
      const menuHeight = pop.offsetHeight || 220;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const openUpward = spaceBelow < menuHeight && rect.top > menuHeight + 12;

      const top = openUpward
        ? Math.max(12, rect.top - menuHeight - 6)
        : Math.min(window.innerHeight - menuHeight - 12, rect.bottom + 6);
      const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth));

      pop.style.top = `${top}px`;
      pop.style.left = `${left}px`;
    };

    pop.addEventListener('toggle', handleToggle);
    return () => pop.removeEventListener('toggle', handleToggle);
  }, []);

  const closeMenu = () => {
    try {
      popoverRef.current?.hidePopover?.();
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
      return {
        label: 'Assigned',
        cls: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
      };
    }
    if (stage === 'On Trip') {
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
  const cleanTel = trip.phone
    ? formatPhoneForDisplay(trip.phone).replace(/[^\d+]/g, '') || trip.phone
    : '';

  const menuItemClass =
    'w-full min-h-[48px] px-4 text-left text-sm font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] active:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-3.5 transition-colors';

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

      {/* Row 3: Fat-Thumb 48dp M3 Pill Primary CTA + 48dp Anchored Overflow Menu (No Call button on card) */}
      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={primaryAction.onClick}
          className={`flex-1 min-h-[48px] px-4 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.985] ${primaryAction.cls}`}
        >
          <PrimaryIcon className="w-[18px] h-[18px] shrink-0" />
          <span>{primaryAction.label}</span>
        </button>

        <button
          ref={triggerRef}
          type="button"
          popoverTarget={menuId}
          popoverTargetAction="toggle"
          aria-expanded="false"
          aria-controls={menuId}
          className="min-h-[48px] min-w-[48px] rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] flex items-center justify-center transition active:scale-95 shrink-0"
          title="More actions"
          aria-label="More trip actions"
        >
          <MoreVertical className="w-5 h-5" />
        </button>

        {/* Native M3 Anchored Popover Menu — opens directly beside the ⋮ trigger with zero thumb travel */}
        <div
          ref={popoverRef}
          id={menuId}
          popover="auto"
          className="m3-menu-popover"
        >
          <div className="min-w-[236px] max-w-[min(280px,calc(100vw-24px))] rounded-2xl py-2 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] shadow-[0_8px_28px_rgba(0,0,0,0.32)]">
            {cleanTel && (
              <a
                href={`tel:${cleanTel}`}
                onClick={closeMenu}
                className={menuItemClass}
              >
                <Phone className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                <span>Call customer</span>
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
                <span>Driver duty slip</span>
              </button>
            )}

            {hasDriver && stage === 'Confirmed' && (
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onSendGuestInfo(trip);
                }}
                className={menuItemClass}
              >
                <MessageCircle className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
                <span>Send cab details</span>
              </button>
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
                <span>Driver self-close link</span>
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

            <hr aria-hidden="true" className="my-1.5 border-[var(--md-sys-color-outline-variant)]" />

            <button
              type="button"
              onClick={() => {
                closeMenu();
                onEditTrip(trip);
              }}
              className={menuItemClass}
            >
              <Edit3 className="w-[18px] h-[18px] text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
              <span>Edit / Delete</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
