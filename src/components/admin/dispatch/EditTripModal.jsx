import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Trash2, Unlock, MapPin } from 'lucide-react';
import { formatIndianPlateNumber } from '../../../data/chennaiFleetStandards.js';
import {
  normalizeManifestStatus,
  normalizePhoneNumber,
  computeTripDays,
  parseTripPickupTimestampIST,
  findLastCustomerOffer
} from '../../../utils/adminBookingHelper.js';
import {
  TRIP_CATEGORY,
  TRIP_CATEGORY_OPTIONS,
  LOCAL_PACKAGE_PRESETS,
  normalizeTripCategory,
  formatLocalPackageLabel,
  extractCleanLocationAndMap,
  buildCanonicalRouteString
} from '../../../utils/tripSchema.js';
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
    const detectedCategory = normalizeTripCategory(trip.tripCategory, trip) || TRIP_CATEGORY.OUTSTATION_ROUND;
    const { text: cleanPickup, mapUrl } = extractCleanLocationAndMap(trip.pickupLocation, trip.pickupMapUrl);
    setForm({
      ...trip,
      tripCategory: detectedCategory,
      pickupLocation: cleanPickup || trip.pickupLocation || '',
      pickupMapUrl: mapUrl || trip.pickupMapUrl || '',
      includedHrs: Number(trip.includedHrs) || 0,
      extraHrRate: Number(trip.extraHrRate) || 0,
      packageLabel: formatLocalPackageLabel(trip) || trip.packageLabel || '',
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
      paymentCollector: m.collector,
      customerFuelAdvance: m.customerFuelAdvance,
      officeFuelAdvance: m.officeFuelAdvance
    });
  }, [trip]);

  useEffect(() => {
    if (!form) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [form, onClose]);

  if (!form) return null;

  const isLocal = normalizeTripCategory(form.tripCategory, form) === TRIP_CATEGORY.LOCAL_PACKAGE;
  const isAirport = normalizeTripCategory(form.tripCategory, form) === TRIP_CATEGORY.AIRPORT_TRANSFER;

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
      {
        tollCharges,
        parkingCharges,
        otherExtras,
        customerFuelAdvance,
        officeFuelAdvance,
        paymentCollector: form.paymentCollector
      }
    );
    const days =
      !isLocal && form.returnDate && form.pickupDate
        ? computeTripDays(form.pickupDate, form.returnDate)
        : isLocal
        ? 1
        : Number(form.days) || 1;
    const { text: cleanPickup, mapUrl: extractedMap } = extractCleanLocationAndMap(
      form.pickupLocation,
      form.pickupMapUrl
    );
    const pickupLoc = cleanPickup || String(form.pickupLocation || '').trim();
    const finalMapUrl = extractedMap || String(form.pickupMapUrl || '').trim();
    const dropLoc = isLocal ? '' : String(form.dropLocation || '').trim();
    const hrsNum = Number(form.includedHrs) || 0;
    const kmNum = Number(form.includedKm) || 0;
    const finalPkgLabel = isLocal
      ? formatLocalPackageLabel({ includedHrs: hrsNum, includedKm: kmNum, packageLabel: form.packageLabel })
      : String(form.packageLabel || '').trim();
    const pickupMs = parseTripPickupTimestampIST(form.pickupDate, form.pickupTime);
    const isPastPickup = pickupMs !== null && Date.now() >= pickupMs;
    const prevStatus = normalizeManifestStatus(trip?.manifestStatus);
    const movedBackToConfirmed = status === 'Confirmed' && (prevStatus === 'On Trip' || isPastPickup);
    const nextDisableAutoStart =
      status === 'Confirmed' ? (isPastPickup || movedBackToConfirmed ? true : false) : false;

    const updatedTrip = {
      ...form,
      tripCategory: form.tripCategory || TRIP_CATEGORY.OUTSTATION_ROUND,
      manifestStatus: status,
      disableAutoStart: nextDisableAutoStart,
      ...(status === 'Confirmed' && prevStatus === 'On Trip' ? { startedAt: '' } : {}),
      customerName: String(form.customerName || '').trim() || 'Customer',
      phone: normalizePhoneNumber(form.phone) || String(form.phone || '').trim(),
      pickupLocation: pickupLoc,
      pickupMapUrl: finalMapUrl,
      dropLocation: dropLoc,
      days,
      vehicleNumber: formatIndianPlateNumber(form.vehicleNumber || '') || String(form.vehicleNumber || '').toUpperCase(),
      agreedRate: agreed,
      quotedFare: Number(form.discountAmount) > 0 ? Number(form.quotedFare) || agreed + Number(form.discountAmount) : 0,
      discountType: Number(form.discountAmount) > 0 ? form.discountType || 'none' : 'none',
      discountValue: Number(form.discountAmount) > 0 ? Number(form.discountValue) || 0 : 0,
      discountKm: Number(form.discountAmount) > 0 ? Number(form.discountKm) || 0 : 0,
      discountAmount: Number(form.discountAmount) > 0 ? Number(form.discountAmount) || 0 : 0,
      discountLabel: Number(form.discountAmount) > 0 ? String(form.discountLabel || '').trim() : '',
      advance: adv,
      packageLabel: finalPkgLabel,
      includedHrs: hrsNum,
      includedKm: kmNum,
      extraKmRate: Number(form.extraKmRate) || 0,
      extraHrRate: Number(form.extraHrRate) || 0,
      tollPolicy: form.tollPolicy || 'Extra at Actuals',
      returnDate: isLocal ? '' : form.returnDate || '',
      tollCharges,
      parkingCharges,
      otherExtras,
      extraCharges: math.totalExtras,
      paymentCollector: math.collector,
      customerFuelAdvance,
      officeFuelAdvance,
      finalCollected: status === 'Completed' ? math.customerBalanceToCollect : form.finalCollected,
      balance: status === 'Completed' ? 0 : math.customerBalanceToCollect,
      updatedAt: new Date().toISOString()
    };

    updatedTrip.route = buildCanonicalRouteString(updatedTrip);
    onSave(updatedTrip);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-safe max-w-xl w-full shadow-2xl space-y-3.5 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 dark:bg-[#3C4043] rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2E3134] pb-2.5">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-[#E3E3E3]">Edit Booking #{form.id}</h3>
            <p className="text-[11px] text-slate-500 dark:text-[#9AA0A6]">Update trip details, fare, fuel advances, or driver.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Stage</label>
              <select
                value={normalizeManifestStatus(form.manifestStatus)}
                onChange={(e) => setForm({ ...form, manifestStatus: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold"
              >
                <option value="Quotation">1. Quotation</option>
                <option value="Confirmed">2. Confirmed</option>
                <option value="On Trip">3. On Trip</option>
                <option value="Completed">4. Pay &amp; Review</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Trip Type</label>
              <select
                value={form.tripCategory || TRIP_CATEGORY.OUTSTATION_ROUND}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setForm({
                    ...form,
                    tripCategory: nextCat,
                    ...(nextCat === TRIP_CATEGORY.LOCAL_PACKAGE ? { dropLocation: '', returnDate: '' } : {})
                  });
                }}
                className="w-full min-h-[44px] px-3 py-2 bg-blue-50/70 dark:bg-[#0842A0]/30 border border-blue-200 dark:border-[#A8C7FA]/30 rounded-xl text-xs font-bold text-blue-950 dark:text-[#D3E3FD]"
              >
                {TRIP_CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Vehicle</label>
              <input
                type="text"
                value={form.vehicle || ''}
                onChange={(e) => setForm({ ...form, vehicle: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Customer Name</label>
              <input
                type="text"
                value={form.customerName || ''}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Customer Phone</label>
              <input
                type="tel"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup Date</label>
              <input
                type="date"
                value={form.pickupDate || ''}
                onChange={(e) => setForm({ ...form, pickupDate: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup Time</label>
              <input
                type="text"
                value={form.pickupTime || ''}
                onChange={(e) => setForm({ ...form, pickupTime: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
              />
            </div>

            {!isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Return Date (if multi-day)</label>
                <input
                  type="date"
                  value={form.returnDate || ''}
                  onChange={(e) => setForm({ ...form, returnDate: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                />
              </div>
            )}
            <div className={isLocal ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Toll Policy</label>
              <select
                value={form.tollPolicy || 'Extra at Actuals'}
                onChange={(e) => setForm({ ...form, tollPolicy: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-medium text-slate-800 dark:text-[#E3E3E3]"
              >
                <option value="Extra at Actuals">Toll &amp; Parking Extra</option>
                <option value="Toll Included, Parking Extra">Toll Included, Parking Extra</option>
                <option value="All-Inclusive">All-Inclusive</option>
              </select>
            </div>

            {isLocal && (
              <div className="sm:col-span-2 bg-blue-50/60 dark:bg-[#0842A0]/30 border border-blue-200 dark:border-[#A8C7FA]/30 rounded-xl p-2 flex flex-wrap gap-1.5">
                {LOCAL_PACKAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        includedHrs: preset.hrs,
                        includedKm: preset.km,
                        packageLabel: preset.label
                      })
                    }
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                      Number(form.includedHrs) === preset.hrs && Number(form.includedKm) === preset.km
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}

            {isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Included Hrs</label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 5"
                  value={form.includedHrs || ''}
                  onChange={(e) => setForm({ ...form, includedHrs: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
                />
              </div>
            )}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Included KM</label>
              <input
                type="number"
                min="0"
                placeholder={isLocal ? 'e.g. 50' : 'e.g. 390'}
                value={form.includedKm || ''}
                onChange={(e) => setForm({ ...form, includedKm: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Extra KM (₹/km)</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 15"
                value={form.extraKmRate || ''}
                onChange={(e) => setForm({ ...form, extraKmRate: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
              />
            </div>
            {isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Extra Hr (₹/hr)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 150"
                  value={form.extraHrRate || ''}
                  onChange={(e) => setForm({ ...form, extraHrRate: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
                />
              </div>
            )}

            <div className={isLocal ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Pickup Location</label>
              <input
                type="text"
                value={form.pickupLocation || ''}
                onChange={(e) => {
                  const { text: cleanLoc, mapUrl, hasExplicitMap } = extractCleanLocationAndMap(e.target.value, '');
                  if (hasExplicitMap && mapUrl) {
                    setForm({ ...form, pickupLocation: cleanLoc || 'Google Maps Pin', pickupMapUrl: mapUrl });
                  } else {
                    setForm({ ...form, pickupLocation: e.target.value });
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
              />
              {form.pickupMapUrl && (
                <div className="mt-1 flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800/60 text-[10px] text-emerald-800 dark:text-emerald-200">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{form.pickupMapUrl}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, pickupMapUrl: '' })}
                    className="font-bold shrink-0"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            {!isLocal && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Destination</label>
                <input
                  type="text"
                  value={form.dropLocation || ''}
                  onChange={(e) => setForm({ ...form, dropLocation: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                />
              </div>
            )}
            {isAirport && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Terminal</label>
                  <input
                    type="text"
                    value={form.terminal || ''}
                    onChange={(e) => setForm({ ...form, terminal: e.target.value })}
                    placeholder="T1 Domestic / T2 Intl"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Flight Number</label>
                  <input
                    type="text"
                    value={form.flightNumber || ''}
                    onChange={(e) => setForm({ ...form, flightNumber: e.target.value.toUpperCase() })}
                    placeholder="6E 512"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono uppercase"
                  />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Fare (₹)</label>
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
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Advance (₹)</label>
              <input
                type="number"
                value={form.advance ?? ''}
                onChange={(e) => setForm({ ...form, advance: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Cust Fuel Paid (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.customerFuelAdvance ?? ''}
                onChange={(e) => setForm({ ...form, customerFuelAdvance: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Office Fuel Adv (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.officeFuelAdvance ?? ''}
                onChange={(e) => setForm({ ...form, officeFuelAdvance: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-slate-100 dark:border-[#2E3134]">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Toll (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.tollCharges ?? ''}
                onChange={(e) => setForm({ ...form, tollCharges: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Parking (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.parkingCharges ?? ''}
                onChange={(e) => setForm({ ...form, parkingCharges: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Other / Extra (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.otherExtras ?? ''}
                onChange={(e) => setForm({ ...form, otherExtras: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Collected By</label>
              <select
                value={form.paymentCollector || 'Driver'}
                onChange={(e) => setForm({ ...form, paymentCollector: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3]"
              >
                <option value="Driver">Driver</option>
                <option value="Office">Office QR</option>
              </select>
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
            <div className="bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/60 rounded-xl p-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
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
                className="min-h-[34px] px-2.5 py-1 bg-white dark:bg-[#1E1F20] border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Unlock className="w-3 h-3" />
                <span>Reopen Link</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-100 dark:border-[#2E3134]">
            <input
              type="text"
              value={form.driverName || ''}
              onChange={(e) => setForm({ ...form, driverName: e.target.value })}
              placeholder="Driver Name"
              className="min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
            />
            <input
              type="tel"
              value={form.driverPhone || ''}
              onChange={(e) => setForm({ ...form, driverPhone: e.target.value })}
              placeholder="Driver Phone"
              className="min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono"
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
              className="min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs font-mono uppercase"
            />
          </div>

          <textarea
            rows={3}
            value={form.notes || ''}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Trip notes or itinerary stops (one per line)..."
            className="w-full px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl text-xs resize-y"
          />

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#2E3134]">
            <button
              type="button"
              onClick={() => onDelete(form.id)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/45 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#C4C7C5]"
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
