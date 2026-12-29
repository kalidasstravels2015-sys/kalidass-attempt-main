import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Phone,
  Lock,
  AlertCircle,
  Loader2,
  Car,
  MapPin,
  Gauge,
  Send
} from 'lucide-react';
import { formatShortDate } from '../../utils/adminBookingHelper.js';

function sanitizeNumericText(raw, maxLen = 6) {
  return String(raw ?? '').replace(/[^\d]/g, '').slice(0, maxLen);
}

export default function DriverCloseTrip() {
  const [tripId, setTripId] = useState('');
  const [token, setToken] = useState('');
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [startKm, setStartKm] = useState('');
  const [closeKm, setCloseKm] = useState('');
  const [startDateTime, setStartDateTime] = useState('');
  const [closeDateTime, setCloseDateTime] = useState('');
  const [tollCharges, setTollCharges] = useState('');
  const [permitCharges, setPermitCharges] = useState('');
  const [parkingCharges, setParkingCharges] = useState('');
  const [extraChargesNote, setExtraChargesNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedNow, setSubmittedNow] = useState(false);
  const [editingAgain, setEditingAgain] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idParam = String(params.get('id') || '').trim();
    const kParam = String(params.get('k') || '').trim();
    setTripId(idParam);
    setToken(kParam);

    if (!idParam || !kParam) {
      setLoadError('Link is incomplete. Ask Dispatch for a fresh link.');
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
          setLoadError(data?.error || 'Could not load trip. Contact Dispatch.');
          return;
        }
        const t = data.trip;
        setTrip(t);
        setStartKm(t.startKm > 0 ? String(t.startKm) : '');
        setCloseKm(t.closeKm > 0 ? String(t.closeKm) : '');
        setStartDateTime(
          t.startDateTime ||
            [t.pickupDate ? formatShortDate(t.pickupDate) : '', t.pickupTime || '']
              .filter(Boolean)
              .join(', ')
        );
        setCloseDateTime(t.closeDateTime || '');
        setTollCharges(t.tollCharges > 0 ? String(t.tollCharges) : '');
        setPermitCharges(t.permitCharges > 0 ? String(t.permitCharges) : '');
        setParkingCharges(t.parkingCharges > 0 ? String(t.parkingCharges) : '');
        setExtraChargesNote(t.extraChargesNote || '');
        if (t.driverReadingSubmitted) {
          setSubmittedNow(true);
        }
      } catch (_) {
        if (!cancelled) {
          setLoadError('Network error. Check internet and refresh.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const startKmNum = Number(startKm) || 0;
  const closeKmNum = Number(closeKm) || 0;
  const totalKm = closeKmNum > startKmNum ? closeKmNum - startKmNum : 0;

  const isClosedByOffice = Boolean(
    trip && (trip.driverCloseLocked || String(trip.manifestStatus || '').toLowerCase() === 'completed')
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || isClosedByOffice) return;
    setSubmitError('');

    if (startKmNum > 0 && closeKmNum > 0 && closeKmNum < startKmNum) {
      setSubmitError('Close Km must be greater than Start Km.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/driver-close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: tripId,
          k: token,
          startKm: startKmNum,
          closeKm: closeKmNum,
          startDateTime: startDateTime.trim(),
          closeDateTime: closeDateTime.trim(),
          tollCharges: Number(tollCharges) || 0,
          permitCharges: Number(permitCharges) || 0,
          parkingCharges: Number(parkingCharges) || 0,
          extraChargesNote: extraChargesNote.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data?.trip) {
        setTrip(data.trip);
        return;
      }
      if (!res.ok || !data?.ok || !data?.trip) {
        setSubmitError(data?.error || 'Could not send reading. Please try again.');
        return;
      }
      setTrip(data.trip);
      setSubmittedNow(true);
      setEditingAgain(false);
    } catch (_) {
      setSubmitError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const routeText =
    trip && (trip.pickupLocation || trip.dropLocation)
      ? `${trip.pickupLocation || 'Chennai'} → ${trip.dropLocation || trip.route || 'Destination'}`
      : trip?.route || '';

  const showReceiptCard = isClosedByOffice || (submittedNow && !editingAgain);

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between bg-slate-100 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white px-4 py-3 shadow-sm">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold tracking-wide uppercase">Kalidass Travels</p>
            <p className="text-[11px] text-slate-400">Driver Reading Submit / மீட்டர் பதிவு</p>
          </div>
          <a
            href="tel:+918939539211"
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Office</span>
          </a>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto px-4 py-4 flex-1 space-y-3.5 pb-safe">
        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Loading trip...</p>
          </div>
        )}

        {!loading && loadError && (
          <div
            role="status"
            aria-live="polite"
            className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3"
          >
            <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
            <h1 className="text-base font-extrabold text-slate-900">Link Unavailable</h1>
            <p className="text-sm text-slate-600">{loadError}</p>
            <a
              href="tel:+918939539211"
              className="min-h-[48px] px-5 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <Phone className="w-4 h-4" />
              <span>Call Office (+91 89395 39211)</span>
            </a>
          </div>
        )}

        {!loading && !loadError && trip && (
          <>
            {/* Compact Trip Header */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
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
                    isClosedByOffice
                      ? 'bg-emerald-100 text-emerald-800'
                      : submittedNow
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {isClosedByOffice ? 'Closed' : submittedNow ? 'Sent to Office' : 'Active Trip'}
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

            {/* Submitted / Closed Summary Card */}
            {showReceiptCard ? (
              <section
                role="status"
                aria-live="polite"
                className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      {isClosedByOffice ? 'Trip Closed by Office' : 'Reading Sent to Office'}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {isClosedByOffice
                        ? 'Office has finalized this trip.'
                        : 'Also send Start & Close ODO photos + slips on WhatsApp.'}
                    </p>
                  </div>
                </div>

                <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-1.5 text-xs">
                  {Number(trip.startKm) > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Start Km</span>
                      <span className="font-mono font-bold text-white">
                        {Number(trip.startKm).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {Number(trip.closeKm) > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Close Km</span>
                      <span className="font-mono font-bold text-white">
                        {Number(trip.closeKm).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {Number(trip.totalKm) > 0 && (
                    <div className="flex justify-between font-bold text-emerald-300 border-t border-slate-700 pt-1.5">
                      <span>Total Run</span>
                      <span className="font-mono">{Number(trip.totalKm).toLocaleString('en-IN')} km</span>
                    </div>
                  )}
                  {trip.startDateTime && (
                    <div className="flex justify-between text-slate-300 pt-1">
                      <span>Start Time</span>
                      <span>{trip.startDateTime}</span>
                    </div>
                  )}
                  {trip.closeDateTime && (
                    <div className="flex justify-between text-slate-300">
                      <span>Close Time</span>
                      <span>{trip.closeDateTime}</span>
                    </div>
                  )}
                  {Number(trip.tollCharges) > 0 && (
                    <div className="flex justify-between text-slate-300 pt-1 border-t border-slate-800">
                      <span>Toll</span>
                      <span className="font-mono">₹{Number(trip.tollCharges).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {Number(trip.permitCharges) > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Permit</span>
                      <span className="font-mono">₹{Number(trip.permitCharges).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {Number(trip.parkingCharges) > 0 && (
                    <div className="flex justify-between text-slate-300">
                      <span>Parking</span>
                      <span className="font-mono">₹{Number(trip.parkingCharges).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                </div>

                {!isClosedByOffice ? (
                  <button
                    type="button"
                    onClick={() => setEditingAgain(true)}
                    className="w-full min-h-[46px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-bold"
                  >
                    Edit / Update Reading
                  </button>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Need a change? Call Office on +91 89395 39211.</span>
                  </div>
                )}
              </section>
            ) : (
              /* Dead-Simple 1-Screen Driver Reading Submit Form (English + Tamil) */
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-slate-700" />
                      <h2 className="text-sm font-extrabold text-slate-900">
                        Odometer &amp; Time / மீட்டர் &amp; நேரம்
                      </h2>
                    </div>
                    {totalKm > 0 && (
                      <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {totalKm.toLocaleString('en-IN')} km
                      </span>
                    )}
                  </div>

                  {/* Separate Line Inputs */}
                  <div>
                    <label htmlFor="dc-start-km" className="block text-xs font-bold text-slate-700 mb-1">
                      Start Km / ஆரம்ப கி.மீ
                    </label>
                    <input
                      id="dc-start-km"
                      name="startKm"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      placeholder="e.g. 377299"
                      value={startKm}
                      onChange={(e) => setStartKm(sanitizeNumericText(e.target.value, 7))}
                      className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="dc-close-km" className="block text-xs font-bold text-slate-700 mb-1">
                      Close Km / முடிவு கி.மீ
                    </label>
                    <input
                      id="dc-close-km"
                      name="closeKm"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      enterKeyHint="next"
                      placeholder="e.g. 378331"
                      value={closeKm}
                      onChange={(e) => setCloseKm(sanitizeNumericText(e.target.value, 7))}
                      className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="dc-start-time" className="block text-xs font-bold text-slate-700 mb-1">
                      Start Time / ஆரம்ப நேரம்
                    </label>
                    <input
                      id="dc-start-time"
                      name="startDateTime"
                      type="text"
                      enterKeyHint="next"
                      placeholder="e.g. 26 Dec, 05:30 AM"
                      value={startDateTime}
                      onChange={(e) => setStartDateTime(e.target.value)}
                      className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="dc-close-time" className="block text-xs font-bold text-slate-700 mb-1">
                      Close Time / முடிவு நேரம்
                    </label>
                    <input
                      id="dc-close-time"
                      name="closeDateTime"
                      type="text"
                      enterKeyHint="next"
                      placeholder="e.g. 28 Dec, 05:30 PM"
                      value={closeDateTime}
                      onChange={(e) => setCloseDateTime(e.target.value)}
                      className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base text-slate-900"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div>
                      <label htmlFor="dc-toll" className="block text-xs font-bold text-slate-700 mb-1">
                        Toll (₹) / டோல்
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
                      <label htmlFor="dc-permit" className="block text-xs font-bold text-slate-700 mb-1">
                        Permit (₹) / பெர்மிட்
                      </label>
                      <input
                        id="dc-permit"
                        name="permitCharges"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="next"
                        placeholder="0"
                        value={permitCharges}
                        onChange={(e) => setPermitCharges(sanitizeNumericText(e.target.value))}
                        className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label htmlFor="dc-parking" className="block text-xs font-bold text-slate-700 mb-1">
                        Parking (₹) / பார்க்கிங்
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
                      <label htmlFor="dc-note" className="block text-xs font-bold text-slate-700 mb-1">
                        Note (Optional) / குறிப்பு
                      </label>
                      <input
                        id="dc-note"
                        name="extraChargesNote"
                        type="text"
                        maxLength={240}
                        enterKeyHint="done"
                        placeholder="e.g. temple parking, waiting"
                        value={extraChargesNote}
                        onChange={(e) => setExtraChargesNote(e.target.value)}
                        className="w-full min-h-[48px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-base text-slate-900"
                      />
                    </div>
                  </div>
                </section>

                <p className="text-xs text-slate-600 text-center px-2">
                  Send Start &amp; Close ODO photos + slips on WhatsApp to Office (+91 89395 39211).
                </p>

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
                      <span>Sending to Office...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send to Office / அலுவலகத்திற்கு அனுப்புக</span>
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
    </div>
  );
}
