import React from 'react';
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
  Link2
} from 'lucide-react';
import {
  formatShortDate,
  formatPhoneForDisplay,
  normalizeManifestStatus,
  isOverdueWithoutDriver,
  getCleanNotes,
  isLocalPackageTrip,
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
  const stage = normalizeManifestStatus(trip.manifestStatus);
  const hasDriver = Boolean(String(trip.driverName || '').trim());
  const overdue = isOverdueWithoutDriver(trip);
  const math = computeTripClosingMath(trip);
  const cleanNote = getCleanNotes(trip.notes);
  const driverSettled = Boolean(trip.driverSettledOffline || trip.commissionSettled);

  return (
    <div
      className={`bg-white rounded-2xl p-3.5 shadow-xs border space-y-2.5 transition ${
        overdue ? 'border-amber-400 ring-1 ring-amber-200' : 'border-slate-200'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className="font-bold text-sm text-slate-900 truncate">{trip.customerName || 'Customer'}</h4>
            <span className="text-[10px] font-mono font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
              #{trip.id}
            </span>
            {stage === 'Confirmed' && !hasDriver && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  overdue ? 'bg-amber-200 text-amber-950' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {overdue ? 'OVERDUE' : 'NEEDS CAB'}
              </span>
            )}
            {stage === 'Completed' && trip.closedBy === 'driver' && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                Driver Submitted
              </span>
            )}
            {Number(trip.discountAmount) > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                {trip.discountType === 'percent' && Number(trip.discountValue) > 0
                  ? `${trip.discountValue}% Off (-₹${Number(trip.discountAmount).toLocaleString('en-IN')})`
                  : trip.discountType === 'per_km' && Number(trip.discountValue) > 0
                  ? `₹${trip.discountValue}/km Off (-₹${Number(trip.discountAmount).toLocaleString('en-IN')})`
                  : `Offer -₹${Number(trip.discountAmount).toLocaleString('en-IN')}`}
              </span>
            )}
          </div>
          {trip.phone && (
            <a
              href={`tel:${formatPhoneForDisplay(trip.phone).replace(/[^\d+]/g, '') || trip.phone}`}
              className="inline-flex items-center gap-1 text-xs font-mono text-blue-600 mt-0.5 hover:underline"
            >
              <Phone className="w-3 h-3" />
              <span>{formatPhoneForDisplay(trip.phone)}</span>
            </a>
          )}
        </div>

        <div className="text-right shrink-0">
          {stage === 'Completed' ? (
            <>
              <span className="inline-block px-2 py-0.5 bg-emerald-100 text-emerald-900 font-bold text-xs rounded-lg font-mono">
                ₹{math.grossCustomerBill.toLocaleString('en-IN')}
              </span>
              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                {math.collector === 'Office' ? 'Office QR' : 'Driver Cash/UPI'}
              </div>
            </>
          ) : (
            <>
              <div className="font-mono font-extrabold text-sm text-slate-900">
                Bal: ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                Adv: ₹{math.bookingAdvance.toLocaleString('en-IN')} / ₹{math.grossCustomerBill.toLocaleString('en-IN')}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Trip Details Box */}
      <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5 text-xs text-slate-700 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-slate-900 truncate">{trip.vehicle || 'Cab'}</span>
          <span className="text-[11px] font-semibold text-slate-600 shrink-0">
            {formatShortDate(trip.pickupDate)} @ {trip.pickupTime || 'ASAP'}
          </span>
        </div>
        <div className="text-slate-600 line-clamp-2 flex items-center gap-1.5 flex-wrap">
          {isLocalPackageTrip(trip) && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 shrink-0">
              LOCAL
            </span>
          )}
          <span>{formatTripRouteDisplay(trip)}</span>
          {isLocalPackageTrip(trip) && (Number(trip.extraKmRate) > 0 || Number(trip.extraHrRate) > 0) && (
            <span className="text-[10px] font-mono text-slate-500">
              ({[
                Number(trip.extraKmRate) > 0 ? `₹${trip.extraKmRate}/km` : '',
                Number(trip.extraHrRate) > 0 ? `₹${trip.extraHrRate}/hr` : ''
              ].filter(Boolean).join(' • ')})
            </span>
          )}
        </div>

        {hasDriver && (
          <div className="pt-1.5 mt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="font-bold text-slate-900 truncate block">
                {trip.driverName} {trip.vehicleNumber ? `(${trip.vehicleNumber})` : ''}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                {math.officeFuelAdvance > 0 && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                    Office Fuel Adv: ₹{math.officeFuelAdvance.toLocaleString('en-IN')}
                  </span>
                )}
                {math.customerFuelAdvance > 0 && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-800">
                    Cust Fuel to Drv: ₹{math.customerFuelAdvance.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </div>
            {trip.driverPhone && (
              <a
                href={`tel:${trip.driverPhone}`}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 font-mono text-[11px] font-bold shrink-0"
              >
                Call Driver
              </a>
            )}
          </div>
        )}

        {/* Offline Driver Cash Summary on Completed Cards */}
        {stage === 'Completed' && (
          <div className="pt-1.5 mt-1 border-t border-slate-200/80 text-[11px] font-mono text-slate-700 space-y-0.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Final Bal ({math.collector === 'Office' ? 'Office QR' : 'Driver'}):</span>
              <strong className="text-slate-900">₹{math.customerBalanceToCollect.toLocaleString('en-IN')}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Total Cash w/ Driver:</span>
              <strong className="text-slate-900">₹{math.totalCashWithDriver.toLocaleString('en-IN')}</strong>
            </div>
          </div>
        )}

        {cleanNote && (
          <div className="text-[11px] text-amber-800 italic pt-1 border-t border-slate-200/60 line-clamp-2">
            {cleanNote}
          </div>
        )}
      </div>

      {/* Stage-Specific Actions */}
      {stage === 'Quotation' && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onConfirmAdvance(trip)}
            className="flex-1 min-h-[44px] px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl transition"
          >
            Confirm &amp; Advance
          </button>
          <button
            type="button"
            onClick={() => onSendQuoteReminder(trip)}
            className="min-h-[44px] px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold"
          >
            WA
          </button>
          <button
            type="button"
            onClick={() => onEditTrip(trip)}
            className="min-h-[44px] min-w-[44px] bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center"
            title="Edit or Delete"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>
      )}

      {stage === 'Confirmed' && !hasDriver && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onAssignDriver(trip)}
            className={`flex-1 min-h-[46px] px-3 py-2 font-bold text-xs rounded-xl text-white flex items-center justify-center gap-1.5 ${
              overdue ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Assign Driver &amp; Cab</span>
          </button>
          <button
            type="button"
            onClick={() => onEditTrip(trip)}
            className="min-h-[46px] min-w-[44px] bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center"
            title="Edit or Delete"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>
      )}

      {stage === 'Confirmed' && hasDriver && (
        <div className="space-y-2 pt-0.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSendDutySlip(trip)}
              className="min-h-[42px] px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Duty Slip</span>
            </button>
            <button
              type="button"
              onClick={() => onSendGuestInfo(trip)}
              className="min-h-[42px] px-2.5 py-1.5 bg-blue-50 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Guest Info</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStartTrip(trip)}
              className="flex-1 min-h-[44px] px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1"
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Start Trip</span>
            </button>
            <button
              type="button"
              onClick={() => onAssignDriver(trip)}
              className="min-h-[44px] px-3 py-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Change</span>
            </button>
            <button
              type="button"
              onClick={() => onEditTrip(trip)}
              className="min-h-[44px] min-w-[42px] bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center"
              title="Edit or Delete"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {stage === 'On Trip' && (
        <div className="space-y-2 pt-0.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSendCloseLink(trip)}
              className="min-h-[42px] px-2.5 py-1.5 bg-blue-50 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Send Close Link</span>
            </button>
            <button
              type="button"
              onClick={() => onSendDutySlip(trip)}
              className="min-h-[42px] px-2.5 py-1.5 bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Duty Slip</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCompleteTrip(trip)}
              className="flex-1 min-h-[46px] px-3 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1"
            >
              <IndianRupee className="w-4 h-4" />
              <span>Close Trip (1 Min)</span>
            </button>
            <button
              type="button"
              onClick={() => onAssignDriver(trip)}
              className="min-h-[46px] px-2.5 py-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center justify-center"
              title="Change Driver"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onEditTrip(trip)}
              className="min-h-[46px] min-w-[44px] bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center"
              title="Edit or Delete"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {stage === 'Completed' && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onTogglePaid(trip)}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border ${
              driverSettled
                ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}
          >
            {driverSettled ? 'Driver Settled ✓' : 'Driver Pending'}
          </button>
          <button
            type="button"
            onClick={() => onSendReview(trip)}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 ${
              trip.reviewSent
                ? 'bg-blue-100 text-blue-900 border-blue-200'
                : 'bg-blue-600 text-white border-blue-600'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{trip.reviewSent ? 'Bill & Review ✓' : 'Bill & Review'}</span>
          </button>
          <button
            type="button"
            onClick={() => onEditTrip(trip)}
            className="min-h-[44px] min-w-[42px] bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center"
            title="Edit or Delete"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
