import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Plus,
  Check,
  Phone,
  MessageCircle,
  Search,
  ArrowLeft,
  Fuel,
  Edit3,
  ClipboardPaste,
  Link2,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import { parseDriverPasteText } from '../../../utils/fastDispatchHelpers.js';
import {
  ALL_STANDARDIZED_MODELS,
  formatIndianPlateNumber,
  normalizeVehicleCategory
} from '../../../data/chennaiFleetStandards.js';
import {
  buildWhatsAppUrl,
  buildTripScheduleLine,
  formatTollSuffix,
  isLocalPackageTrip,
  formatTripRouteDisplay,
  splitPickupAndMap
} from '../../../utils/adminBookingHelper.js';
import { computeTripClosingMath } from './dispatchStore.js';
import {
  checkVehicleConflict,
  checkDriverConflict,
  isActingOrDriverOnlyRecord,
  DEFAULT_TURNAROUND_BUFFER_MINS,
  formatGapLabel,
  getDriverMatchKey,
  getVehicleMatchKey,
  extractVehicleSeatCount,
  resolveFleetVehicleCategory,
  resolveTripVehicleFilter,
  matchesFleetFilter
} from '../../../utils/vehicleCalendarHelper.js';
import { TRIP_CATEGORY } from '../../../utils/tripSchema.js';
import {
  formatCompactVehicleChip,
  formatCompactScheduleSpan,
  formatNormalizedTime,
  formatScannableRouteHeadline,
  formatScannableCustomerName
} from './TripCard.jsx';

const VEHICLE_FILTER_CHIPS = [
  { id: 'ALL', label: 'All' },
  { id: 'COMPANY', label: 'Own Cars' },
  { id: 'Sedan', label: 'Sedan' },
  { id: 'SUV / Ertiga', label: 'SUV' },
  { id: 'Innova Crysta', label: 'Crysta' },
  { id: 'Tempo Traveller', label: 'Tempo' },
  { id: 'ACTING', label: 'Acting' }
];

const CONFLICT_RANK = { clear: 0, hold: 1, tight: 2, overlap: 3 };

function formatConflictUntil(firstC) {
  if (!firstC?.window) return '';
  if (firstC.window.isMultiDay && firstC.window.endIso) {
    const [, m, d] = String(firstC.window.endIso).split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mon = months[Number(m) - 1] || '';
    return `till ${Number(d)} ${mon}`;
  }
  return firstC.window.endTimeLabel ? `till ${firstC.window.endTimeLabel}` : '';
}

export default function AssignDriverModal({
  trip,
  drivers,
  trips = [],
  bufferMinutes = DEFAULT_TURNAROUND_BUFFER_MINS,
  onClose,
  onAssign,
  onSaveNewDriverAndAssign,
  onSaveNewDriverOnly,
  onRequestBrokerCar,
  savedContacts,
  onImportedContactsChange,
  showToast
}) {
  const dialogRef = useRef(null);
  const searchInputRef = useRef(null);
  const fuelInputRef = useRef(null);

  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [officeFuelAdvance, setOfficeFuelAdvance] = useState('');
  const [activeFilter, setActiveFilter] = useState(() => resolveTripVehicleFilter(trip).filterId); // 'ALL' | 'COMPANY' | 'Sedan' | 'SUV / Ertiga' | 'Innova Crysta' | 'Tempo Traveller' | 'ACTING'
  const [strictModelActive, setStrictModelActive] = useState(() => {
    const r = resolveTripVehicleFilter(trip);
    return Boolean(r.strictModelKeyword || r.strictSeatCount);
  });
  const [activeSubView, setActiveSubView] = useState('list'); // 'list' | 'quickAdd' | 'manual'
  const [companyDriverOverrides, setCompanyDriverOverrides] = useState({}); // { [carId]: driverId }
  const [swappingCarId, setSwappingCarId] = useState(null);
  const [swapSearch, setSwapSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [showFuelAdv, setShowFuelAdv] = useState(false);
  const [pendingOverride, setPendingOverride] = useState(null); // { message, payload }
  const [liveStatus, setLiveStatus] = useState('');

  const [quickAddType, setQuickAddType] = useState('owner'); // 'company' | 'owner' | 'acting'
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newPlate, setNewPlate] = useState('');
  const [smartPasteRaw, setSmartPasteRaw] = useState('');

  // Open/close native <dialog> via showModal() for top-layer rendering, Esc/back-gesture dismiss & scroll containment
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (trip) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Fallback if already open or unsupported in test env
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [trip]);

  // Safari fallback for closedby="any" light dismiss (requires press AND release outside dialog bounds)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !trip) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [trip]);

  const companyCars = useMemo(
    () =>
      (drivers || [])
        .filter((d) => Boolean(d?.isOwnVehicle))
        .sort((a, b) => (Number(a.priorityRank) || 9999) - (Number(b.priorityRank) || 9999)),
    [drivers]
  );

  const attachedOwners = useMemo(
    () => (drivers || []).filter((d) => !d?.isOwnVehicle && !isActingOrDriverOnlyRecord(d)),
    [drivers]
  );

  const tripVehicleFilter = useMemo(
    () => resolveTripVehicleFilter(trip),
    [trip?.vehicle, trip?.tripCategory]
  );

  const tripCategoryNormalized =
    tripVehicleFilter.filterId !== 'ALL' && tripVehicleFilter.filterId !== 'ACTING'
      ? tripVehicleFilter.filterId
      : '';

  // Reset modal state on trip open
  useEffect(() => {
    if (!trip) return;
    setDriverName(trip.driverName || '');
    setDriverPhone(trip.driverPhone || '');
    setVehicleNumber(trip.vehicleNumber || '');
    setOfficeFuelAdvance(Number(trip.officeFuelAdvance) > 0 ? String(trip.officeFuelAdvance) : '');
    setSearchQuery('');
    setFreeOnly(false);
    setActiveSubView('list');
    setShowFuelAdv(false);
    setPendingOverride(null);
    setCompanyDriverOverrides({});
    setSwappingCarId(null);
    setSwapSearch('');
    setNewName('');
    setNewPhone('');
    setNewVehicle(trip.vehicle || 'Swift Dzire');
    setNewPlate('');
    setSmartPasteRaw('');

    const resolved = resolveTripVehicleFilter(trip);
    setActiveFilter(resolved.filterId);
    setStrictModelActive(Boolean(resolved.strictModelKeyword || resolved.strictSeatCount));
  }, [trip?.id, trip?.vehicle, trip?.tripCategory]);

  // Trip history stats: trip count per driver + last driver who drove each company car
  const driverHistoryStats = useMemo(() => {
    const countByDriverKey = new Map();
    const lastDriverByVehicleKey = new Map();
    const sortedTrips = [...(trips || [])].sort((a, b) =>
      String(b?.pickupDate || '').localeCompare(String(a?.pickupDate || ''))
    );
    for (const t of sortedTrips) {
      if (!t || t.manifestStatus === 'Cancelled') continue;
      const dKey = getDriverMatchKey(t);
      if (dKey) {
        countByDriverKey.set(dKey, (countByDriverKey.get(dKey) || 0) + 1);
      }
      const vKey = getVehicleMatchKey(t);
      if (vKey && dKey && !lastDriverByVehicleKey.has(vKey)) {
        lastDriverByVehicleKey.set(vKey, dKey);
      }
    }
    return { countByDriverKey, lastDriverByVehicleKey };
  }, [trips]);

  // Unified broker text parser (explicit Paste button OR pasted directly into Search)
  const effectivePasteSource = useMemo(() => {
    if (smartPasteRaw.trim()) return smartPasteRaw.trim();
    const q = searchQuery.trim();
    if (!q || q.length < 8) return '';
    const parsed = parseDriverPasteText(q);
    if (parsed.plate || (parsed.phone && (parsed.driverName || parsed.vehicle))) {
      return q;
    }
    return '';
  }, [smartPasteRaw, searchQuery]);

  const parsedBrokerPaste = useMemo(
    () => parseDriverPasteText(effectivePasteSource),
    [effectivePasteSource]
  );

  // All drivers with conflict & dedication info (used for Company car auto-pairing, Swap picker, and Acting filter)
  const allDriverEntries = useMemo(() => {
    if (!trip) return [];
    return (drivers || [])
      .map((d) => {
        const dKey = getDriverMatchKey({ driverName: d.name, driverPhone: d.phone });
        const tripCount = dKey ? driverHistoryStats.countByDriverKey.get(dKey) || 0 : 0;
        return {
          driver: d,
          driverKey: dKey,
          isDedicated: isActingOrDriverOnlyRecord(d) || Boolean(d.isOwnVehicle),
          tripCount,
          conflict: checkDriverConflict(
            { ...trip, driverName: d.name, driverPhone: d.phone, vehicleNumber: '' },
            trips,
            { bufferMinutes }
          )
        };
      })
      .sort((a, b) => {
        const cDiff = (CONFLICT_RANK[a.conflict.level] ?? 9) - (CONFLICT_RANK[b.conflict.level] ?? 9);
        if (cDiff !== 0) return cDiff;
        if (a.isDedicated !== b.isDedicated) return a.isDedicated ? -1 : 1;
        if (a.tripCount !== b.tripCount) return b.tripCount - a.tripCount;
        return String(a.driver.name || '').localeCompare(String(b.driver.name || ''));
      });
  }, [trip, drivers, trips, bufferMinutes, driverHistoryStats]);

  // Unified Fleet List: combines Own Company Cars (pre-paired with their best free driver) + Attached Owner-Drivers!
  const unifiedFleetEntries = useMemo(() => {
    if (!trip) return [];
    const pickupHay = `${trip.pickupLocation || ''} ${trip.route || ''}`.toLowerCase();

    const companyItems = companyCars.map((car) => {
      const cat = resolveFleetVehicleCategory(car.vehicle, car.category);
      const modelHay = `${car.vehicle || ''} ${car.name || ''}`.toLowerCase();
      const itemSeats =
        extractVehicleSeatCount(car.vehicle || '', { allowBareAfterType: true }) ||
        extractVehicleSeatCount(car.name || '', { allowBareAfterType: false });
      const matchesTripVehicle = Boolean(
        tripCategoryNormalized &&
          cat === tripCategoryNormalized &&
          (!tripVehicleFilter.strictModelKeyword || modelHay.includes(tripVehicleFilter.strictModelKeyword)) &&
          (!tripVehicleFilter.strictSeatCount || itemSeats === tripVehicleFilter.strictSeatCount)
      );
      const vehicleConflict = checkVehicleConflict(
        { ...trip, vehicleNumber: car.plate, driverName: '', driverPhone: '' },
        trips,
        { bufferMinutes }
      );

      // Pick paired driver: user override → last free driver who drove this car → best free dedicated driver → top driver
      const vKey = getVehicleMatchKey({ plate: car.plate });
      const lastDriverKey = vKey ? driverHistoryStats.lastDriverByVehicleKey.get(vKey) || '' : '';
      const overrideId = companyDriverOverrides[car.id];
      const overrideEntry = overrideId
        ? allDriverEntries.find((e) => e.driver.id === overrideId)
        : null;
      const lastDriverEntry = lastDriverKey
        ? allDriverEntries.find((e) => e.driverKey === lastDriverKey && e.conflict.level !== 'overlap')
        : null;
      const bestFreeDriver = allDriverEntries.find((e) => e.conflict.level === 'clear') || allDriverEntries[0] || null;
      const pairedDriverEntry = overrideEntry || lastDriverEntry || bestFreeDriver;

      // Combined conflict: worst of vehicle conflict and paired driver conflict
      const drvConflict = pairedDriverEntry?.conflict || { level: 'clear', conflicts: [] };
      const combinedConflict =
        (CONFLICT_RANK[vehicleConflict.level] ?? 0) >= (CONFLICT_RANK[drvConflict.level] ?? 0)
          ? vehicleConflict
          : drvConflict;

      return {
        id: `company:${car.id}`,
        kind: 'company',
        car,
        vehicle: car.vehicle || '',
        name: car.name || '',
        pairedDriver: pairedDriverEntry?.driver || null,
        pairedDriverConflict: drvConflict,
        vehicleConflict,
        conflict: combinedConflict,
        category: cat,
        matchesTripVehicle,
        areaMatch: false,
        lastDroveThisCar: Boolean(!overrideEntry && lastDriverEntry),
        priorityRank: Number(car.priorityRank) || 0,
        tripCount: pairedDriverEntry?.tripCount || 0,
        searchHay: `${car.vehicle || ''} ${car.plate || ''} ${car.name || ''} ${pairedDriverEntry?.driver?.name || ''} ${pairedDriverEntry?.driver?.phone || ''} company own`.toLowerCase()
      };
    });

    const attachedItems = attachedOwners.map((d) => {
      const cat = resolveFleetVehicleCategory(d.vehicle, d.category);
      const modelHay = `${d.vehicle || ''} ${d.name || ''}`.toLowerCase();
      const itemSeats =
        extractVehicleSeatCount(d.vehicle || '', { allowBareAfterType: true }) ||
        extractVehicleSeatCount(d.name || '', { allowBareAfterType: false });
      const dKey = getDriverMatchKey({ driverName: d.name, driverPhone: d.phone });
      const tripCount = dKey ? driverHistoryStats.countByDriverKey.get(dKey) || 0 : 0;
      const areaMatch = Boolean(
        d.area && d.area.trim().length >= 3 && pickupHay.includes(d.area.trim().toLowerCase())
      );
      const conflict = checkVehicleConflict(
        { ...trip, driverName: d.name, driverPhone: d.phone, vehicleNumber: d.plate },
        trips,
        { bufferMinutes }
      );
      return {
        id: `attached:${d.id}`,
        kind: 'attached',
        driver: d,
        vehicle: d.vehicle || '',
        name: d.name || '',
        conflict,
        category: cat,
        matchesTripVehicle: Boolean(
          tripCategoryNormalized &&
            cat === tripCategoryNormalized &&
            (!tripVehicleFilter.strictModelKeyword || modelHay.includes(tripVehicleFilter.strictModelKeyword)) &&
            (!tripVehicleFilter.strictSeatCount || itemSeats === tripVehicleFilter.strictSeatCount)
        ),
        areaMatch,
        lastDroveThisCar: false,
        priorityRank: Number(d.priorityRank) || 9999,
        tripCount,
        searchHay: `${d.name || ''} ${d.phone || ''} ${d.plate || ''} ${d.vehicle || ''} ${d.area || ''} ${d.pincode || ''}`.toLowerCase()
      };
    });

    return [...companyItems, ...attachedItems].sort((a, b) => {
      // 1. Free / clear first, then hold/tight, then busy
      const cDiff = (CONFLICT_RANK[a.conflict.level] ?? 9) - (CONFLICT_RANK[b.conflict.level] ?? 9);
      if (cDiff !== 0) return cDiff;
      // 2. Exact vehicle category match to booked trip first (Hick's Law)
      if (a.matchesTripVehicle !== b.matchesTripVehicle) return a.matchesTripVehicle ? -1 : 1;
      // 3. Own company cars prioritized over attached vehicles when both match (protects margin!)
      if (a.kind !== b.kind) return a.kind === 'company' ? -1 : 1;
      // 4. Nearby area match
      if (a.areaMatch !== b.areaMatch) return a.areaMatch ? -1 : 1;
      // 5. Priority rank & trip history
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (a.tripCount !== b.tripCount) return b.tripCount - a.tripCount;
      const nameA = a.kind === 'company' ? a.car.vehicle : a.driver.name;
      const nameB = b.kind === 'company' ? b.car.vehicle : b.driver.name;
      return String(nameA || '').localeCompare(String(nameB || ''));
    });
  }, [
    trip,
    companyCars,
    attachedOwners,
    trips,
    bufferMinutes,
    tripCategoryNormalized,
    tripVehicleFilter.strictModelKeyword,
    tripVehicleFilter.strictSeatCount,
    driverHistoryStats,
    companyDriverOverrides,
    allDriverEntries
  ]);

  const activeStrictKeyword =
    strictModelActive && activeFilter === tripVehicleFilter.filterId
      ? tripVehicleFilter.strictModelKeyword
      : '';
  const activeStrictSeatCount =
    strictModelActive && activeFilter === tripVehicleFilter.filterId
      ? tripVehicleFilter.strictSeatCount
      : 0;

  // Apply filter chip + search + freeOnly
  const filteredFleetEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedFleetEntries.filter((item) => {
      if (!matchesFleetFilter(item, activeFilter, activeStrictKeyword, activeStrictSeatCount)) return false;
      if (freeOnly && item.conflict.level === 'overlap') return false;
      if (q && !parsedBrokerPaste.plate) {
        if (!item.searchHay.includes(q)) return false;
      }
      return true;
    });
  }, [
    unifiedFleetEntries,
    activeFilter,
    activeStrictKeyword,
    activeStrictSeatCount,
    freeOnly,
    searchQuery,
    parsedBrokerPaste.plate
  ]);

  // Count per filter chip + helper counts for empty states
  const chipCounts = useMemo(() => {
    const counts = {
      ALL: unifiedFleetEntries.length,
      COMPANY: companyCars.length,
      ACTING: allDriverEntries.length
    };
    for (const chip of VEHICLE_FILTER_CHIPS) {
      if (chip.id === 'ALL' || chip.id === 'COMPANY' || chip.id === 'ACTING') continue;
      const isTripChip = chip.id === tripVehicleFilter.filterId;
      const kw = isTripChip && strictModelActive ? tripVehicleFilter.strictModelKeyword : '';
      const seats = isTripChip && strictModelActive ? tripVehicleFilter.strictSeatCount : 0;
      counts[chip.id] = unifiedFleetEntries.filter((item) =>
        matchesFleetFilter(item, chip.id, kw, seats)
      ).length;
    }
    return counts;
  }, [unifiedFleetEntries, companyCars.length, allDriverEntries.length, tripVehicleFilter, strictModelActive]);

  const otherInCategoryCount = useMemo(() => {
    if (!activeStrictKeyword && !activeStrictSeatCount) return 0;
    return unifiedFleetEntries.filter(
      (item) =>
        matchesFleetFilter(item, activeFilter, '', 0) &&
        !matchesFleetFilter(item, activeFilter, activeStrictKeyword, activeStrictSeatCount)
    ).length;
  }, [unifiedFleetEntries, activeFilter, activeStrictKeyword, activeStrictSeatCount]);

  const searchAllMatchesCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || activeFilter === 'ALL' || parsedBrokerPaste.plate) return 0;
    return unifiedFleetEntries.filter((item) => {
      if (freeOnly && item.conflict.level === 'overlap') return false;
      return item.searchHay.includes(q);
    }).length;
  }, [unifiedFleetEntries, searchQuery, activeFilter, freeOnly, parsedBrokerPaste.plate]);

  // Pin the trip's matched vehicle chip first so it is immediately visible on mobile & desktop
  const orderedFilterChips = useMemo(() => {
    const matchedId = tripVehicleFilter.filterId;
    if (!matchedId || matchedId === 'ALL') return VEHICLE_FILTER_CHIPS;
    const matched = VEHICLE_FILTER_CHIPS.find((c) => c.id === matchedId);
    const allChip = VEHICLE_FILTER_CHIPS.find((c) => c.id === 'ALL');
    const rest = VEHICLE_FILTER_CHIPS.filter((c) => c.id !== matchedId && c.id !== 'ALL');
    return [matched, allChip, ...rest].filter(Boolean);
  }, [tripVehicleFilter.filterId]);

  // Acting driver list (when 'ACTING' filter chip is selected)
  const filteredActingEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDriverEntries.filter(({ driver, conflict }) => {
      if (freeOnly && conflict.level === 'overlap') return false;
      if (q && !parsedBrokerPaste.plate) {
        const hay = `${driver.name || ''} ${driver.phone || ''} ${driver.area || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allDriverEntries, freeOnly, searchQuery, parsedBrokerPaste.plate]);

  // Live free count for the active view
  const activeFreeCount = useMemo(() => {
    if (activeFilter === 'ACTING') {
      return allDriverEntries.filter((e) => e.conflict.level !== 'overlap').length;
    }
    return filteredFleetEntries.filter((e) => e.conflict.level !== 'overlap').length;
  }, [activeFilter, allDriverEntries, filteredFleetEntries]);

  // Desktop-only '/' shortcut to focus search
  useEffect(() => {
    if (!trip || activeSubView !== 'list') return;
    const isFinePointer =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)')?.matches;
    if (!isFinePointer) return;

    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === '/' && !inInput) {
        e.preventDefault();
        searchInputRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trip, activeSubView]);

  if (!trip) return null;

  const isChanging = Boolean(String(trip.driverName || '').trim());
  const math = computeTripClosingMath(trip, { officeFuelAdvance: Number(officeFuelAdvance) || 0 });

  const handleDialogClose = () => {
    setPendingOverride(null);
    onClose?.();
  };

  const requestAssignWithGuardrails = ({ payload, warnings }) => {
    const fullPayload = {
      ...payload,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    };
    if (warnings && warnings.length > 0) {
      setPendingOverride({
        message: warnings.join(' · '),
        payload: fullPayload
      });
      setLiveStatus(`Warning: ${warnings.join('. ')} Confirm to assign anyway.`);
      return;
    }
    setPendingOverride(null);
    onAssign(fullPayload);
  };

  const handleClipboardSmartPaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip || !clip.trim()) {
        showToast?.('Clipboard is empty.', 'error');
        return;
      }
      setSmartPasteRaw(clip.trim());
      setLiveStatus('Broker text pasted and parsed.');
    } catch (_) {
      searchInputRef.current?.focus({ preventScroll: true });
      showToast?.('Long-press the search box and tap Paste.', 'error');
    }
  };

  const handleSmartPasteAssign = (saveToFleet = true) => {
    const p = parsedBrokerPaste;
    if (!p.driverName && !p.phone && !p.plate) {
      showToast?.('Paste car plate, driver name, or mobile number first.', 'error');
      return;
    }
    const finalName = p.driverName || (p.plate ? `Driver (${p.plate})` : 'Driver');
    const finalPhone = p.phone || '';
    const finalPlate = p.plate || '';
    const finalVehicle = p.vehicle || trip.vehicle || 'Swift Dzire';

    if (saveToFleet && finalPhone.length >= 10 && onSaveNewDriverAndAssign) {
      onSaveNewDriverAndAssign({
        name: finalName,
        phone: finalPhone,
        vehicle: finalVehicle,
        plate: finalPlate,
        driverType: 'owner',
        officeFuelAdvance: Number(officeFuelAdvance) || 0
      });
      return;
    }

    onAssign({
      driverName: finalName,
      driverPhone: finalPhone,
      vehicleNumber: finalPlate,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    });
  };

  const handlePasteDriverText = (txt) => {
    if (!txt.trim()) return;
    const p = parseDriverPasteText(txt);
    if (p.phone) setNewPhone(p.phone);
    if (p.plate) setNewPlate(p.plate);
    if (p.vehicle) setNewVehicle(p.vehicle);
    if (p.driverName) setNewName(p.driverName);
  };

  const buildQuickAddPayload = () => {
    const cleanName = newName.trim();
    const cleanPhone = newPhone.replace(/\D/g, '').slice(-10);
    const isCompany = quickAddType === 'company';
    const isActing = quickAddType === 'acting';
    if (!cleanName || (!isCompany && cleanPhone.length < 10)) {
      showToast?.(
        isCompany ? 'Enter Vehicle / Default Driver Name.' : 'Enter Driver Name and 10-digit Mobile.',
        'error'
      );
      return null;
    }
    const cleanPlate = isActing
      ? ''
      : formatIndianPlateNumber(newPlate) || newPlate.trim().toUpperCase();
    return {
      name: cleanName,
      phone: cleanPhone,
      vehicle: isActing ? 'Acting Driver' : newVehicle.trim() || trip.vehicle || 'Swift Dzire',
      plate: cleanPlate,
      driverType: quickAddType,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    };
  };

  const handleQuickAddSubmit = (e) => {
    e.preventDefault();
    const payload = buildQuickAddPayload();
    if (!payload) return;
    onSaveNewDriverAndAssign(payload);
  };

  const handleQuickAddSaveOnly = () => {
    const payload = buildQuickAddPayload();
    if (!payload) return;
    onSaveNewDriverOnly?.(payload);
    setNewName('');
    setNewPhone('');
    setNewPlate('');
    setActiveSubView('list');
    if (payload.driverType === 'company') {
      setActiveFilter('COMPANY');
    } else if (payload.driverType === 'acting') {
      setActiveFilter('ACTING');
    } else {
      setActiveFilter('ALL');
    }
  };

  const handleSendWaOffer = (d, vehicleOverride = null, plateOverride = null) => {
    const offerMath = computeTripClosingMath(trip);
    const bal = offerMath.customerBalanceToCollect;
    const driverMeta = [vehicleOverride || d.vehicle, plateOverride || d.plate].filter(Boolean).join(' - ');
    const schedLine = buildTripScheduleLine(trip) || `${trip.pickupDate || 'Today'} @ ${trip.pickupTime || 'ASAP'}`;
    const { pickupText } = splitPickupAndMap(trip.pickupLocation, trip.pickupMapUrl);
    const isLocal = isLocalPackageTrip(trip);
    const lines = [
      `*KALIDASS TRAVELS — DUTY CHECK*`,
      `Namaskaram ${d.name}${driverMeta ? ` (${driverMeta})` : ''},`,
      `Are you available?`,
      ``,
      `Date & Time: ${schedLine}`,
      isLocal
        ? formatTripRouteDisplay(trip)
        : `Route: ${formatTripRouteDisplay(trip)}`,
      `Pickup: ${pickupText}`,
      `Collect: *₹${bal.toLocaleString('en-IN')}${formatTollSuffix(trip.tollPolicy)}*`,
      ``,
      `Reply YES to confirm.`
    ];
    window.open(buildWhatsAppUrl(d.phone, lines.join('\n')), '_blank', 'noopener,noreferrer');
  };

  const handleConfirmManual = (e) => {
    e.preventDefault();
    if (!driverName.trim()) {
      showToast?.('Please enter or select a driver.', 'error');
      return;
    }
    const cleanPlate = formatIndianPlateNumber(vehicleNumber) || vehicleNumber.trim().toUpperCase();
    onAssign({
      driverName: driverName.trim(),
      driverPhone: driverPhone.replace(/\D/g, '').slice(-10) || driverPhone.trim(),
      vehicleNumber: cleanPlate,
      officeFuelAdvance: Number(officeFuelAdvance) || 0
    });
  };

  const renderStatusBadge = (conflict) => {
    const firstC = conflict.conflicts[0];
    if (conflict.level === 'overlap') {
      const until = formatConflictUntil(firstC);
      const label = until ? `Busy ${until}` : firstC?.trip?.customerName ? `Busy (${firstC.trip.customerName})` : 'Busy';
      const title = firstC?.trip?.customerName
        ? `Overlaps with ${firstC.trip.customerName} (${firstC.window?.startTimeLabel}–${firstC.window?.endTimeLabel})`
        : 'Overlapping booking';
      return (
        <span
          title={title}
          className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800/60 shrink-0 max-w-[140px] truncate"
        >
          {label}
        </span>
      );
    }
    if (conflict.level === 'tight') {
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 shrink-0">
          Tight ({formatGapLabel(firstC?.gapMinutes)})
        </span>
      );
    }
    if (conflict.level === 'hold') {
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 shrink-0 max-w-[130px] truncate">
          Hold: {firstC?.trip?.customerName || 'Trip'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400/90 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        <span>Free</span>
      </span>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="assign-driver-dialog-title"
      onClose={handleDialogClose}
      className="mt-auto mb-0 mx-auto sm:m-auto w-full sm:w-[calc(100%-24px)] max-w-2xl h-[90dvh] sm:h-[86dvh] sm:max-h-[780px] p-0 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-t-[28px] rounded-b-none sm:rounded-[28px] shadow-2xl open:flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)] overscroll-contain"
    >
      <div className="sr-only" aria-live="polite">
        {liveStatus}
      </div>

      {/* PINNED TOP HEADER */}
      <div className="shrink-0 px-3.5 pt-2 pb-2 sm:px-4 sm:pt-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
        {/* M3 Mobile Bottom Sheet Handle Affordance */}
        <div className="w-8 h-1 rounded-full bg-slate-300 dark:bg-[#5F6368] mx-auto mb-1.5 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043]">
                #{trip.id}
              </span>
              <h1 id="assign-driver-dialog-title" className="font-bold text-[15px] text-slate-900 dark:text-[#E3E3E3] leading-tight">
                {activeSubView === 'quickAdd'
                  ? 'Add New Vehicle / Driver'
                  : activeSubView === 'manual'
                  ? 'Manual Driver Entry'
                  : isChanging
                  ? 'Change / Swap Driver'
                  : 'Assign Car & Driver'}
              </h1>
            </div>
            {(() => {
              const rawRt = formatTripRouteDisplay(trip) || trip.route || trip.tripCategory || 'Trip';
              const scanRt = formatScannableRouteHeadline(rawRt, trip);
              const scanCust = formatScannableCustomerName(trip.customerName, scanRt);
              const vehChip = formatCompactVehicleChip(trip.vehicle, trip.paxCount);
              const { datePart, durationTag } = formatCompactScheduleSpan(trip);
              return (
                <div className="mt-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[12.5px] text-[var(--md-sys-color-on-surface)] truncate">
                      {scanRt}
                    </span>
                    <span className="font-mono font-bold text-[11.5px] text-[var(--md-sys-color-on-surface)] shrink-0">
                      Bal ₹{math.customerBalanceToCollect.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)] flex-wrap">
                    <span className="font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-900 dark:text-[#E3E3E3] border border-slate-200 dark:border-[#3C4043] leading-tight">
                      {vehChip}
                    </span>
                    <span className="font-semibold text-[var(--md-sys-color-on-surface)]">
                      {datePart} ({durationTag})
                    </span>
                    <span>·</span>
                    <span className="font-mono">{formatNormalizedTime(trip.pickupTime)}</span>
                    <span>·</span>
                    <span className="truncate">{scanCust}</span>
                  </div>
                </div>
              );
            })()}
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] hover:bg-slate-200 dark:hover:bg-[#383B3F] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-view Back Bar OR Unified Search + M3 Single-Row Filter Chips */}
        {activeSubView !== 'list' ? (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => {
                setPendingOverride(null);
                setActiveSubView('list');
              }}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-800 dark:text-[#E3E3E3] text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Fleet List</span>
            </button>
          </div>
        ) : (
          <div className="mt-2 space-y-1.5">
            {/* Unified Search + 1-Tap Broker Paste + Free Toggle (M3 Compact 36dp) */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#9AA0A6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (smartPasteRaw) setSmartPasteRaw('');
                  }}
                  placeholder="Search car, driver, plate or paste broker text…"
                  className="w-full h-9 text-xs bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] focus:border-blue-500 dark:focus:border-[#A8C7FA] focus:bg-white dark:focus:bg-[#1E1F20] rounded-lg pl-8 pr-7 py-1.5 outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSmartPasteRaw('');
                      searchInputRef.current?.focus({ preventScroll: true });
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 dark:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] flex items-center justify-center"
                    aria-label="Clear search"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleClipboardSmartPaste}
                title="Paste broker WhatsApp text (plate, name, mobile) from clipboard"
                className="h-9 px-2.5 rounded-lg bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-800 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-blue-700 dark:text-[#A8C7FA]" />
                <span className="hidden sm:inline">Paste</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFreeOnly((prev) => {
                    const next = !prev;
                    setLiveStatus(next ? `Showing ${activeFreeCount} free options only.` : 'Showing all options.');
                    return next;
                  });
                }}
                aria-pressed={freeOnly}
                className={`h-9 px-2.5 rounded-lg text-xs font-semibold border transition shrink-0 flex items-center gap-1 ${
                  freeOnly
                    ? 'bg-emerald-50 dark:bg-emerald-950/55 text-emerald-900 dark:text-emerald-200 border-emerald-500'
                    : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-300 dark:border-[#4A4E52] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
                }`}
              >
                {freeOnly && <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />}
                <span>Free ({activeFreeCount})</span>
              </button>
            </div>

            {/* Single-Row Official M3 32dp Filter Chips (Matched trip vehicle pinned first!) */}
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1" role="group" aria-label="Filter fleet">
              {orderedFilterChips.map((chip) => {
                if (chip.id === 'COMPANY' && companyCars.length === 0) return null;
                const isActive = activeFilter === chip.id;
                const isTripMatch = Boolean(tripVehicleFilter.filterId !== 'ALL' && chip.id === tripVehicleFilter.filterId);
                const count = chipCounts[chip.id];
                let baseLabel = chip.label;
                if (isTripMatch && strictModelActive) {
                  if (tripVehicleFilter.strictModelKeyword === 'urbania') {
                    baseLabel = tripVehicleFilter.strictSeatCount ? `${tripVehicleFilter.strictSeatCount}S Urbania` : 'Urbania';
                  } else if (tripVehicleFilter.strictModelKeyword === 'hycross') {
                    baseLabel = 'Hycross';
                  } else if (tripVehicleFilter.strictSeatCount) {
                    baseLabel = `${tripVehicleFilter.strictSeatCount}S ${chip.label}`;
                  }
                }
                const chipLabel =
                  chip.id === 'ACTING'
                    ? baseLabel
                    : typeof count === 'number'
                    ? `${baseLabel} (${count})`
                    : baseLabel;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setActiveFilter(chip.id);
                      setStrictModelActive(
                        chip.id === tripVehicleFilter.filterId &&
                          Boolean(tripVehicleFilter.strictModelKeyword || tripVehicleFilter.strictSeatCount)
                      );
                      setSwappingCarId(null);
                      setPendingOverride(null);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-[11.5px] font-semibold border transition shrink-0 inline-flex items-center gap-1 ${
                      isActive
                        ? 'bg-blue-50 dark:bg-[#0842A0]/40 text-blue-900 dark:text-[#D3E3FD] border-blue-400 dark:border-[#A8C7FA]'
                        : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
                    }`}
                  >
                    {isActive && <Check className="w-3 h-3 text-blue-700 dark:text-[#A8C7FA]" />}
                    <span>{chipLabel}</span>
                    {!isActive && isTripMatch && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 dark:bg-[#A8C7FA]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* SINGLE FULL-HEIGHT SCROLLABLE BODY (M3 Compact Density) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-2 sm:px-4 space-y-1.5 bg-slate-50/70 dark:bg-[#242628]/70">
        {/* INSTANT SMART PASTE CARD (Appears only when broker text is pasted via button or search box) */}
        {activeSubView === 'list' && parsedBrokerPaste.hasAny && (
          <div className="bg-blue-50/90 dark:bg-[#0842A0]/25 border border-blue-300 dark:border-[#A8C7FA]/50 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-[#D3E3FD]">
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Broker Details Detected</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSmartPasteRaw('');
                  if (effectivePasteSource === searchQuery.trim()) setSearchQuery('');
                }}
                className="w-7 h-7 rounded-full bg-white/80 dark:bg-[#1E1F20] text-slate-600 dark:text-[#C4C7C5] flex items-center justify-center"
                aria-label="Clear pasted broker text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {parsedBrokerPaste.plate && (
                <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-white dark:bg-[#1E1F20] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52]">
                  {parsedBrokerPaste.plate}
                </span>
              )}
              {parsedBrokerPaste.driverName && (
                <span className="font-semibold px-2 py-0.5 rounded-md bg-blue-100 dark:bg-[#0842A0]/45 text-blue-950 dark:text-[#D3E3FD]">
                  {parsedBrokerPaste.driverName}
                </span>
              )}
              {parsedBrokerPaste.phone && (
                <span className="font-mono font-semibold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200">
                  {parsedBrokerPaste.phone}
                </span>
              )}
              {parsedBrokerPaste.vehicle && (
                <span className="font-medium px-2 py-0.5 rounded-md bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5]">
                  {parsedBrokerPaste.vehicle}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSmartPasteAssign(true)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#D3E3FD] dark:text-[#062E6F] text-white text-xs font-bold transition"
              >
                {parsedBrokerPaste.phone ? 'Save to Fleet & Assign' : 'Assign Now'}
              </button>
              {parsedBrokerPaste.phone && (
                <button
                  type="button"
                  onClick={() => handleSmartPasteAssign(false)}
                  className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#1E1F20] hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-800 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52] text-xs font-bold transition"
                >
                  Once Only
                </button>
              )}
            </div>
          </div>
        )}

        {/* UNIFIED FLEET LIST (Own Company Cars + Attached Cars in ONE clean scannable list!) */}
        {activeSubView === 'list' && activeFilter !== 'ACTING' && (
          <>
            {filteredFleetEntries.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6] space-y-2">
                <p className="font-semibold text-slate-700 dark:text-[#C4C7C5]">
                  {(() => {
                    const baseChipLabel =
                      VEHICLE_FILTER_CHIPS.find((c) => c.id === activeFilter)?.label || 'matching';
                    const chipLabel =
                      activeStrictKeyword === 'urbania'
                        ? activeStrictSeatCount
                          ? `${activeStrictSeatCount}S Urbania`
                          : 'Urbania'
                        : activeStrictKeyword === 'hycross'
                        ? 'Hycross'
                        : activeStrictSeatCount
                        ? `${activeStrictSeatCount}S ${baseChipLabel}`
                        : baseChipLabel;
                    if (searchQuery.trim()) {
                      return activeFilter === 'ALL'
                        ? `No vehicles matching "${searchQuery.trim()}".`
                        : `No ${chipLabel} options matching "${searchQuery.trim()}".`;
                    }
                    return activeFilter === 'ALL'
                      ? 'No matching vehicles found.'
                      : `No ${chipLabel} options found in fleet.`;
                  })()}
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {otherInCategoryCount > 0 && !searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setStrictModelActive(false)}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-[#0842A0]/35 text-blue-800 dark:text-[#D3E3FD] font-bold"
                    >
                      {activeFilter === 'Tempo Traveller'
                        ? `Show Other Tempo / Van (${otherInCategoryCount})`
                        : `Show Other Innova (${otherInCategoryCount})`}
                    </button>
                  )}
                  {activeFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilter('ALL');
                        setStrictModelActive(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-[#0842A0]/35 text-blue-800 dark:text-[#D3E3FD] font-bold"
                    >
                      {searchAllMatchesCount > 0
                        ? `Show ${searchAllMatchesCount} in All Cars`
                        : `Show All Cars (${unifiedFleetEntries.length})`}
                    </button>
                  )}
                  {freeOnly && (
                    <button
                      type="button"
                      onClick={() => setFreeOnly(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#282A2C] text-slate-800 dark:text-[#E3E3E3] font-bold"
                    >
                      Include Busy
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredFleetEntries.map((item, idx) => {
                  const isTopBestMatch =
                    idx === 0 &&
                    !searchQuery.trim() &&
                    item.conflict.level === 'clear' &&
                    item.matchesTripVehicle;

                  if (item.kind === 'company') {
                    const { car, pairedDriver, vehicleConflict, pairedDriverConflict, conflict, matchesTripVehicle, lastDroveThisCar } = item;
                    const isSwapping = swappingCarId === car.id;
                    const swapQ = swapSearch.trim().toLowerCase();
                    const swapCandidates = isSwapping
                      ? allDriverEntries.filter(({ driver: d }) => {
                          if (!swapQ) return true;
                          return `${d.name || ''} ${d.phone || ''}`.toLowerCase().includes(swapQ);
                        })
                      : [];

                    return (
                      <div
                        key={item.id}
                        className={`px-2.5 py-2 rounded-xl border space-y-1.5 transition ${
                          conflict.level === 'overlap'
                            ? 'border-red-300 dark:border-red-800/60 bg-red-50/40 dark:bg-red-950/25'
                            : isTopBestMatch
                            ? 'border-blue-300 dark:border-[#A8C7FA]/45 bg-blue-50/40 dark:bg-[#0842A0]/15'
                            : 'border-slate-200 dark:border-[#3C4043] bg-white dark:bg-[#1E1F20]'
                        }`}
                      >
                        {/* Row 1: Vehicle + Own Car tag + Status */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[13px] text-slate-900 dark:text-[#E3E3E3] leading-tight">
                                {formatCompactVehicleChip(car.vehicle)}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200/80 dark:border-[#3C4043] leading-none">
                                Own Car
                              </span>
                              {isTopBestMatch && (
                                <span className="text-[10px] font-semibold text-blue-700 dark:text-[#A8C7FA]">
                                  · Recommended
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11.5px]">
                              {car.plate && (
                                <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-[#C4C7C5]">
                                  {car.plate}
                                </span>
                              )}
                              <span className="text-slate-400 dark:text-[#5F6368]">·</span>
                              <span className="font-semibold text-slate-800 dark:text-[#E3E3E3] truncate">
                                {pairedDriver ? pairedDriver.name : 'Pick driver'}
                              </span>
                              {lastDroveThisCar && (
                                <span className="text-[10px] text-slate-500 dark:text-[#9AA0A6]">(last drove)</span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSwappingCarId(isSwapping ? null : car.id);
                                  setSwapSearch('');
                                }}
                                className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-700 dark:text-[#C4C7C5]"
                              >
                                <RefreshCw className="w-2.5 h-2.5" />
                                <span>Swap</span>
                                {isSwapping ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                              </button>
                            </div>
                          </div>
                          {renderStatusBadge(conflict)}
                        </div>

                        {/* Inline Expandable Driver Swapper (Progressive Disclosure — only opens when needed!) */}
                        {isSwapping && (
                          <div className="bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl p-2 space-y-1.5">
                            <input
                              type="search"
                              value={swapSearch}
                              onChange={(e) => setSwapSearch(e.target.value)}
                              placeholder="Filter driver for this car…"
                              className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] text-xs outline-none focus:border-blue-500"
                            />
                            <div className="max-h-40 overflow-y-auto space-y-1">
                              {swapCandidates.slice(0, 12).map(({ driver: cand, conflict: candConf }) => {
                                const isPicked = pairedDriver?.id === cand.id;
                                return (
                                  <button
                                    key={cand.id}
                                    type="button"
                                    onClick={() => {
                                      setCompanyDriverOverrides((prev) => ({ ...prev, [car.id]: cand.id }));
                                      setSwappingCarId(null);
                                      setPendingOverride(null);
                                    }}
                                    className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 text-xs transition ${
                                      isPicked
                                        ? 'bg-blue-100 dark:bg-[#0842A0]/45 text-blue-950 dark:text-[#D3E3FD] font-bold'
                                        : 'bg-white dark:bg-[#1E1F20] hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-800 dark:text-[#E3E3E3]'
                                    }`}
                                  >
                                    <span className="truncate">
                                      {cand.name}{' '}
                                      {cand.phone && (
                                        <span className="font-mono text-[11px] text-slate-500 dark:text-[#9AA0A6]">
                                          · {cand.phone}
                                        </span>
                                      )}
                                    </span>
                                    {renderStatusBadge(candConf)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Row 2: Compact M3 32dp 1-Tap Actions */}
                        <div className="flex items-center gap-1.5">
                          {pairedDriver?.phone ? (
                            <>
                              <a
                                href={`tel:${pairedDriver.phone}`}
                                className="h-8 px-2.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1"
                                title={`Call ${pairedDriver.name}`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>Call</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleSendWaOffer(pairedDriver, car.vehicle, car.plate)}
                                className="h-8 px-2.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Offer</span>
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              if (!pairedDriver) {
                                setSwappingCarId(car.id);
                                return;
                              }
                              const warnings = [];
                              if (vehicleConflict.level === 'overlap') {
                                warnings.push(
                                  `${formatCompactVehicleChip(car.vehicle)} is busy ${formatConflictUntil(vehicleConflict.conflicts[0])}`.trim()
                                );
                              }
                              if (pairedDriverConflict.level === 'overlap') {
                                warnings.push(
                                  `${pairedDriver.name} is busy ${formatConflictUntil(pairedDriverConflict.conflicts[0])}`.trim()
                                );
                              }
                              if (!matchesTripVehicle && tripCategoryNormalized) {
                                warnings.push(
                                  `Class mismatch: Trip booked ${formatCompactVehicleChip(trip.vehicle)}, selected ${formatCompactVehicleChip(car.vehicle)}`
                                );
                              }
                              requestAssignWithGuardrails({
                                payload: {
                                  driverName: pairedDriver.name,
                                  driverPhone: pairedDriver.phone,
                                  vehicleNumber: car.plate
                                },
                                warnings
                              });
                            }}
                            className={`flex-1 h-8 px-3 rounded-lg text-[11.5px] font-bold flex items-center justify-center transition ${
                              conflict.level === 'overlap'
                                ? 'bg-red-600 hover:bg-red-700 text-white'
                                : isTopBestMatch
                                ? 'bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#D3E3FD] text-white dark:text-[#062E6F]'
                                : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#34373B] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52]'
                            }`}
                          >
                            {conflict.level === 'overlap' ? 'Override & Assign' : 'Assign'}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // Attached Owner-Driver Card (Compact M3 Neutral Palette)
                  const { driver: d, matchesTripVehicle, areaMatch, conflict } = item;
                  const firstC = conflict.conflicts[0];
                  return (
                    <div
                      key={item.id}
                      className={`px-2.5 py-2 rounded-xl border space-y-1.5 transition ${
                        conflict.level === 'overlap'
                          ? 'border-red-300 dark:border-red-800/60 bg-red-50/40 dark:bg-red-950/25'
                          : isTopBestMatch
                          ? 'border-blue-300 dark:border-[#A8C7FA]/45 bg-blue-50/40 dark:bg-[#0842A0]/15'
                          : conflict.level === 'tight'
                          ? 'border-amber-300 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/25'
                          : 'border-slate-200 dark:border-[#3C4043] bg-white dark:bg-[#1E1F20]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[13px] text-slate-900 dark:text-[#E3E3E3] truncate leading-tight">
                              {d.name}
                            </span>
                            {d.vehicle && (
                              <span
                                title={d.vehicle}
                                className="text-[10.5px] font-medium text-slate-600 dark:text-[#C4C7C5] bg-slate-100 dark:bg-[#282A2C] px-1.5 py-0.5 rounded leading-none"
                              >
                                {formatCompactVehicleChip(d.vehicle)}
                              </span>
                            )}
                            {isTopBestMatch && (
                              <span className="text-[10px] font-semibold text-blue-700 dark:text-[#A8C7FA]">
                                · Recommended
                              </span>
                            )}
                            {areaMatch && (
                              <span className="text-[10px] font-medium text-slate-600 dark:text-[#C4C7C5]">
                                · Near {d.area}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {d.plate && (
                              <span className="text-[11px] font-mono font-semibold text-slate-700 dark:text-[#C4C7C5]">
                                {d.plate}
                              </span>
                            )}
                            {d.plate && d.phone && (
                              <span className="text-slate-400 dark:text-[#5F6368]">·</span>
                            )}
                            {d.phone && (
                              <span className="text-[11px] font-mono text-slate-500 dark:text-[#9AA0A6]">{d.phone}</span>
                            )}
                          </div>
                        </div>
                        {renderStatusBadge(conflict)}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {d.phone ? (
                          <a
                            href={`tel:${d.phone}`}
                            className="h-8 px-2.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleSendWaOffer(d)}
                          className="h-8 px-2.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Offer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const warnings = [];
                            if (conflict.level === 'overlap') {
                              const until = formatConflictUntil(firstC);
                              warnings.push(
                                `${d.name} overlaps with ${firstC?.trip?.customerName || 'booked trip'} ${until}`.trim()
                              );
                            }
                            if (!matchesTripVehicle && tripCategoryNormalized && d.vehicle) {
                              warnings.push(
                                `Class mismatch: Trip booked ${formatCompactVehicleChip(trip.vehicle)}, driver has ${formatCompactVehicleChip(d.vehicle)}`
                              );
                            }
                            requestAssignWithGuardrails({
                              payload: {
                                driverName: d.name,
                                driverPhone: d.phone,
                                vehicleNumber: d.plate
                              },
                              warnings
                            });
                          }}
                          className={`flex-1 h-8 px-3 rounded-lg text-[11.5px] font-bold flex items-center justify-center transition ${
                            conflict.level === 'overlap'
                              ? 'bg-red-600 hover:bg-red-700 text-white'
                              : isTopBestMatch
                              ? 'bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#D3E3FD] text-white dark:text-[#062E6F]'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#34373B] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52]'
                          }`}
                        >
                          {conflict.level === 'overlap' ? 'Override' : 'Assign'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ACTING DRIVER LIST (Only when 'Acting' filter chip is selected) */}
        {activeSubView === 'list' && activeFilter === 'ACTING' && (
          <>
            <div className="text-xs text-slate-600 dark:text-[#C4C7C5] bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-xl px-3 py-2">
              Customer&apos;s own car — driver assigned without vehicle plate.
            </div>
            {filteredActingEntries.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6]">
                No matching drivers found. Tap <strong>+ New</strong> below to add an acting driver.
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredActingEntries.map(({ driver: d, conflict }) => {
                  const firstC = conflict.conflicts[0];
                  return (
                    <div
                      key={d.id}
                      className={`px-2.5 py-2 rounded-xl border space-y-1.5 ${
                        conflict.level === 'overlap'
                          ? 'border-red-300 dark:border-red-700/60 bg-red-50/40 dark:bg-red-950/35'
                          : 'border-slate-200 dark:border-[#3C4043] bg-white dark:bg-[#1E1F20]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[13px] text-slate-900 dark:text-[#E3E3E3] truncate leading-tight">{d.name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6] font-mono mt-0.5">{d.phone || 'No phone'}</div>
                        </div>
                        {renderStatusBadge(conflict)}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {d.phone ? (
                          <a
                            href={`tel:${d.phone}`}
                            className="h-8 px-2.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleSendWaOffer(d)}
                          className="h-8 px-2.5 rounded-lg bg-transparent hover:bg-slate-100 dark:hover:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] border border-slate-200 dark:border-[#3C4043] text-[11.5px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Offer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const warnings =
                              conflict.level === 'overlap'
                                ? [`${d.name} already has an overlapping duty ${formatConflictUntil(firstC)}`.trim()]
                                : [];
                            requestAssignWithGuardrails({
                              payload: {
                                driverName: d.name,
                                driverPhone: d.phone,
                                vehicleNumber: ''
                              },
                              warnings
                            });
                          }}
                          className={`flex-1 h-8 px-3 rounded-lg text-[11.5px] font-bold flex items-center justify-center transition ${
                            conflict.level === 'overlap'
                              ? 'bg-red-600 hover:bg-red-700 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#34373B] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52]'
                          }`}
                        >
                          {conflict.level === 'overlap' ? 'Override' : 'Assign'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* DEDICATED FULL-HEIGHT SUB-VIEW: ADD NEW VEHICLE / DRIVER */}
        {activeSubView === 'quickAdd' && (
          <form id="assign-quick-add-form" onSubmit={handleQuickAddSubmit} className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-[#C4C7C5]">Driver / Vehicle Type</span>
              <ContactPickerControl
                contacts={savedContacts}
                onImportedContactsChange={onImportedContactsChange}
                showToast={showToast}
                defaultFilter="Phonebook"
                buttonLabel="Phonebook"
                onSelect={({ name, phone }) => {
                  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
                  if (name) setNewName(name);
                  if (digits) setNewPhone(digits);
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-[#282A2C] p-1 rounded-xl">
              {[
                { id: 'company', label: 'Own Car' },
                { id: 'owner', label: 'Attached Car' },
                { id: 'acting', label: 'Acting Driver' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setQuickAddType(t.id)}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition ${
                    quickAddType === t.id
                      ? 'bg-blue-50 dark:bg-[#0842A0]/40 text-blue-900 dark:text-[#D3E3FD] shadow-xs ring-1 ring-blue-300 dark:ring-[#A8C7FA]/50'
                      : 'text-slate-600 dark:text-[#C4C7C5] hover:text-slate-900 dark:hover:text-[#E3E3E3]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-[#9AA0A6] mb-1">
                Quick Paste (Optional)
              </label>
              <input
                type="text"
                placeholder="Paste WhatsApp line (e.g. Ramesh 9876543210 TN09AB1234)"
                onChange={(e) => handlePasteDriverText(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 bg-slate-50 dark:bg-[#242628] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                  {quickAddType === 'company'
                    ? 'Label / Default Driver *'
                    : quickAddType === 'acting'
                    ? 'Driver Name *'
                    : 'Owner-Driver Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter name"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">
                  {quickAddType === 'company' ? 'Phone (Optional)' : '10-Digit Mobile *'}
                </label>
                <input
                  type="tel"
                  required={quickAddType !== 'company'}
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                  placeholder="9876543210"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono"
                />
              </div>

              {quickAddType !== 'acting' && (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Vehicle Model</label>
                    <input
                      type="text"
                      list="assign-drv-models"
                      value={newVehicle}
                      onChange={(e) => setNewVehicle(e.target.value)}
                      placeholder="e.g. Innova Crysta"
                      className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm"
                    />
                    <datalist id="assign-drv-models">
                      {ALL_STANDARDIZED_MODELS.map((m) => (
                        <option key={m.model} value={m.model} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Registration Plate</label>
                    <input
                      type="text"
                      value={newPlate}
                      onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                      onBlur={(e) => setNewPlate(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                      placeholder="TN 01 AB 1234"
                      className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono uppercase"
                    />
                  </div>
                </>
              )}
            </div>
          </form>
        )}

        {/* DEDICATED FULL-HEIGHT SUB-VIEW: MANUAL ENTRY */}
        {activeSubView === 'manual' && (
          <form id="assign-manual-form" onSubmit={handleConfirmManual} className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-4 space-y-3">
            <p className="text-xs text-slate-600 dark:text-[#C4C7C5]">
              One-off assignment without adding to your saved fleet roster.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Driver Name *</label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Enter driver name"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] mb-1">Vehicle Plate (Optional)</label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    onBlur={(e) => setVehicleNumber(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                    placeholder="TN 01 AB 1234"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-[#1E1F20] border border-slate-300 dark:border-[#4A4E52] rounded-xl text-sm font-mono uppercase"
                  />
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* ULTRA-SLIM PINNED FOOTER */}
      <div className="shrink-0 bg-white dark:bg-[#1E1F20] border-t border-slate-200 dark:border-[#3C4043] px-3.5 py-2 sm:px-4 pb-safe space-y-1.5">
        {/* Inline Soft-Warning Confirmation Strip (Replaces blocking window.confirm!) */}
        {pendingOverride && (
          <div
            role="alert"
            className="bg-amber-50 dark:bg-amber-950/60 border border-amber-400 dark:border-amber-700 rounded-xl p-2.5 space-y-2"
          >
            <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span className="font-semibold leading-snug">{pendingOverride.message}</span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border border-slate-300 dark:border-[#4A4E52] text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = pendingOverride.payload;
                  setPendingOverride(null);
                  onAssign(p);
                }}
                className="min-h-[36px] px-3.5 rounded-lg bg-amber-700 hover:bg-amber-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-bold"
              >
                Assign Anyway
              </button>
            </div>
          </div>
        )}

        {/* Inline Office Fuel Advance Strip (When Toggled) */}
        {showFuelAdv && (
          <div className="bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <label htmlFor="assign-office-fuel" className="font-bold text-amber-950 dark:text-amber-200">
              Office Fuel Advance (₹)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                ref={fuelInputRef}
                id="assign-office-fuel"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                value={officeFuelAdvance}
                onChange={(e) => setOfficeFuelAdvance(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                className="w-24 bg-white dark:bg-[#1E1F20] text-slate-900 dark:text-[#E3E3E3] font-mono font-bold text-sm px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/60 text-center"
              />
              <button
                type="button"
                onClick={() => setShowFuelAdv(false)}
                className="min-h-[34px] px-2.5 rounded-lg bg-amber-900 text-white text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {activeSubView === 'quickAdd' && (
          <div className="flex gap-2">
            {onSaveNewDriverOnly && (
              <button
                type="button"
                onClick={handleQuickAddSaveOnly}
                className="flex-1 min-h-[46px] py-2 px-3 bg-white dark:bg-[#1E1F20] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-900 dark:text-[#E3E3E3] border border-slate-300 dark:border-[#4A4E52] text-xs font-bold rounded-xl"
              >
                Save to Fleet Only
              </button>
            )}
            <button
              type="submit"
              form="assign-quick-add-form"
              className="flex-1 min-h-[46px] py-2 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#D3E3FD] text-white dark:text-[#062E6F] text-sm font-bold rounded-xl"
            >
              Save &amp; Assign Now
            </button>
          </div>
        )}

        {activeSubView === 'manual' && (
          <button
            type="submit"
            form="assign-manual-form"
            className="w-full min-h-[46px] bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#D3E3FD] text-white dark:text-[#062E6F] rounded-xl text-sm font-bold"
          >
            {isChanging ? 'Update Driver' : 'Confirm & Assign'}
          </button>
        )}

        {/* Uniform Low-Emphasis Secondary Utility Row */}
        {activeSubView === 'list' && (
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPendingOverride(null);
                setQuickAddType(
                  activeFilter === 'COMPANY' ? 'company' : activeFilter === 'ACTING' ? 'acting' : 'owner'
                );
                setActiveSubView('quickAdd');
              }}
              className="h-8 px-1.5 rounded-lg text-[11px] font-bold border bg-slate-50 dark:bg-[#242628] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">New</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFuelAdv((prev) => {
                  const next = !prev;
                  if (next) {
                    window.requestAnimationFrame(() => fuelInputRef.current?.focus({ preventScroll: true }));
                  }
                  return next;
                });
              }}
              className={`h-8 px-1.5 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1 ${
                showFuelAdv || Number(officeFuelAdvance) > 0
                  ? 'bg-amber-50 dark:bg-amber-950/45 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700/60'
                  : 'bg-slate-50 dark:bg-[#242628] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043]'
              }`}
            >
              <Fuel className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {Number(officeFuelAdvance) > 0 ? `₹${officeFuelAdvance}` : 'Fuel'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingOverride(null);
                setActiveSubView('manual');
              }}
              className="h-8 px-1.5 rounded-lg text-[11px] font-bold border bg-slate-50 dark:bg-[#242628] hover:bg-slate-100 dark:hover:bg-[#303235] text-slate-700 dark:text-[#C4C7C5] border-slate-200 dark:border-[#3C4043] flex items-center justify-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Manual</span>
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
