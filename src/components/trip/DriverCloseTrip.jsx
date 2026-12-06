import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  QrCode,
  Phone,
  Lock,
  AlertCircle,
  Loader2,
  X,
  Car,
  MapPin,
  Receipt,
  Wallet
} from 'lucide-react';
import { computeTripClosingMath } from '../admin/dispatch/dispatchStore.js';
import { formatShortDate } from '../../utils/adminBookingHelper.js';

function sanitizeNumericText(raw) {
  return String(raw ?? '').replace(/[^\d]/g, '').slice(0, 6);
}

export default function DriverCloseTrip() {
  const [tripId, setTripId] = useState('');
  const [token, setToken] = useState('');
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [tollCharges, setTollCharges] = useState('');
  const [parkingCharges, setParkingCharges] = useState('');
  const [otherExtras, setOtherExtras] = useState('');
  const [customerFuelAdvance, setCustomerFuelAdvance] = useState('');
  const [extraChargesNote, setExtraChargesNote] = useState('');
  const [paymentCollector, setPaymentCollector] = useState('Driver');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [resolvedQrUrl, setResolvedQrUrl] = useState('');

  const qrDialogRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idParam = String(params.get('id') || '').trim();
    const kParam = String(params.get('k') || '').trim();
    setTripId(idParam);
    setToken(kParam);

    if (!idParam || !kParam) {
      setLoadError('This close link is incomplete. Ask Dispatch to send a fresh link.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/driver-close?id=${encodeURIComponent(idParam)}&k=${encodeURIComponent(kParam)}`
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data?.ok || !data?.trip) {
          setLoadError(data?.error || 'Could not load trip details. Contact Dispatch.');
          return;
        }
        const t = data.trip;
        setTrip(t);
        setTollCharges(t.tollCharges > 0 ? String(t.tollCharges) : '');
        setParkingCharges(t.parkingCharges > 0 ? String(t.parkingCharges) : '');
        setOtherExtras(t.otherExtras > 0 ? String(t.otherExtras) : '');
        setCustomerFuelAdvance(t.customerFuelAdvance > 0 ? String(t.customerFuelAdvance) : '');
        setExtraChargesNote(t.extraChargesNote || '');
        setPaymentCollector(t.paymentCollector === 'Office' ? 'Office' : 'Driver');

        if (t.officeQrUrl) {
          setResolvedQrUrl(t.officeQrUrl);
        } else {
          // Optional static fallback if /images/office-qr.png is placed in public/images/
          const probe = new Image();
          probe.onload = () => {
            if (!cancelled) setResolvedQrUrl('/images/office-qr.png');
          };
          probe.src = '/images/office-qr.png';
        }
      } catch (_) {
        if (!cancelled) {
          setLoadError('Network error while loading trip. Check internet and refresh.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const math = computeTripClosingMath(trip || {}, {
    tollCharges: Number(tollCharges) || 0,
    parkingCharges: Number(parkingCharges) || 0,
    otherExtras: Number(otherExtras) || 0,
    customerFuelAdvance: Number(customerFuelAdvance) || 0,
    paymentCollector
  });

  const isLocked = Boolean(
    trip && (trip.driverCloseLocked || String(trip.manifestStatus || '').toLowerCase() === 'completed')
  );

  const openQrDialog = () => {
    if (!qrDialogRef.current) return;
    if (!qrDialogRef.current.open) {
      qrDialogRef.current.showModal();
    }
  };

  const closeQrDialog = () => {
    if (qrDialogRef.current?.open) {
      qrDialogRef.current.close();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || isLocked) return;
    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/driver-close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: tripId,
          k: token,
          tollCharges: Number(tollCharges) || 0,
          parkingCharges: Number(parkingCharges) || 0,
          otherExtras: Number(otherExtras) || 0,
          customerFuelAdvance: Number(customerFuelAdvance) || 0,
          extraChargesNote: extraChargesNote.trim(),
          paymentCollector
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data?.trip) {
        setTrip(data.trip);
        return;
      }
      if (!res.ok || !data?.ok || !data?.trip) {
        setSubmitError(data?.error || 'Could not save trip closure. Please try again.');
        return;
      }
      setTrip(data.trip);
    } catch (_) {
      setSubmitError('Network error while closing trip. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const routeText =
    trip && (trip.pickupLocation || trip.dropLocation)
      ? `${trip.pickupLocation || 'Chennai'} -> ${trip.dropLocation || trip.route || 'Destination'}`
      : trip?.route || '';

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between bg-slate-100 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white px-4 py-3 shadow-sm">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold tracking-wide uppercase">Kalidass Travels</p>
            <p className="text-[11px] text-slate-400">Trip Close &amp; Customer Bill</p>
          </div>
          <a
            href="tel:+918939539211"
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Dispatch</span>
          </a>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto px-4 py-4 flex-1 space-y-4 pb-safe">
        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-xs">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Loading trip details...</p>
          </div>
        )}

        {!loading && loadError && (
          <div
            role="status"
            aria-live="polite"
            className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-xs"
          >
            <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
            <h1 className="text-base font-extrabold text-slate-900">Link Unavailable</h1>
            <p className="text-sm text-slate-600">{loadError}</p>
            <a
              href="tel:+918939539211"
              className="min-h-[48px] px-5 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <Phone className="w-4 h-4" />
              <span>Call Dispatch (+91 89395 39211)</span>
            </a>
          </div>
        )}

        {!loading && !loadError && trip && (
          <>
            {/* Trip Summary Header */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    #{trip.id}
                  </span>
                  <h1 className="text-base font-extrabold text-slate-900 mt-1 truncate">
                    {trip.customerName}
                  </h1>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                    isLocked
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-blue-50 text-blue-800'
                  }`}
                >
                  {isLocked ? 'Closed' : 'Active Trip'}
                </span>
              </div>

              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Car className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    {trip.vehicle}
                    {trip.vehicleNumber ? ` (${trip.vehicleNumber})` : ''}
                    {trip.pickupDate ? ` • ${formatShortDate(trip.pickupDate)}` : ''}
                  </span>
                </div>
                {routeText && (
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                    <span>{routeText}</span>
                  </div>
                )}
              </div>
            </section>

            {/* Locked Closed Receipt State */}
            {isLocked ? (
              <section
                role="status"
                aria-live="polite"
                className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Trip Closed &amp; Locked</h2>
                    <p className="text-xs text-slate-600">
                      Customer bill saved to Dispatch. This link is now locked.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-300 text-xs">
                    <span>Base Fare</span>
                    <span className="font-mono">₹{math.baseFare.toLocaleString('en-IN')}</span>
                  </div>
                  {math.tollCharges > 0 && (
                    <div className="flex justify-between text-slate-300 text-xs">
                      <span>Toll</span>
                      <span className="font-mono">+₹{math.tollCharges.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.parkingCharges > 0 && (
                    <div className="flex justify-between text-slate-300 text-xs">
                      <span>Parking</span>
                      <span className="font-mono">+₹{math.parkingCharges.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.otherExtras > 0 && (
                    <div className="flex justify-between text-slate-300 text-xs">
                      <span>Extra Km / Permit / Other</span>
                      <span className="font-mono">+₹{math.otherExtras.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold border-t border-slate-700 pt-2 text-xs">
                    <span>Total Customer Bill</span>
                    <span className="font-mono">₹{math.grossCustomerBill.toLocaleString('en-IN')}</span>
                  </div>
                  {math.bookingAdvance > 0 && (
                    <div className="flex justify-between text-emerald-300 text-xs">
                      <span>Less Booking Advance</span>
                      <span className="font-mono">-₹{math.bookingAdvance.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {math.customerFuelAdvance > 0 && (
                    <div className="flex justify-between text-emerald-300 text-xs">
                      <span>Less Customer Fuel / Cash Paid</span>
                      <span className="font-mono">-₹{math.customerFuelAdvance.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center border-t border-slate-700 pt-2.5">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-300">
                      Balance Collected ({math.collector === 'Office' ? 'Office QR' : 'Driver Cash/UPI'})
                    </span>
                    <strong className="font-mono text-lg text-white">
                      ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>

                {trip.extraChargesNote && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <strong>Note:</strong> {trip.extraChargesNote}
                  </p>
                )}

                <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Need a correction? Call Dispatch on +91 89395 39211.</span>
                </div>
              </section>
            ) : (
              /* Active Driver Close Form */
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Step 1: Extras & Customer Fuel */}
                <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-slate-700" />
                    <h2 className="text-sm font-extrabold text-slate-900">1. Trip Extras &amp; Customer Fuel</h2>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="dc-toll" className="block text-xs font-bold text-slate-700 mb-1">
                        Toll (₹)
                      </label>
                      <input
                        id="dc-toll"
                        name="tollCharges"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={tollCharges}
                        onChange={(e) => setTollCharges(sanitizeNumericText(e.target.value))}
                        className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="dc-parking" className="block text-xs font-bold text-slate-700 mb-1">
                        Parking (₹)
                      </label>
                      <input
                        id="dc-parking"
                        name="parkingCharges"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={parkingCharges}
                        onChange={(e) => setParkingCharges(sanitizeNumericText(e.target.value))}
                        className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="dc-other" className="block text-xs font-bold text-slate-700 mb-1">
                        Other / Km (₹)
                      </label>
                      <input
                        id="dc-other"
                        name="otherExtras"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={otherExtras}
                        onChange={(e) => setOtherExtras(sanitizeNumericText(e.target.value))}
                        className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="dc-cust-fuel" className="block text-xs font-bold text-slate-700 mb-1">
                      Customer Paid Fuel / Cash on Trip (₹)
                    </label>
                    <input
                      id="dc-cust-fuel"
                      name="customerFuelAdvance"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      placeholder="0"
                      aria-describedby="dc-cust-fuel-help"
                      value={customerFuelAdvance}
                      onChange={(e) => setCustomerFuelAdvance(sanitizeNumericText(e.target.value))}
                      className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                    />
                    <p id="dc-cust-fuel-help" className="text-[11px] text-slate-500 mt-1">
                      Enter only diesel/petrol cash given by the customer during the trip (deducted from customer balance).
                    </p>
                  </div>

                  <div>
                    <label htmlFor="dc-note" className="block text-xs font-bold text-slate-700 mb-1">
                      Note (Optional)
                    </label>
                    <input
                      id="dc-note"
                      name="extraChargesNote"
                      type="text"
                      maxLength={240}
                      enterKeyHint="done"
                      placeholder="e.g. 20 extra km, temple parking, state permit"
                      value={extraChargesNote}
                      onChange={(e) => setExtraChargesNote(e.target.value)}
                      className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base text-slate-900"
                    />
                  </div>
                </section>

                {/* Step 2: Live Customer Final Bill */}
                <section className="bg-slate-900 text-white rounded-2xl p-4 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      2. Customer Final Bill
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">#{trip.id}</span>
                  </div>

                  <div className="space-y-1.5 text-xs pt-1">
                    <div className="flex justify-between text-slate-300">
                      <span>Base Fare</span>
                      <span className="font-mono font-semibold">₹{math.baseFare.toLocaleString('en-IN')}</span>
                    </div>
                    {math.tollCharges > 0 && (
                      <div className="flex justify-between text-slate-300">
                        <span>Toll</span>
                        <span className="font-mono">+₹{math.tollCharges.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {math.parkingCharges > 0 && (
                      <div className="flex justify-between text-slate-300">
                        <span>Parking</span>
                        <span className="font-mono">+₹{math.parkingCharges.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {math.otherExtras > 0 && (
                      <div className="flex justify-between text-slate-300">
                        <span>Extra Km / Permit / Other</span>
                        <span className="font-mono">+₹{math.otherExtras.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-white border-t border-slate-700 pt-1.5">
                      <span>Total Bill</span>
                      <span className="font-mono">₹{math.grossCustomerBill.toLocaleString('en-IN')}</span>
                    </div>
                    {math.bookingAdvance > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Less Booking Advance</span>
                        <span className="font-mono">-₹{math.bookingAdvance.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {math.customerFuelAdvance > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Less Customer Fuel / Cash Paid</span>
                        <span className="font-mono">-₹{math.customerFuelAdvance.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-700 pt-3 mt-2 flex items-center justify-between">
                    <div>
                      <span className="block text-[11px] uppercase font-bold tracking-wide text-slate-300">
                        Balance to Collect
                      </span>
                      <span className="text-[11px] text-slate-400">Show this bill to customer</span>
                    </div>
                    <strong className="font-mono text-2xl font-extrabold text-white">
                      ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
                    </strong>
                  </div>
                </section>

                {/* Step 3: Collect Payment */}
                <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
                  <fieldset className="space-y-2.5">
                    <legend className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-1">
                      <Wallet className="w-4 h-4 text-slate-700" />
                      <span>3. How Did Customer Pay?</span>
                    </legend>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label
                        htmlFor="pay-driver"
                        className={`min-h-[52px] px-3.5 py-3 rounded-xl border-2 flex items-center gap-2.5 cursor-pointer transition ${
                          paymentCollector === 'Driver'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-800 border-slate-200'
                        }`}
                      >
                        <input
                          id="pay-driver"
                          type="radio"
                          name="paymentCollector"
                          value="Driver"
                          checked={paymentCollector === 'Driver'}
                          onChange={() => setPaymentCollector('Driver')}
                          className="w-4 h-4 accent-blue-600"
                        />
                        <span className="text-xs font-bold">Driver Collected (Cash / UPI)</span>
                      </label>

                      <label
                        htmlFor="pay-office"
                        className={`min-h-[52px] px-3.5 py-3 rounded-xl border-2 flex items-center gap-2.5 cursor-pointer transition ${
                          paymentCollector === 'Office'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-800 border-slate-200'
                        }`}
                      >
                        <input
                          id="pay-office"
                          type="radio"
                          name="paymentCollector"
                          value="Office"
                          checked={paymentCollector === 'Office'}
                          onChange={() => setPaymentCollector('Office')}
                          className="w-4 h-4 accent-blue-600"
                        />
                        <span className="text-xs font-bold">Customer Paid Office QR</span>
                      </label>
                    </div>
                  </fieldset>

                  {resolvedQrUrl && (
                    <button
                      type="button"
                      onClick={openQrDialog}
                      className="w-full min-h-[48px] px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Show Kalidass Office QR to Customer</span>
                    </button>
                  )}
                </section>

                {submitError && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[54px] px-5 py-3 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Closing Trip...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        Close Trip &amp; Confirm Payment (₹{math.customerBalanceToCollect.toLocaleString('en-IN')})
                      </span>
                    </>
                  )}
                </button>
              </form>
            )}
          </>
        )}
      </main>

      <footer className="py-4 text-center text-[11px] text-slate-500">
        Kalidass Travels, Chennai • +91 89395 39211
      </footer>

      {/* Native <dialog> for Office Payment QR Image (Zero Raw UPI Text) */}
      <dialog
        ref={qrDialogRef}
        aria-labelledby="office-qr-dialog-title"
        className="p-0 m-auto rounded-3xl bg-white text-slate-900 border border-slate-200 shadow-2xl max-w-sm w-[calc(100%-2rem)]"
        onClick={(e) => {
          if (e.target === qrDialogRef.current) closeQrDialog();
        }}
      >
        <div className="p-5 space-y-4 text-center">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h1 id="office-qr-dialog-title" className="text-base font-extrabold text-slate-900">
              Kalidass Travels Official QR
            </h1>
            <button
              type="button"
              onClick={closeQrDialog}
              className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center"
              aria-label="Close QR dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl py-3 px-4">
            <span className="block text-[11px] uppercase tracking-wider text-slate-300 font-bold">
              Amount to Pay
            </span>
            <strong className="font-mono text-2xl font-extrabold">
              ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
            </strong>
          </div>

          {resolvedQrUrl && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center justify-center">
              <img
                src={resolvedQrUrl}
                alt="Kalidass Travels Official Payment QR Scanner"
                className="w-full max-w-[260px] h-auto rounded-xl object-contain"
              />
            </div>
          )}

          <p className="text-xs text-slate-600">
            Scan the official QR scanner above using any UPI app.
          </p>

          <button
            type="button"
            onClick={() => {
              setPaymentCollector('Office');
              closeQrDialog();
            }}
            className="w-full min-h-[48px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-extrabold"
          >
            Customer Paid via Office QR ✓
          </button>
        </div>
      </dialog>
    </div>
  );
}
