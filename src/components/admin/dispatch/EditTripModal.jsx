import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Trash2, Unlock } from 'lucide-react';
import { formatIndianPlateNumber } from '../../../data/chennaiFleetStandards.js';
import {
  normalizeManifestStatus,
  normalizePhoneNumber,
  computeTripDays,
  parseTripPickupTimestampIST,
  findLastCustomerOffer
} from '../../../utils/adminBookingHelper.js';
import { computeTripClosingMath } from './dispatchStore.js';
import CustomerOfferControl from './CustomerOfferControl.jsx';

export default function EditTripModal({ trip, trips = [], onClose, onSave, onDelete }) {
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (!trip) {
      setForm(null);
      return;
    }
    const m = computeTripClosingMath(trip);
    setForm({
      ...trip,
      quotedFare:
        Number(trip.quotedFare) > Number(trip.agreedRate)
          ? Number(trip.quotedFare)
          : Number(trip.discountAmount) > 0
          ? Number(trip.agreedRate || 0) + Number(trip.discountAmount || 0)
          : Number(trip.agreedRate || 0),
      discountType: trip.discountType || 'none',
      discountValue: Number(trip.discountValue) || 0,
      discountKm: Number(trip.discountKm) || 0,
      discountAmount: Number(trip.discountAmount) || 0,
      discountLabel: trip.discountLabel || '',
      tollCharges: m.tollCharges,
      parkingCharges: m.parkingCharges,
      otherExtras: m.otherExtras,
      customerFuelAdvance: m.customerFuelAdvance,
      officeFuelAdvance: m.officeFuelAdvance
    });
  }, [trip]);

  if (!form) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const agreed = Number(form.agreedRate) || 0;
    const adv = Number(form.advance) || 0;
    const tollCharges = Number(form.tollCharges) || 0;
    const parkingCharges = Number(form.parkingCharges) || 0;
    const otherExtras = Number(form.otherExtras) || 0;
    const customerFuelAdvance = Number(form.customerFuelAdvance) || 0;
    const officeFuelAdvance = Number(form.officeFuelAdvance) || 0;
    const status = normalizeManifestStatus(form.manifestStatus);
    const math = computeTripClosingMath(
      { ...form, agreedRate: agreed, advance: adv },
      { tollCharges, parkingCharges, otherExtras, customerFuelAdvance, officeFuelAdvance }
    );
    const days =
      form.returnDate && form.pickupDate ? computeTripDays(form.pickupDate, form.returnDate) : Number(form.days) || 1;
    const pickupLoc = String(form.pickupLocation || '').trim();
    const dropLoc = String(form.dropLocation || '').trim();
    const pickupMs = parseTripPickupTimestampIST(form.pickupDate, form.pickupTime);
    const isPastPickup = pickupMs !== null && Date.now() >= pickupMs;
    const prevStatus = normalizeManifestStatus(trip?.manifestStatus);
    const movedBackToConfirmed = status === 'Confirmed' && (prevStatus === 'On Trip' || isPastPickup);
    const nextDisableAutoStart =
      status === 'Confirmed' ? (isPastPickup || movedBackToConfirmed ? true : false) : false;

    onSave({
      ...form,
      manifestStatus: status,
      disableAutoStart: nextDisableAutoStart,
      ...(status === 'Confirmed' && prevStatus === 'On Trip' ? { startedAt: '' } : {}),
      customerName: String(form.customerName || '').trim() || 'Customer',
      phone: normalizePhoneNumber(form.phone) || String(form.phone || '').trim(),
      pickupLocation: pickupLoc,
      dropLocation: dropLoc,
      days,
      route: pickupLoc || dropLoc ? `${pickupLoc || 'Chennai'} -> ${dropLoc || 'Destination'}` : form.route || '',
      vehicleNumber: formatIndianPlateNumber(form.vehicleNumber || '') || String(form.vehicleNumber || '').toUpperCase(),
      agreedRate: agreed,
      quotedFare: Number(form.discountAmount) > 0 ? Number(form.quotedFare) || agreed + Number(form.discountAmount) : 0,
      discountType: Number(form.discountAmount) > 0 ? form.discountType || 'none' : 'none',
      discountValue: Number(form.discountAmount) > 0 ? Number(form.discountValue) || 0 : 0,
      discountKm: Number(form.discountAmount) > 0 ? Number(form.discountKm) || 0 : 0,
      discountAmount: Number(form.discountAmount) > 0 ? Number(form.discountAmount) || 0 : 0,
      discountLabel: Number(form.discountAmount) > 0 ? String(form.discountLabel || '').trim() : '',
      advance: adv,
      includedKm: Number(form.includedKm) || 0,
      extraKmRate: Number(form.extraKmRate) || 0,
      tollPolicy: form.tollPolicy || 'Extra at Actuals',
      returnDate: form.returnDate || '',
      tollCharges,
      parkingCharges,
      otherExtras,
      extraCharges: math.totalExtras,
      customerFuelAdvance,
      officeFuelAdvance,
      finalCollected: status === 'Completed' ? math.customerBalanceToCollect : form.finalCollected,
      balance: status === 'Completed' ? 0 : math.customerBalanceToCollect,
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-safe max-w-xl w-full shadow-2xl space-y-3.5 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="font-bold text-base text-slate-900">Edit Booking #{form.id}</h3>
            <p className="text-[11px] text-slate-500">Update trip details, fare, fuel advances, or driver.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Stage</label>
              <select
                value={normalizeManifestStatus(form.manifestStatus)}
                onChange={(e) => setForm({ ...form, manifestStatus: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
              >
                <option value="Quotation">1. Quotation</option>
                <option value="Confirmed">2. Confirmed</option>
                <option value="On Trip">3. On Trip</option>
                <option value="Completed">4. Pay &amp; Review</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Vehicle</label>
              <input
                type="text"
                value={form.vehicle || ''}
                onChange={(e) => setForm({ ...form, vehicle: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Customer Name</label>
              <input
                type="text"
                value={form.customerName || ''}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Customer Phone</label>
              <input
                type="tel"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pickup Date</label>
              <input
                type="date"
                value={form.pickupDate || ''}
                onChange={(e) => setForm({ ...form, pickupDate: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pickup Time</label>
              <input
                type="text"
                value={form.pickupTime || ''}
                onChange={(e) => setForm({ ...form, pickupTime: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Return Date (if multi-day)</label>
              <input
                type="date"
                value={form.returnDate || ''}
                onChange={(e) => setForm({ ...form, returnDate: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Toll Policy</label>
              <select
                value={form.tollPolicy || 'Extra at Actuals'}
                onChange={(e) => setForm({ ...form, tollPolicy: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800"
              >
                <option value="Extra at Actuals">Toll &amp; Parking Extra</option>
                <option value="Toll Included, Parking Extra">Toll Included, Parking Extra</option>
                <option value="All-Inclusive">All-Inclusive</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Included KM</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 390"
                value={form.includedKm || ''}
                onChange={(e) => setForm({ ...form, includedKm: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Extra KM (₹/km)</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 14"
                value={form.extraKmRate || ''}
                onChange={(e) => setForm({ ...form, extraKmRate: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pickup</label>
              <input
                type="text"
                value={form.pickupLocation || ''}
                onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Destination</label>
              <input
                type="text"
                value={form.dropLocation || ''}
                onChange={(e) => setForm({ ...form, dropLocation: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Fare (₹)</label>
              <input
                type="number"
                value={form.agreedRate ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    agreedRate: e.target.value,
                    quotedFare: e.target.value,
                    discountType: 'none',
                    discountValue: 0,
                    discountKm: 0,
                    discountAmount: 0,
                    discountLabel: ''
                  })
                }
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Advance (₹)</label>
              <input
                type="number"
                value={form.advance ?? ''}
                onChange={(e) => setForm({ ...form, advance: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Cust Fuel Paid (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.customerFuelAdvance ?? ''}
                onChange={(e) => setForm({ ...form, customerFuelAdvance: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Office Fuel Adv (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.officeFuelAdvance ?? ''}
                onChange={(e) => setForm({ ...form, officeFuelAdvance: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
          </div>

          <CustomerOfferControl
            baseFare={Number(form.quotedFare) || Number(form.agreedRate) || 0}
            includedKm={Number(form.includedKm) || 0}
            discountType={form.discountType || 'none'}
            discountValue={Number(form.discountValue) || 0}
            discountKm={Number(form.discountKm) || 0}
            suggestedOffer={findLastCustomerOffer(
              trips.filter((t) => t.id !== form.id),
              form.phone,
              form.customerName
            )}
            onChange={(calc) => {
              setForm((prev) => ({
                ...prev,
                quotedFare: calc.quotedFare,
                agreedRate: calc.finalFare,
                discountType: calc.discountType,
                discountValue: calc.discountValue,
                discountKm: calc.discountKm,
                discountAmount: calc.discountAmount,
                discountLabel: calc.discountLabel
              }));
            }}
          />

          {form.driverCloseLocked && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-amber-900">
                Driver Close Link is locked (submitted).
              </span>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    driverCloseLocked: false,
                    manifestStatus: 'On Trip',
                    closedBy: ''
                  })
                }
                className="min-h-[34px] px-2.5 py-1 bg-white border border-amber-300 text-amber-900 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Unlock className="w-3 h-3" />
                <span>Reopen Link</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-100">
            <input
              type="text"
              value={form.driverName || ''}
              onChange={(e) => setForm({ ...form, driverName: e.target.value })}
              placeholder="Driver Name"
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
            />
            <input
              type="tel"
              value={form.driverPhone || ''}
              onChange={(e) => setForm({ ...form, driverPhone: e.target.value })}
              placeholder="Driver Phone"
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
            />
            <input
              type="text"
              value={form.vehicleNumber || ''}
              onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
              onBlur={(e) =>
                setForm({
                  ...form,
                  vehicleNumber: formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase()
                })
              }
              placeholder="Plate No."
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono uppercase"
            />
          </div>

          <textarea
            rows={3}
            value={form.notes || ''}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Trip notes or itinerary stops (one per line)..."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs resize-y"
          />

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onDelete(form.id)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-bold flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
