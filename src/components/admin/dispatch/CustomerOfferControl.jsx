import React, { useState } from 'react';
import { Tag, Check, RotateCcw } from 'lucide-react';
import { computeCustomerDiscount } from '../../../utils/adminBookingHelper.js';

const PRESETS = [
  { id: 'none', label: 'No Offer', type: 'none', value: 0 },
  { id: 'local_5', label: '5% Local', type: 'percent', value: 5 },
  { id: 'out_1km', label: '₹1/km Outstation', type: 'per_km', value: 1 },
  { id: 'out_1pct', label: '1% Outstation', type: 'percent', value: 1 },
  { id: 'custom', label: 'Custom', type: 'custom', value: 0 }
];

export default function CustomerOfferControl({
  baseFare = 0,
  includedKm = 0,
  discountType = 'none',
  discountValue = 0,
  discountKm = 0,
  suggestedOffer = null,
  onChange
}) {
  const [showCustom, setShowCustom] = useState(() => {
    if (!discountType || discountType === 'none') return false;
    const isPreset =
      (discountType === 'percent' && (Number(discountValue) === 5 || Number(discountValue) === 1)) ||
      (discountType === 'per_km' && Number(discountValue) === 1);
    return !isPreset;
  });

  const effectiveKm = Number(discountKm) || Number(includedKm) || 250;
  const calc = computeCustomerDiscount({
    baseFare,
    discountType,
    discountValue,
    kmBasis: effectiveKm
  });

  const emit = (nextType, nextValue, nextKm = effectiveKm) => {
    const nextCalc = computeCustomerDiscount({
      baseFare,
      discountType: nextType,
      discountValue: nextValue,
      kmBasis: nextKm
    });
    onChange?.(nextCalc);
  };

  const activePresetId = showCustom
    ? 'custom'
    : !discountType || discountType === 'none'
    ? 'none'
    : discountType === 'percent' && Number(discountValue) === 5
    ? 'local_5'
    : discountType === 'per_km' && Number(discountValue) === 1
    ? 'out_1km'
    : discountType === 'percent' && Number(discountValue) === 1
    ? 'out_1pct'
    : 'custom';

  const handlePresetClick = (preset) => {
    if (preset.id === 'custom') {
      setShowCustom(true);
      const nextType = discountType && discountType !== 'none' ? discountType : 'percent';
      const nextVal = Number(discountValue) > 0 ? Number(discountValue) : 5;
      emit(nextType, nextVal, effectiveKm);
      return;
    }
    setShowCustom(false);
    emit(preset.type, preset.value, effectiveKm);
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <Tag className="w-3.5 h-3.5 text-blue-700" />
          <span>Regular Customer Offer</span>
        </div>
        {calc.discountAmount > 0 && (
          <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
            -₹{calc.discountAmount.toLocaleString('en-IN')}
          </span>
        )}
      </div>

      {suggestedOffer && (!discountType || discountType === 'none') && (
        <button
          type="button"
          onClick={() => {
            setShowCustom(false);
            emit(
              suggestedOffer.discountType,
              suggestedOffer.discountValue,
              suggestedOffer.discountKm || effectiveKm
            );
          }}
          className="w-full min-h-[34px] px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-lg text-[11px] font-semibold flex items-center justify-between gap-2 text-left"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span className="truncate">
              Repeat Customer • Apply {suggestedOffer.discountLabel || `${suggestedOffer.discountValue}% Off`}
            </span>
          </span>
          <span className="font-bold shrink-0">Apply</span>
        </button>
      )}

      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition ${
                active
                  ? 'bg-blue-50 text-blue-900 border-blue-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {active && <Check className="w-3 h-3 text-blue-700" />}
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {discountType === 'per_km' && (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Discount (₹/km)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={discountValue || ''}
              onChange={(e) => emit('per_km', Number(e.target.value) || 0, effectiveKm)}
              className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">KM for Discount</label>
            <input
              type="number"
              min="1"
              value={discountKm || ''}
              placeholder={String(includedKm || 250)}
              onChange={(e) => emit('per_km', Number(discountValue) || 1, Number(e.target.value) || 0)}
              className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
            />
          </div>
        </div>
      )}

      {showCustom && discountType !== 'per_km' && (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Offer Type</label>
            <select
              value={discountType === 'none' ? 'percent' : discountType}
              onChange={(e) => emit(e.target.value, Number(discountValue) || 0, effectiveKm)}
              className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold"
            >
              <option value="percent">% Percentage Off</option>
              <option value="per_km">₹ per KM Off</option>
              <option value="flat">Flat ₹ Off</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
              {discountType === 'flat' ? 'Amount (₹)' : 'Percent (%)'}
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={discountValue || ''}
              onChange={(e) =>
                emit(discountType === 'none' ? 'percent' : discountType, Number(e.target.value) || 0, effectiveKm)
              }
              className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
            />
          </div>
        </div>
      )}

      {calc.discountAmount > 0 && Number(baseFare) > 0 && (
        <div className="pt-1 border-t border-slate-200 flex items-center justify-between text-[11px] font-mono">
          <span className="text-slate-600">
            ₹{calc.quotedFare.toLocaleString('en-IN')} − ₹{calc.discountAmount.toLocaleString('en-IN')}
          </span>
          <strong className="text-slate-900">Final: ₹{calc.finalFare.toLocaleString('en-IN')}</strong>
        </div>
      )}
    </div>
  );
}
