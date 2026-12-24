import React, { useState } from 'react';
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
  X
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
  const [menuOpen, setMenuOpen] = useState(false);

  const stage = normalizeManifestStatus(trip.manifestStatus);
  const hasDriver = Boolean(String(trip.driverName || '').trim() || String(trip.vehicleNumber || '').trim());
  const overdue = isOverdueWithoutDriver(trip);
  const math = computeTripClosingMath(trip);
  const cleanNote = getCleanNotes(trip.notes);
  const driverSettled = Boolean(trip.driverSettledOffline || trip.commissionSettled);
  const routeHeadline = formatTripRouteDisplay(trip) || trip.route || trip.tripCategory || 'Trip';

  // Status badge metadata
  const statusPill = (() => {
    if (trip.isServiceBlock) {
      return { label: 'Service', cls: 'bg-slate-200 text-slate-800 dark:bg-[#303235] dark:text-[#E3E3E3]' };
    }
    if (stage === 'Quotation') {
      return { label: 'Quote', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200' };
    }
    if (stage === 'Confirmed' && !hasDriver) {
      return {
        label: overdue ? 'Overdue · No Car' : 'Needs Car',
        cls: overdue
          ? 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-200'
          : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
      };
    }
    if (stage === 'Confirmed') {
      return { label: 'Assigned', cls: 'bg-blue-100 text-blue-800 dark:bg-[#0842A0]/60 dark:text-[#D3E3FD]' };
    }
    if (stage === 'On Trip') {
      return { label: 'On Trip', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200' };
    }
    return {
      label: driverSettled ? 'Settled ✓' : 'Closed',
      cls: driverSettled
        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
        : 'bg-slate-200 text-slate-700 dark:bg-[#303235] dark:text-[#C4C7C5]'
    };
  })();

  // Single primary CTA per stage (Google M3 Filled Tonal buttons — calm semantic hierarchy in Light & Dark)
  const primaryAction = (() => {
    if (stage === 'Quotation') {
      return {
        label: 'Confirm & Advance',
        icon: CheckCircle2,
        cls: 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/90 dark:bg-amber-950/50 dark:hover:bg-amber-950/80 dark:text-amber-200 dark:border-amber-800/60',
        onClick: () => onConfirmAdvance(trip)
      };
    }
    if (stage === 'Confirmed' && !hasDriver) {
      return {
        label: 'Assign Car & Driver',
        icon: Users,
        cls: overdue
          ? 'bg-red-600 hover:bg-red-700 text-white shadow-xs dark:bg-red-500/90 dark:hover:bg-red-500'
          : 'bg-[#D3E3FD] hover:bg-[#C2D7FC] text-[#041E49] border border-blue-200/80 dark:bg-[#0842A0]/65 dark:hover:bg-[#0842A0]/90 dark:text-[#D3E3FD] dark:border-[#A8C7FA]/25',
        onClick: () => onAssignDriver(trip)
      };
    }
    if (stage === 'Confirmed' && hasDriver) {
      return {
        label: 'Start Trip',
        icon: ArrowUpRight,
        cls: 'bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200/90 dark:bg-[#1B3A5C]/70 dark:hover:bg-[#1B3A5C] dark:text-[#C2E7FF] dark:border-[#7FCFFF]/20',
        onClick: () => onStartTrip(trip)
      };
    }
    if (stage === 'On Trip') {
      return {
        label: 'Close Trip',
        icon: IndianRupee,
        cls: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200/90 dark:bg-emerald-950/60 dark:hover:bg-emerald-950/90 dark:text-emerald-200 dark:border-emerald-700/50',
        onClick: () => onCompleteTrip(trip)
      };
    }
    // Completed stage
    if (!driverSettled) {
      return {
        label: 'Mark Driver Settled',
        icon: CheckCircle2,
        cls: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] dark:text-[#E3E3E3] dark:border-[#3C4043]',
        onClick: () => onTogglePaid(trip)
      };
    }
    return {
      label: trip.reviewSent ? 'Bill & Review Sent ✓' : 'Send Bill & Review',
      icon: MessageCircle,
      cls: trip.reviewSent
        ? 'bg-slate-50 text-slate-500 border border-slate-200 dark:bg-[#242628] dark:text-[#9AA0A6] dark:border-[#3C4043]'
        : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200/90 dark:bg-[#1B3A5C]/70 dark:hover:bg-[#1B3A5C] dark:text-[#C2E7FF] dark:border-[#7FCFFF]/20',
      onClick: () => onSendReview(trip)
    };
  })();

  const PrimaryIcon = primaryAction.icon;
  const cleanTel = trip.phone
    ? formatPhoneForDisplay(trip.phone).replace(/[^\d+]/g, '') || trip.phone
    : '';

  return (
    <>
      <article
        className={`bg-white dark:bg-[#1E1F20] rounded-2xl p-3 shadow-xs border space-y-2 transition active:scale-[0.995] ${
          overdue
            ? 'border-red-300 ring-1 ring-red-100 dark:border-red-700/80 dark:ring-red-900/40'
            : 'border-slate-200 dark:border-[#3C4043]'
        }`}
      >
        {/* Row 1: Schedule, Vehicle/Plate, Status Pill & Admin Stamp */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span className="font-extrabold text-slate-900 dark:text-[#E3E3E3]">
              {formatShortDate(trip.pickupDate)}
              {trip.returnDate && trip.returnDate !== trip.pickupDate
                ? `–${formatShortDate(trip.returnDate)}`
                : ''}
            </span>
            <span className="text-slate-400 dark:text-[#8E918F]">·</span>
            <span className="font-semibold text-slate-700 dark:text-[#C4C7C5]">{trip.pickupTime || 'ASAP'}</span>
            {trip.vehicleNumber ? (
              <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-800 dark:text-[#E3E3E3] border border-slate-200 dark:border-[#3C4043]">
                {trip.vehicleNumber}
              </span>
            ) : (
              trip.vehicle && (
                <span className="text-[10px] font-semibold text-slate-600 dark:text-[#C4C7C5] truncate max-w-[110px]">
                  {trip.vehicle}
                </span>
              )
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusPill.cls}`}>
              {statusPill.label}
            </span>
          </div>
        </div>

        {/* Row 2: Customer, Route & Balance */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-[#E3E3E3] truncate">
                {trip.customerName || 'Customer'}
              </h4>
              <span className="text-[10px] font-mono text-slate-400 dark:text-[#9AA0A6] shrink-0">#{trip.id}</span>
              {trip.bookedBy && (
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#C4C7C5] bg-slate-100 dark:bg-[#282A2C] px-1.5 py-0.2 rounded shrink-0">
                  {trip.bookedBy}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-[#C4C7C5] truncate mt-0.5">{routeHeadline}</p>
            {(trip.driverName || cleanNote) && (
              <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6] truncate mt-0.5">
                {trip.driverName ? `Driver: ${trip.driverName}` : ''}
                {trip.driverName && cleanNote ? ' · ' : ''}
                {cleanNote ? <span className="italic text-amber-800 dark:text-amber-300">{cleanNote}</span> : ''}
              </p>
            )}
          </div>

          <div className="text-right shrink-0">
            <div className="font-mono font-extrabold text-sm text-slate-900 dark:text-[#E3E3E3]">
              {stage === 'Completed'
                ? `₹${math.grossCustomerBill.toLocaleString('en-IN')}`
                : `₹${math.customerBalanceToCollect.toLocaleString('en-IN')}`}
            </div>
            <div className="text-[10px] font-mono text-slate-500 dark:text-[#9AA0A6]">
              {stage === 'Completed'
                ? math.collector === 'Office'
                  ? 'Office QR'
                  : 'Driver Cash'
                : math.bookingAdvance > 0
                ? `Adv ₹${math.bookingAdvance.toLocaleString('en-IN')}`
                : 'Bal due'}
            </div>
          </div>
        </div>

        {/* Row 3: 1 Primary Action + Quick Call + More Overflow */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={primaryAction.onClick}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-[0.98] ${primaryAction.cls}`}
          >
            <PrimaryIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{primaryAction.label}</span>
          </button>

          {cleanTel && (
            <a
              href={`tel:${cleanTel}`}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] text-slate-700 dark:text-[#C4C7C5] flex items-center justify-center transition"
              title={`Call ${trip.customerName || 'Guest'}`}
              aria-label="Call Customer"
            >
              <Phone className="w-4 h-4" />
            </a>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] text-slate-700 dark:text-[#C4C7C5] flex items-center justify-center transition"
            title="More actions"
            aria-label="More trip actions"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>
      </article>

      {/* Android Bottom Sheet for Secondary Actions */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#1E1F20] w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl p-4 pb-safe shadow-2xl space-y-2 border border-slate-200 dark:border-[#3C4043]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-[#5F6368] rounded-full mx-auto sm:hidden mb-1" />
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#3C4043]">
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-slate-900 dark:text-[#E3E3E3] truncate">
                  {trip.customerName || 'Customer'} · #{trip.id}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6] truncate">{routeHeadline}</div>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5]"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              {stage === 'Quotation' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSendQuoteReminder(trip);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-3"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Send WhatsApp Quote Follow-up</span>
                </button>
              )}

              {hasDriver && stage !== 'Quotation' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSendDutySlip(trip);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3"
                >
                  <Send className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Send Driver Duty Slip (WA)</span>
                </button>
              )}

              {hasDriver && stage === 'Confirmed' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSendGuestInfo(trip);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3"
                >
                  <MessageCircle className="w-4 h-4 text-blue-600 dark:text-[#A8C7FA]" />
                  <span>Send Guest Cab Details (WA)</span>
                </button>
              )}

              {stage === 'On Trip' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSendCloseLink(trip);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3"
                >
                  <Link2 className="w-4 h-4 text-blue-600 dark:text-[#A8C7FA]" />
                  <span>Send Driver Self-Close Link</span>
                </button>
              )}

              {stage !== 'Quotation' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAssignDriver(trip);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3"
                >
                  <ArrowLeftRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{hasDriver ? 'Swap Car / Driver' : 'Assign Car & Driver'}</span>
                </button>
              )}

              {stage === 'Completed' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTogglePaid(trip);
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{driverSettled ? 'Mark Driver Pending' : 'Mark Driver Settled'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSendReview(trip);
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3"
                  >
                    <MessageCircle className="w-4 h-4 text-blue-600 dark:text-[#A8C7FA]" />
                    <span>Send Final Bill &amp; Google Review</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onEditTrip(trip);
                }}
                className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#282A2C] text-left text-xs font-bold text-slate-800 dark:text-[#E3E3E3] flex items-center gap-3 border-t border-slate-100 dark:border-[#3C4043] mt-1 pt-1"
              >
                <Edit3 className="w-4 h-4 text-slate-600 dark:text-[#9AA0A6]" />
                <span>Edit Trip / Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
