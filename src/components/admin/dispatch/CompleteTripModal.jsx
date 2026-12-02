import React, { useState, useEffect } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { computeManualSettlement } from './dispatchStore.js';

export default function CompleteTripModal({ trip, onClose, onConfirmComplete }) {
  const [extraCharges, setExtraCharges] = useState('0');
  const [extraChargesNote, setExtraChargesNote] = useState('');
  const [paymentCollector, setPaymentCollector] = useState('Driver');
  const [commissionPct, setCommissionPct] = useState('');
  const [commissionFlat, setCommissionFlat] = useState('');
  const [commissionSettled, setCommissionSettled] = useState(false);

  useEffect(() => {
    if (!trip) return;
    setExtraCharges(String(Number(trip.extraCharges) || 0));
    setExtraChargesNote(trip.extraChargesNote || '');
    setPaymentCollector(trip.paymentCollector || 'Driver');
    const hasPct = trip.commissionPct !== undefined && trip.commissionPct !== null && trip.commissionPct !== '';
    setCommissionPct(hasPct ? String(trip.commissionPct) : '');
    setCommissionFlat(!hasPct && Number(trip.commissionAmount) > 0 ? String(trip.commissionAmount) : '');
    setCommissionSettled(Boolean(trip.commissionSettled));
  }, [trip]);

  if (!trip) return null;

  const extrasNum = Number(extraCharges) || 0;
  const math = computeManualSettlement(trip, {
    extraCharges: extrasNum,
    paymentCollector,
    commissionPct,
    commissionAmount: commissionFlat
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    onConfirmComplete({
      ...trip,
      manifestStatus: 'Completed',
      extraCharges: extrasNum,
      extraChargesNote: extraChargesNote.trim(),
      paymentCollector,
      commissionPct: math.pct,
      commissionAmount: math.commissionAmt,
      driverNetShare: math.driverNetShare,
      settlementDirection: math.settlementDirection,
      settlementAmount: math.settlementAmount,
      commissionSettled,
      commissionSettledAt: commissionSettled ? trip.commissionSettledAt || nowIso : '',
      finalCollected: math.customerBalanceToDriver,
      balance: 0,
      completedAt: nowIso,
      updatedAt: nowIso
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-safe max-w-md w-full shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-base text-slate-900">End Trip &amp; Settle</h3>
            <p className="text-[11px] text-slate-500">
              #{trip.id} • {trip.customerName} • {trip.driverName || 'Driver'}
            </p>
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Extras (₹)</label>
              <input
                type="number"
                min="0"
                value={extraCharges}
                onChange={(e) => setExtraCharges(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Comm %</label>
              <input
                type="number"
                min="0"
                max="50"
                placeholder="Blank"
                value={commissionPct}
                onChange={(e) => {
                  setCommissionPct(e.target.value);
                  if (e.target.value !== '') setCommissionFlat('');
                }}
                className="w-full min-h-[44px] px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Or Flat ₹</label>
              <input
                type="number"
                min="0"
                placeholder="Blank"
                value={commissionFlat}
                onChange={(e) => {
                  setCommissionFlat(e.target.value);
                  if (e.target.value !== '') setCommissionPct('');
                }}
                className="w-full min-h-[44px] px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
          </div>

          <input
            type="text"
            value={extraChargesNote}
            onChange={(e) => setExtraChargesNote(e.target.value)}
            placeholder="Extra charges note (e.g. Toll + Parking + Extra Km)"
            className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
          />

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1.5">Who Collected Customer Balance?</label>
            <div className="grid grid-cols-2 gap-2">
              {['Driver', 'Office'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setPaymentCollector(col)}
                  className={`min-h-[44px] py-2 rounded-xl text-xs font-bold border ${
                    paymentCollector === col
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {col === 'Driver' ? 'Driver Collected' : 'Office QR / UPI'}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-xl p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Customer Balance Collected:</span>
              <strong className="font-mono">₹{math.customerBalanceToDriver.toLocaleString('en-IN')}</strong>
            </div>
            {math.hasCommission && (
              <div className="flex justify-between text-amber-300">
                <span>Commission ({math.pct}%):</span>
                <strong className="font-mono">₹{math.commissionAmt.toLocaleString('en-IN')}</strong>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={commissionSettled}
              onChange={(e) => setCommissionSettled(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            <span>Mark settlement as Paid / Closed</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 sm:flex-none px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Complete Trip</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
