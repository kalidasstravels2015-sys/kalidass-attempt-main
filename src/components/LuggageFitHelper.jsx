import React, { useEffect, useRef } from 'react';
import {
  Briefcase,
  Users,
  AlertTriangle,
  CheckCircle2,
  X,
  ChevronRight,
  RotateCcw,
  Luggage,
  Package,
} from 'lucide-react';
import {
  getLuggageCategory,
  getVehicleLuggageProfile,
  evaluateVehicleLuggageFit,
  evaluateFleetLuggageMatches,
} from '../utils/luggageGuide';

/**
 * 1-Line Bag Space Bar + Interactive International Luggage & Vehicle Fit Filter Dialog.
 * Evaluates all available vehicles live against exact Passengers + Large (23-32 kg) +
 * Medium (15-20 kg) + Cabin/Small (7-10 kg) + Bulky items, with 1-tap vehicle switching.
 */
export default function LuggageFitHelper({
  selectedVehicle,
  passengers,
  setPassengers,
  bigBags,
  setBigBags,
  mediumBags = 0,
  setMediumBags,
  smallBags,
  setSmallBags,
  hasExtraItems,
  setHasExtraItems,
  needNonCngSedan,
  setNeedNonCngSedan,
  needRoofCarrier,
  setNeedRoofCarrier,
  luggageCheckUsed,
  setLuggageCheckUsed,
  onSelectSuggestedVehicle,
  availableVehicles = [],
}) {
  const dialogRef = useRef(null);

  const category = getLuggageCategory(selectedVehicle);
  const profile = getVehicleLuggageProfile(selectedVehicle);
  const isSedan = category === 'sedan';
  const isSuvOrMuv = category === 'suv' || category === 'muv';

  const fit = evaluateVehicleLuggageFit({
    vehicle: selectedVehicle,
    passengers,
    bigBags,
    mediumBags,
    smallBags,
    hasExtraItems,
    needNonCngSedan,
    needRoofCarrier,
  });

  const fleetMatches = evaluateFleetLuggageMatches({
    vehicles: availableVehicles,
    passengers,
    bigBags,
    mediumBags,
    smallBags,
    hasExtraItems,
    needNonCngSedan,
    needRoofCarrier,
  });

  const fittingCount = fleetMatches.filter((m) => m.fit.status !== 'upgrade').length;

  // Safari fallback for closedby="any" light-dismiss (per modern-web-guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const openGuideModal = () => {
    if (dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
    }
  };

  const closeGuideModal = () => {
    if (dialogRef.current && dialogRef.current.open) {
      dialogRef.current.close();
    }
  };

  const updateCount = (setter, delta, min = 0, max = 26) => {
    if (!setter) return;
    setLuggageCheckUsed(true);
    setter((prev) => Math.max(min, Math.min(max, Number(prev || 0) + delta)));
  };

  const handleReset = () => {
    setPassengers(2);
    setBigBags(0);
    if (setMediumBags) setMediumBags(0);
    setSmallBags(0);
    if (setHasExtraItems) setHasExtraItems(false);
    setNeedNonCngSedan(false);
    setNeedRoofCarrier(false);
    setLuggageCheckUsed(false);
  };

  const hasCustomSelection =
    luggageCheckUsed ||
    bigBags > 0 ||
    mediumBags > 0 ||
    smallBags > 0 ||
    hasExtraItems ||
    needNonCngSedan ||
    needRoofCarrier;

  const compactHintParts = hasCustomSelection
    ? (() => {
        const parts = [
          `${passengers} Pax`,
          bigBags > 0 ? `${bigBags} Large` : null,
          mediumBags > 0 ? `${mediumBags} Med` : null,
          smallBags > 0 ? `${smallBags} Cabin` : null,
          hasExtraItems ? '+ Bulky' : null,
          isSedan && needNonCngSedan ? 'Petrol/Diesel' : null,
          isSuvOrMuv && needRoofCarrier ? 'Roof Carrier' : null,
        ].filter(Boolean);
        return parts.length > 1 ? parts : [`${passengers} Pax`, fit.shortBadge || fit.badge];
      })()
    : String(profile.shortCardHint || '')
        .split(/\s*[•|]\s*/)
        .filter(Boolean);

  const barTone =
    hasCustomSelection && fit.status === 'upgrade'
      ? 'border-rose-300 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
      : hasCustomSelection && fit.status === 'tight'
        ? 'border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
        : hasCustomSelection && fit.status === 'comfortable'
          ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
          : 'border-slate-200/90 bg-slate-50/80 dark:border-slate-700/80 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300';

  const statusStyles =
    fit.status === 'comfortable'
      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
      : fit.status === 'tight'
        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200';

  const handleSelectVehicleFromList = (v, vFit) => {
    if (!onSelectSuggestedVehicle) return;
    onSelectSuggestedVehicle(v.key);
    const nextCat = getLuggageCategory(v);
    if (nextCat === 'sedan' && vFit.canFixWithNonCng) {
      setNeedNonCngSedan(true);
    }
    if ((nextCat === 'suv' || nextCat === 'muv') && vFit.canFixWithRoofCarrier) {
      setNeedRoofCarrier(true);
    }
  };

  return (
    <>
      {/* 1-line always-visible Bag Space Bar */}
      <button
        type="button"
        onClick={openGuideModal}
        className={`mt-1.5 w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-m3-sm border text-left transition-colors hover:border-blue-400 cursor-pointer ${barTone}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 text-[11px] sm:text-xs leading-tight">
          <Briefcase className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
          <span className="font-bold text-slate-900 dark:text-white shrink-0">Bags:</span>
          <span className="truncate font-medium">
            {compactHintParts.map((part, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && (
                  <span
                    className="inline-block w-px h-3 bg-current opacity-30 mx-1.5 align-middle"
                    aria-hidden="true"
                  />
                )}
                {part}
              </React.Fragment>
            ))}
          </span>
        </span>
        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 shrink-0 whitespace-nowrap">
          <span>{hasCustomSelection ? 'Edit Filter' : 'Check Fit'}</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      </button>

      {/* Native <dialog> — Interactive International Luggage & Cab Filter */}
      <style>{`
        dialog.kt-luggage-dialog:modal {
          overscroll-behavior: contain;
        }
        dialog.kt-luggage-dialog::backdrop {
          background: rgba(15, 23, 42, 0.55);
          backdrop-filter: blur(2px);
          overflow: hidden;
          overscroll-behavior: contain;
        }
      `}</style>
      <dialog
        ref={dialogRef}
        closedby="any"
        aria-labelledby="kt-luggage-guide-title"
        className="kt-luggage-dialog w-[min(94vw,440px)] md:w-[min(94vw,840px)] max-h-[92dvh] rounded-2xl p-0 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden"
      >
        <div className="flex flex-col max-h-[92dvh]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="min-w-0">
              <h1 id="kt-luggage-guide-title" className="text-[15px] font-extrabold text-slate-900 dark:text-white truncate">
                Cab &amp; Luggage Fit Filter
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                International &amp; domestic airline bag sizes
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {hasCustomSelection && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset
                </button>
              )}
              <form method="dialog">
                <button
                  type="submit"
                  aria-label="Close"
                  autoFocus
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>

          {/* Initial-View Body: Side-by-side 2-column on desktop, compact + horizontal cab strip on mobile */}
          <div className="p-3 sm:p-3.5 text-xs overflow-y-auto overscroll-contain">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-start">
              {/* LEFT COLUMN: Selected Cab Banner + Interactive Bag Steppers */}
              <div className="md:col-span-6 space-y-2.5">
                {/* Currently Selected Vehicle Context Card */}
                <div className={`rounded-xl border p-2.5 space-y-1.5 ${statusStyles}`}>
                  <div className="flex items-center gap-2.5">
                    {selectedVehicle?.image && (
                      <div className="w-14 h-10 rounded-lg bg-white/90 dark:bg-slate-900/70 border border-black/5 flex items-center justify-center p-1 shrink-0">
                        <img
                          src={selectedVehicle.image}
                          alt={selectedVehicle.name}
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wide opacity-75">
                          Selected Cab
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold shrink-0">
                          {fit.status === 'comfortable' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                          )}
                          {fit.badge}
                        </span>
                      </div>
                      <div className="font-extrabold text-[13px] text-slate-900 dark:text-white truncate">
                        {selectedVehicle?.name || 'Cab'}{' '}
                        <span className="font-semibold text-[11px] opacity-75">
                          ({selectedVehicle?.seats || profile.maxSeats} Seats)
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] leading-snug opacity-95">{fit.message}</p>

                  {(fit.canFixWithNonCng || fit.canFixWithRoofCarrier) && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {fit.canFixWithNonCng && (
                        <button
                          type="button"
                          onClick={() => {
                            setLuggageCheckUsed(true);
                            setNeedNonCngSedan(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          + Request Petrol/Diesel Sedan (No CNG)
                        </button>
                      )}
                      {fit.canFixWithRoofCarrier && (
                        <button
                          type="button"
                          onClick={() => {
                            setLuggageCheckUsed(true);
                            setNeedRoofCarrier(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          + Request Roof Carrier
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Real Interactive Passenger & 3-Size International Bag Steppers */}
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40">
                  {/* Passengers */}
                  <div className="flex items-center justify-between px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[12.5px] leading-tight">Passengers</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Adults &amp; kids needing a seat</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Decrease passengers"
                        onClick={() => updateCount(setPassengers, -1, 1, 26)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-extrabold text-[13px] tabular-nums">{passengers}</span>
                      <button
                        type="button"
                        aria-label="Increase passengers"
                        onClick={() => updateCount(setPassengers, 1, 1, 26)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Large Check-in (28-30" / 23-32 kg) */}
                  <div className="flex items-center justify-between px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Luggage className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[12.5px] leading-tight">
                          Large Check-in <span className="font-semibold text-[10.5px] text-amber-700 dark:text-amber-300">(23–32 kg)</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">28–30&quot; intl suitcase • waist-high</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Decrease large check-in suitcases"
                        onClick={() => updateCount(setBigBags, -1, 0, 20)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-extrabold text-[13px] tabular-nums">{bigBags}</span>
                      <button
                        type="button"
                        aria-label="Increase large check-in suitcases"
                        onClick={() => updateCount(setBigBags, 1, 0, 20)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Medium Suitcase (24-26" / 15-20 kg) */}
                  <div className="flex items-center justify-between px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[12.5px] leading-tight">
                          Medium Trolley <span className="font-semibold text-[10.5px] text-indigo-700 dark:text-indigo-300">(15–20 kg)</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">24–26&quot; check-in • knee-high</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Decrease medium suitcases"
                        onClick={() => updateCount(setMediumBags, -1, 0, 20)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-extrabold text-[13px] tabular-nums">{mediumBags}</span>
                      <button
                        type="button"
                        aria-label="Increase medium suitcases"
                        onClick={() => updateCount(setMediumBags, 1, 0, 20)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Cabin / Small Bag (20" / 7-10 kg) */}
                  <div className="flex items-center justify-between px-3 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Briefcase className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[12.5px] leading-tight">
                          Cabin / Small <span className="font-semibold text-[10.5px] text-slate-500 dark:text-slate-400">(7–10 kg)</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">20&quot; carry-on trolley or backpack</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Decrease cabin or small bags"
                        onClick={() => updateCount(setSmallBags, -1, 0, 20)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-extrabold text-[13px] tabular-nums">{smallBags}</span>
                      <button
                        type="button"
                        aria-label="Increase cabin or small bags"
                        onClick={() => updateCount(setSmallBags, 1, 0, 20)}
                        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Bulky Item Toggle */}
                  {setHasExtraItems && (
                    <label className="flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <span className="flex items-center gap-2 min-w-0">
                        <Package className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block font-bold text-slate-900 dark:text-white text-[12px] leading-tight">
                            Stroller / Wheelchair / Large Carton
                          </span>
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                            Adds 1 large suitcase space
                          </span>
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(hasExtraItems)}
                        onChange={(e) => {
                          setLuggageCheckUsed(true);
                          setHasExtraItems(e.target.checked);
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* RIGHT COLUMN (Desktop 2-col grid) / HORIZONTAL STRIP (Mobile): Live Vehicle Match Filter */}
              {fleetMatches.length > 0 && (
                <div className="md:col-span-6 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Vehicle Match Filter
                    </span>
                    <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                      {fittingCount} of {fleetMatches.length} cabs fit
                    </span>
                  </div>

                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory md:grid md:grid-cols-2 md:gap-2 md:overflow-visible md:pb-0">
                    {fleetMatches.map(({ vehicle: v, fit: vFit }) => {
                      const isCurrent = selectedVehicle?.key === v.key;
                      const isUpgrade = vFit.status === 'upgrade';
                      const isTight = vFit.status === 'tight';
                      const pillClass =
                        vFit.status === 'comfortable'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : isTight
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';

                      return (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => handleSelectVehicleFromList(v, vFit)}
                          className={`min-w-[148px] md:min-w-0 shrink-0 snap-start flex flex-col justify-between gap-1.5 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                            isCurrent
                              ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-600/30'
                              : isUpgrade
                                ? 'border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-60 hover:opacity-100'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 hover:border-blue-400'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {v.image && (
                              <img
                                src={v.image}
                                alt={v.name}
                                className="w-10 h-7 object-contain shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1">
                                <span className={`text-[11.5px] font-extrabold truncate ${isCurrent ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-white'}`}>
                                  {v.name}
                                </span>
                                {isCurrent && (
                                  <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" aria-label="Selected" />
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {v.seats} Seats
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold truncate ${pillClass}`}>
                              {vFit.shortBadge || vFit.badge}
                            </span>
                            {isCurrent && (
                              <span className="text-[9px] font-extrabold uppercase text-blue-700 dark:text-blue-300 shrink-0">
                                Selected
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
            <button
              type="button"
              onClick={closeGuideModal}
              className="w-full py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              Done — Keep {selectedVehicle?.name || 'Selected Cab'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
