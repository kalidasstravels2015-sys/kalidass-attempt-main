import React, { useState, useEffect } from 'react';
import { Car, CheckCircle2, ClipboardPaste, AlertCircle, Calendar, MapPin } from 'lucide-react';
import {
  ALL_STANDARDIZED_MODELS,
  formatIndianPlateNumber
} from '../../data/chennaiFleetStandards.js';
import { parseDriverPasteText } from '../../utils/fastDispatchHelpers.js';

export default function BrokerAssignTrip() {
  const [tripId, setTripId] = useState('');
  const [token, setToken] = useState('');
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [pasteBox, setPasteBox] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = String(params.get('id') || '').trim();
    const k = String(params.get('k') || '').trim();
    setTripId(id);
    setToken(k);

    if (!id || !k) {
      setError('Invalid or incomplete car allotment link. Please request a fresh link from Dispatch Controller.');
      setLoading(false);
      return;
    }

    fetch(`/api/broker-assign?id=${encodeURIComponent(id)}&k=${encodeURIComponent(k)}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok || !data?.ok || !data?.trip) {
          setError(data?.error || 'Could not load trip details.');
          return;
        }
        setTrip(data.trip);
        setVehicleNumber(data.trip.vehicleNumber || '');
        setDriverName(data.trip.driverName || '');
        setDriverPhone(data.trip.driverPhone || '');
        setVehicleModel(data.trip.vehicle || '');
      })
      .catch(() => {
        setError('Network error. Please check internet connection and reload.');
      })
      .finally(() => setLoading(false));
  }, []);

  const applySmartPaste = (txt) => {
    setPasteBox(txt);
    const parsed = parseDriverPasteText(txt);
    if (parsed.plate) setVehicleNumber(parsed.plate);
    if (parsed.driverName) setDriverName(parsed.driverName);
    if (parsed.phone) setDriverPhone(parsed.phone);
    if (parsed.vehicle) setVehicleModel(parsed.vehicle);
  };

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) applySmartPaste(clip);
    } catch (_) {}
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const cleanPhone = driverPhone.replace(/\D/g, '').slice(-10);
    if (!driverName.trim() || cleanPhone.length < 10) {
      setError('Please enter Driver Name and a valid 10-digit Mobile Number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/broker-assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: tripId,
          k: token,
          vehicleNumber: formatIndianPlateNumber(vehicleNumber) || vehicleNumber.trim().toUpperCase(),
          driverName: driverName.trim(),
          driverPhone: cleanPhone,
          vehicleModel: vehicleModel.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not submit car details. Please retry.');
        return;
      }
      setTrip(data.trip);
      setSubmitted(true);
    } catch (_) {
      setError('Network error while submitting. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 max-w-md w-full text-center text-sm font-semibold text-slate-600 animate-pulse">
          Loading trip details…
        </div>
      </main>
    );
  }

  if (!trip) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 max-w-md w-full space-y-3 text-center">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-bold text-lg text-slate-900">Link Unavailable</h1>
          <p className="text-sm text-slate-600">{error || 'Invalid car allotment link.'}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] py-6 px-4 flex flex-col items-center">
      <div className="max-w-md w-full space-y-4">
        {/* Header */}
        <header className="bg-slate-900 text-white rounded-3xl p-5 space-y-2 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Kalidass Travels · Fleet Allotment
            </span>
            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-white/15">
              #{trip.id}
            </span>
          </div>
          <h1 className="font-bold text-lg leading-snug">{trip.route || 'Cab Duty'}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {trip.pickupDate}
              {trip.returnDate && trip.returnDate !== trip.pickupDate ? ` to ${trip.returnDate}` : ''} · {trip.pickupTime || 'ASAP'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Car className="w-3.5 h-3.5" />
              {trip.vehicle || 'Cab'}
            </span>
          </div>
          {trip.pickupLocation && (
            <p className="text-xs text-slate-300 inline-flex items-center gap-1 pt-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>Pickup: {trip.pickupLocation}</span>
            </p>
          )}
        </header>

        {submitted ? (
          <section className="bg-white rounded-3xl border border-emerald-200 p-6 text-center space-y-3 shadow-sm">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="font-bold text-lg text-slate-900">Car &amp; Driver Submitted</h2>
            <p className="text-sm text-slate-600">
              Dispatch Controller has received the allotment for <strong>#{trip.id}</strong>.
            </p>
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 text-left text-xs space-y-1">
              <div>
                <span className="text-slate-500">Vehicle:</span>{' '}
                <strong className="font-mono text-slate-900">
                  {trip.vehicleNumber || '—'} {trip.vehicle ? `(${trip.vehicle})` : ''}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Driver:</span>{' '}
                <strong className="text-slate-900">{trip.driverName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Mobile:</span>{' '}
                <strong className="font-mono text-slate-900">{trip.driverPhone}</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="min-h-[44px] px-4 rounded-full text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              Update Car / Driver Details
            </button>
          </section>
        ) : trip.locked ? (
          <section className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-2">
            <h2 className="font-bold text-base text-slate-900">Trip Completed</h2>
            <p className="text-sm text-slate-600">This trip has already been closed and locked.</p>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-sm">
            {/* Optional 1-Box Quick Paste */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold uppercase text-slate-500">
                  Quick Paste (Optional)
                </label>
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="text-xs font-bold text-blue-700 inline-flex items-center gap-1 hover:underline"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste</span>
                </button>
              </div>
              <input
                type="text"
                value={pasteBox}
                onChange={(e) => applySmartPaste(e.target.value)}
                placeholder="Paste e.g. TN09DQ7988 Manikandan 9840998877"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="ba-plate" className="block text-xs font-bold text-slate-700 mb-1">
                  Vehicle Registration Number *
                </label>
                <input
                  id="ba-plate"
                  type="text"
                  required
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  onBlur={(e) => setVehicleNumber(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                  placeholder="TN 09 DQ 7988"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold uppercase text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="ba-driver" className="block text-xs font-bold text-slate-700 mb-1">
                  Driver Name *
                </label>
                <input
                  id="ba-driver"
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Driver full name"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="ba-phone" className="block text-xs font-bold text-slate-700 mb-1">
                  Driver 10-Digit Mobile *
                </label>
                <input
                  id="ba-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                  placeholder="9840998877"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-semibold text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="ba-model" className="block text-xs font-bold text-slate-700 mb-1">
                  Vehicle Model
                </label>
                <input
                  id="ba-model"
                  type="text"
                  list="ba-vehicle-models"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="e.g. Innova Crysta / Swift Dzire"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
                <datalist id="ba-vehicle-models">
                  {ALL_STANDARDIZED_MODELS.map((m) => (
                    <option key={m.model} value={m.model} />
                  ))}
                </datalist>
              </div>
            </div>

            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Submitting…' : 'Submit Car & Driver'}</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
