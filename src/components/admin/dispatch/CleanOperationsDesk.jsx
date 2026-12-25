import React, { useState, useEffect, useMemo, lazy, Suspense, useRef } from 'react';
import {
  LayoutGrid,
  Users,
  Settings,
  RefreshCw,
  Lock,
  Plus,
  Search,
  Trash2,
  Phone,
  CheckCircle2,
  ClipboardPaste,
  Bot,
  Calculator,
  FilePlus2,
  MessageSquareText,
  MessageCircle,
  QrCode,
  Upload,
  CalendarDays,
  UserCircle2,
  ChevronRight,
  ArrowLeft,
  X,
  Activity,
  Star,
  Menu,
  ArrowUp,
  ArrowDown,
  Sun,
  Moon,
  Monitor
} from 'lucide-react';
import TripCard from './TripCard.jsx';
import { DEFAULT_TURNAROUND_BUFFER_MINS, getVehicleTripsForDate, getVehicleMatchKey } from '../../../utils/vehicleCalendarHelper.js';
import { getStandardAdvanceForVehicle } from '../../../utils/tripSchema.js';

// Lazy-loaded heavy tabs & modals (cuts initial mobile JS payload dramatically)
const ContactPickerControl = lazy(() => import('../ContactPickerControl.jsx'));
const MobileDispatchCopilot = lazy(() => import('../MobileDispatchCopilot.jsx'));
const FastQuoteDesk = lazy(() => import('../FastQuoteDesk.jsx'));
const DirectBookingIntakeForm = lazy(() => import('../DirectBookingIntakeForm.jsx'));
const FleetDirectoryDesk = lazy(() => import('../FleetDirectoryDesk.jsx'));
const PasteQuoteModal = lazy(() => import('./PasteQuoteModal.jsx'));
const AssignDriverModal = lazy(() => import('./AssignDriverModal.jsx'));
const EditTripModal = lazy(() => import('./EditTripModal.jsx'));
const CompleteTripModal = lazy(() => import('./CompleteTripModal.jsx'));
const QuickRepliesModal = lazy(() => import('./QuickRepliesModal.jsx'));
const CustomerOfferControl = lazy(() => import('./CustomerOfferControl.jsx'));
const VehicleCalendarView = lazy(() => import('./VehicleCalendarView.jsx'));

function LazyFallback({ label = 'Loading…' }) {
  return (
    <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] p-6 text-center text-xs font-bold text-slate-500 dark:text-[#9AA0A6] animate-pulse">
      {label}
    </div>
  );
}

function DirectBookingWithTariff(props) {
  const [tariff, setTariff] = useState(null);
  useEffect(() => {
    import('../../../data/tariff_config.json').then((m) => setTariff(m.default || m));
  }, []);
  if (!tariff) return <LazyFallback label="Loading booking form…" />;
  return <DirectBookingIntakeForm {...props} tariffConfig={tariff} />;
}
import {
  PIN_KEY,
  PIN_REMEMBER_UNTIL_KEY,
  PIN_REMEMBER_DAYS,
  GOOGLE_SHEET_URL_KEY,
  LOCAL_TRIPS_KEY,
  DELETED_TRIP_IDS_KEY,
  DRIVERS_STORAGE_KEY,
  DELETED_DRIVER_IDS_KEY,
  GOOGLE_REVIEW_URL,
  DEFAULT_GOOGLE_SHEET_URL,
  SYNC_OUTBOX_KEY,
  OFFICE_QR_STORAGE_KEY,
  ACTIVE_ADMIN_KEY,
  ADMIN_NAMES_KEY,
  TURNAROUND_BUFFER_KEY,
  DEFAULT_ADMIN_NAMES,
  isAutoWebsiteLead,
  sanitizeSheetUrl,
  normalizeIdKey,
  loadJsonArray,
  saveJsonArray,
  loadDeletedIds,
  markDeletedId,
  generateCloseToken,
  buildDriverCloseUrl,
  computeTripClosingMath,
  decodeRemoteTrips,
  decodeRemoteDrivers,
  mergeTripsByTimestamp,
  postWithOutbox,
  flushOutbox,
  buildSheetTripPayload
} from './dispatchStore.js';
import {
  getTodayIsoIST,
  isTripActiveOnDate,
  normalizeManifestStatus,
  parseTripPickupTimestampIST,
  getTripSortTimestampIST,
  compareTripsByUpcomingNext,
  shouldAutoMoveToOnTrip,
  buildWhatsAppUrl,
  buildCustomerConfirmationWA,
  buildEnhancedDriverDutySlipWA,
  buildDriverCloseLinkWA,
  buildCustomerFinalBillAndReviewWA,
  buildFollowUpReminderWA,
  computeCustomerDiscount,
  findLastCustomerOffer
} from '../../../utils/adminBookingHelper.js';
import { loadImportedContacts, buildUnifiedContactsList } from '../../../utils/contactBookHelper.js';
import {
  ALL_STANDARDIZED_MODELS,
  formatIndianPlateNumber,
  normalizeVehicleCategory
} from '../../../data/chennaiFleetStandards.js';

export default function CleanOperationsDesk() {
  const [isUnlocked, setIsUnlocked] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      const until = Number(window.localStorage?.getItem(PIN_REMEMBER_UNTIL_KEY) || 0);
      if (until > Date.now()) return true;
      if (window.sessionStorage?.getItem(PIN_KEY) === 'true') return true;
    } catch (_) {}
    return false;
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  const resolveInitialTab = () => {
    if (typeof window === 'undefined') return 'dispatch';
    const hash = String(window.location.hash || '').replace(/^#/, '').toLowerCase();
    if (hash === 'calendar') return 'calendar';
    if (hash === 'fleet' || hash === 'drivers') return 'drivers';
    if (hash === 'quotes' || hash === 'quote') return 'quotes';
    if (hash === 'copilot') return 'copilot';
    if (hash === 'new-booking') return 'new-booking';
    if (hash === 'more' || hash === 'settings') return 'settings';
    return 'dispatch';
  };

  const [activeTab, setActiveTab] = useState(resolveInitialTab); // Primary: 'dispatch' | 'calendar' | 'drivers' | 'settings'; Sub: 'quotes' | 'copilot' | 'new-booking'
  const [fleetSubTab, setFleetSubTab] = useState(() =>
    typeof window !== 'undefined' && window.location.hash === '#fleet-attachments' ? 'directory' : 'roster'
  );
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showFabMenu, setShowFabMenu] = useState(false);
  const [showMobileDrawer, setShowMobileDrawer] = useState(false);
  const [showAddFleetModal, setShowAddFleetModal] = useState(false);
  const [tripsSegment, setTripsSegment] = useState('action'); // 'action' | 'active' | 'closed'
  const [themePref, setThemePref] = useState(() => {
    if (typeof window === 'undefined') return 'system';
    try {
      const saved = window.localStorage?.getItem('kt_admin_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch (_) {}
    return 'system';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const resolved = themePref === 'dark' || (themePref === 'system' && mq.matches) ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', resolved);
      document.documentElement.style.colorScheme = resolved;
      const csMeta = document.getElementById('kt-color-scheme-meta');
      if (csMeta) csMeta.setAttribute('content', themePref === 'system' ? 'light dark' : resolved);
      const meta = document.getElementById('kt-theme-color-meta');
      if (meta) meta.setAttribute('content', resolved === 'dark' ? '#1E1F20' : '#FFFFFF');
    };
    applyTheme();
    try {
      if (themePref === 'system') {
        window.localStorage?.removeItem('kt_admin_theme');
      } else {
        window.localStorage?.setItem('kt_admin_theme', themePref);
      }
    } catch (_) {}
    const onSystemChange = () => {
      if (themePref === 'system') applyTheme();
    };
    const onStorage = (e) => {
      if (e.key === 'kt_admin_theme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setThemePref(next);
      }
    };
    mq.addEventListener?.('change', onSystemChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener?.('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [themePref]);

  const cycleTheme = () => {
    setThemePref((prev) => (prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system'));
  };

  const lastSyncRef = useRef(0);
  const [adminNames, setAdminNames] = useState(() => {
    const saved = loadJsonArray(ADMIN_NAMES_KEY);
    return saved.length === 3 ? saved : DEFAULT_ADMIN_NAMES;
  });
  const [activeAdmin, setActiveAdmin] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_ADMIN_NAMES[0];
    try {
      return window.localStorage?.getItem(ACTIVE_ADMIN_KEY) || DEFAULT_ADMIN_NAMES[0];
    } catch (_) {
      return DEFAULT_ADMIN_NAMES[0];
    }
  });
  const [turnaroundBufferMins, setTurnaroundBufferMins] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_TURNAROUND_BUFFER_MINS;
    try {
      const val = Number(window.localStorage?.getItem(TURNAROUND_BUFFER_KEY));
      return Number.isFinite(val) && val >= 30 ? val : DEFAULT_TURNAROUND_BUFFER_MINS;
    } catch (_) {
      return DEFAULT_TURNAROUND_BUFFER_MINS;
    }
  });
  const [mobileStage, setMobileStage] = useState('Confirmed'); // 'Quotation' | 'Confirmed' | 'On Trip' | 'Completed'
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'tomorrow' | 'needs_cab'
  const [hideClosed, setHideClosed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [googleSheetUrl, setGoogleSheetUrl] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_GOOGLE_SHEET_URL;
    return sanitizeSheetUrl(localStorage.getItem(GOOGLE_SHEET_URL_KEY));
  });
  const [sheetInputUrl, setSheetInputUrl] = useState(googleSheetUrl);
  const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'synced' | 'error'
  const [syncMessage, setSyncMessage] = useState('');

  const [trips, setTrips] = useState(() => {
    const deletedSet = new Set(loadDeletedIds(DELETED_TRIP_IDS_KEY));
    return loadJsonArray(LOCAL_TRIPS_KEY).filter(
      (t) => !isAutoWebsiteLead(t) && !deletedSet.has(normalizeIdKey(t?.id))
    );
  });

  const [drivers, setDrivers] = useState(() => {
    const deletedSet = new Set(loadDeletedIds(DELETED_DRIVER_IDS_KEY));
    return loadJsonArray(DRIVERS_STORAGE_KEY).filter((d) => !deletedSet.has(normalizeIdKey(d?.id)));
  });

  const [importedContacts, setImportedContacts] = useState(() => loadImportedContacts());

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [assigningTrip, setAssigningTrip] = useState(null);
  const [editingTrip, setEditingTrip] = useState(null);
  const [completingTrip, setCompletingTrip] = useState(null);
  const [postAssignTrip, setPostAssignTrip] = useState(null);
  const [confirmingQuoteTrip, setConfirmingQuoteTrip] = useState(null);
  const [confirmAdvInput, setConfirmAdvInput] = useState('');
  const [confirmBaseFareInput, setConfirmBaseFareInput] = useState('');
  const [confirmFareInput, setConfirmFareInput] = useState('');
  const [confirmOffer, setConfirmOffer] = useState({
    discountType: 'none',
    discountValue: 0,
    discountKm: 0,
    discountAmount: 0,
    discountLabel: ''
  });

  // Quick Add Driver in Drivers Tab
  const [newDrvType, setNewDrvType] = useState('owner'); // 'company' | 'owner' | 'acting'
  const [newDrvName, setNewDrvName] = useState('');
  const [newDrvPhone, setNewDrvPhone] = useState('');
  const [newDrvVehicle, setNewDrvVehicle] = useState('Swift Dzire');
  const [newDrvPlate, setNewDrvPlate] = useState('');

  // Office Payment QR Image (synced to Supabase for Driver Close Links)
  const [officeQrUrl, setOfficeQrUrl] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage?.getItem(OFFICE_QR_STORAGE_KEY) || '';
    } catch (_) {
      return '';
    }
  });
  const [qrSaving, setQrSaving] = useState(false);

  const [toast, setToast] = useState(null);
  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  // Persist locally on every state change
  useEffect(() => {
    saveJsonArray(LOCAL_TRIPS_KEY, trips);
  }, [trips]);

  useEffect(() => {
    saveJsonArray(DRIVERS_STORAGE_KEY, drivers);
  }, [drivers]);

  const savedContacts = useMemo(
    () => buildUnifiedContactsList(trips, drivers, importedContacts),
    [trips, drivers, importedContacts]
  );

  // Safe background sync from Supabase via /api/admin/dispatch (respects tombstones + newer local edits)
  const syncFromSheet = async (urlOverride = null) => {
    const url = sanitizeSheetUrl(urlOverride || googleSheetUrl);
    if (!url) return;
    setSyncStatus('syncing');
    try {
      await flushOutbox(url);
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`);
      const data = await res.json();
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || 'Sync unavailable');
      }
      if (data && Array.isArray(data.trips)) {
        const deletedTripsSet = new Set(loadDeletedIds(DELETED_TRIP_IDS_KEY));
        data.trips.forEach((row) => {
          if (row?.id && deletedTripsSet.has(normalizeIdKey(row.id))) {
            postWithOutbox(url, { action: 'DELETE_TRIP', id: row.id });
          }
        });
        const remoteTrips = decodeRemoteTrips(data.trips, deletedTripsSet);
        setTrips((prev) =>
          mergeTripsByTimestamp(remoteTrips, prev, deletedTripsSet, (newerLocal) => {
            postWithOutbox(url, buildSheetTripPayload(newerLocal));
          })
        );
      }
      if (data && Array.isArray(data.drivers)) {
        const deletedDrvSet = new Set(loadDeletedIds(DELETED_DRIVER_IDS_KEY));
        const remoteDrivers = decodeRemoteDrivers(data.drivers, deletedDrvSet);
        setDrivers((prev) => {
          const byId = new Map(remoteDrivers.map((d) => [normalizeIdKey(d.id), d]));
          prev.forEach((d) => {
            const k = normalizeIdKey(d.id);
            if (deletedDrvSet.has(k)) return;
            const remote = byId.get(k);
            if (!remote) {
              byId.set(k, d);
              return;
            }
            const localTs = Date.parse(d.updatedAt || 0) || 0;
            const remoteTs = Date.parse(remote.updatedAt || 0) || 0;
            if (localTs > remoteTs) {
              byId.set(k, d);
              postWithOutbox(url, {
                action: 'SAVE_DRIVER',
                driver: {
                  ...d,
                  languages: Array.isArray(d.languages) ? d.languages.join(', ') : d.languages || 'Tamil'
                }
              });
            }
          });
          return Array.from(byId.values());
        });
      }
      if (data && data.settings && typeof data.settings.officeQrUrl === 'string') {
        const remoteQr = data.settings.officeQrUrl;
        setOfficeQrUrl(remoteQr);
        try {
          if (remoteQr) window.localStorage?.setItem(OFFICE_QR_STORAGE_KEY, remoteQr);
          else window.localStorage?.removeItem(OFFICE_QR_STORAGE_KEY);
        } catch (_) {}
      }
      setSyncStatus('synced');
      setSyncMessage('Synced');
    } catch (_) {
      setSyncStatus('error');
      setSyncMessage('Offline (local saved)');
    }
  };

  useEffect(() => {
    if (!isUnlocked) return;
    const runSync = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSyncRef.current < 10000) return;
      lastSyncRef.current = now;
      syncFromSheet();
    };
    runSync(true);
    const handleOnline = () => runSync(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') runSync(false);
    };
    const bgTimer = setInterval(() => {
      if (document.visibilityState === 'visible') runSync(false);
    }, 45000);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(bgTimer);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isUnlocked]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(resolveInitialTab());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Auto-move Confirmed trips with an assigned driver to On Trip at IST pickup time
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isUnlocked) return;
    const dueTrips = trips.filter((t) => shouldAutoMoveToOnTrip(t, nowTick));
    if (dueTrips.length === 0) return;

    const nowIso = new Date().toISOString();
    const dueIds = new Set(dueTrips.map((t) => normalizeIdKey(t.id)));
    const promoted = dueTrips.map((t) => ({
      ...t,
      manifestStatus: 'On Trip',
      startedAt: t.startedAt || nowIso,
      updatedAt: nowIso
    }));

    setTrips((prev) => {
      const next = prev.map((t) => {
        if (!dueIds.has(normalizeIdKey(t.id))) return t;
        return {
          ...t,
          manifestStatus: 'On Trip',
          startedAt: t.startedAt || nowIso,
          updatedAt: nowIso
        };
      });
      saveJsonArray(LOCAL_TRIPS_KEY, next);
      return next;
    });

    promoted.forEach((updated) => {
      postWithOutbox(googleSheetUrl, buildSheetTripPayload(updated));
    });

    showToast(
      dueTrips.length === 1
        ? `Auto-moved #${dueTrips[0].id} (${dueTrips[0].customerName}) to 3. On Trip!`
        : `Auto-moved ${dueTrips.length} trips to 3. On Trip!`
    );
  }, [isUnlocked, trips, nowTick, googleSheetUrl]);

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (String(pinInput).trim() === '2015') {
      setIsUnlocked(true);
      setPinError(false);
      setPinInput('');
      try {
        window.sessionStorage?.setItem(PIN_KEY, 'true');
        const expiry = Date.now() + PIN_REMEMBER_DAYS * 24 * 60 * 60 * 1000;
        window.localStorage?.setItem(PIN_REMEMBER_UNTIL_KEY, String(expiry));
      } catch (_) {}
    } else {
      setPinError(true);
      setTimeout(() => setPinInput(''), 350);
    }
  };

  const needsCabCount = useMemo(
    () =>
      trips.filter(
        (t) =>
          normalizeManifestStatus(t.manifestStatus) === 'Confirmed' &&
          !String(t.driverName || '').trim()
      ).length,
    [trips]
  );

  // Filtered trips
  const filteredTrips = useMemo(() => {
    const todayIso = getTodayIsoIST(0);
    const tomorrowIso = getTodayIsoIST(1);
    const q = searchQuery.trim().toLowerCase();

    return trips.filter((t) => {
      if (dateFilter === 'today' && !isTripActiveOnDate(t, todayIso)) return false;
      if (dateFilter === 'tomorrow' && !isTripActiveOnDate(t, tomorrowIso)) return false;
      if (
        dateFilter === 'needs_cab' &&
        !(
          normalizeManifestStatus(t.manifestStatus) === 'Confirmed' &&
          !String(t.driverName || '').trim()
        )
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${t.id || ''} ${t.customerName || ''} ${t.phone || ''} ${t.driverName || ''} ${t.driverPhone || ''} ${t.vehicleNumber || ''} ${t.pickupLocation || ''} ${t.dropLocation || ''} ${t.vehicle || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [trips, dateFilter, searchQuery]);

  const byStage = useMemo(() => {
    const map = { Quotation: [], Confirmed: [], 'On Trip': [], Completed: [] };
    filteredTrips.forEach((t) => {
      const s = normalizeManifestStatus(t.manifestStatus);
      const settled = Boolean(t.driverSettledOffline || t.commissionSettled);
      if (s === 'Completed' && hideClosed && settled && t.reviewSent) return;
      (map[s] || map.Confirmed).push(t);
    });
    map.Quotation.sort(compareTripsByUpcomingNext);
    map.Confirmed.sort(compareTripsByUpcomingNext);
    map['On Trip'].sort(compareTripsByUpcomingNext);
    map.Completed.sort((a, b) => {
      const aClosed = (a.driverSettledOffline || a.commissionSettled) && a.reviewSent ? 1 : 0;
      const bClosed = (b.driverSettledOffline || b.commissionSettled) && b.reviewSent ? 1 : 0;
      if (aClosed !== bClosed) return aClosed - bClosed;
      return getTripSortTimestampIST(b) - getTripSortTimestampIST(a);
    });
    return map;
  }, [filteredTrips, hideClosed]);

  // Actions
  const saveTrip = (trip) => {
    const key = normalizeIdKey(trip.id);
    const existingTrip = trips.find((t) => normalizeIdKey(t.id) === key);
    const isNew = !existingTrip;
    const withTs = {
      ...trip,
      bookedBy: trip.bookedBy || (isNew ? activeAdmin : existingTrip?.bookedBy || ''),
      updatedBy: activeAdmin,
      updatedAt: new Date().toISOString()
    };
    const prevStatus = existingTrip ? normalizeManifestStatus(existingTrip.manifestStatus) : '';
    const nextStatus = normalizeManifestStatus(withTs.manifestStatus);
    setTrips((prev) => {
      const exists = prev.some((t) => normalizeIdKey(t.id) === key);
      const next = exists ? prev.map((t) => (normalizeIdKey(t.id) === key ? withTs : t)) : [withTs, ...prev];
      saveJsonArray(LOCAL_TRIPS_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, buildSheetTripPayload(withTs));
  };

  const handleDeleteTrip = (id) => {
    if (!window.confirm('Delete this trip permanently?')) return;
    markDeletedId(id, DELETED_TRIP_IDS_KEY);
    const key = normalizeIdKey(id);
    setTrips((prev) => {
      const next = prev.filter((t) => normalizeIdKey(t.id) !== key);
      saveJsonArray(LOCAL_TRIPS_KEY, next);
      return next;
    });
    if (editingTrip && normalizeIdKey(editingTrip.id) === key) setEditingTrip(null);
    postWithOutbox(googleSheetUrl, { action: 'DELETE_TRIP', id });
    showToast('Trip deleted permanently.');
  };

  const handleAssignDriver = ({ driverName, driverPhone, vehicleNumber, officeFuelAdvance }) => {
    if (!assigningTrip) return;
    const fuelAdv = Math.max(0, Number(officeFuelAdvance) || 0);
    const alreadyOnTrip = normalizeManifestStatus(assigningTrip.manifestStatus) === 'On Trip';

    const updated = {
      ...assigningTrip,
      driverName,
      driverPhone,
      vehicleNumber,
      officeFuelAdvance: fuelAdv,
      closeToken: assigningTrip.closeToken || generateCloseToken(),
      manifestStatus: alreadyOnTrip ? 'On Trip' : 'Confirmed',
      ...(alreadyOnTrip && !assigningTrip.startedAt ? { startedAt: new Date().toISOString() } : {}),
      updatedAt: new Date().toISOString()
    };
    saveTrip(updated);
    setAssigningTrip(null);
    setPostAssignTrip(updated);
    showToast(`Assigned ${driverName}${vehicleNumber ? ` (${vehicleNumber})` : ''}!`);
  };

  const createOrUpdateDriverRecord = ({ name, phone, vehicle, plate, driverType = 'owner' }) => {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    const isCompany = driverType === 'company';
    const isActing = driverType === 'acting';
    const cleanPlate = isActing ? '' : formatIndianPlateNumber(plate) || String(plate || '').trim().toUpperCase();
    const cleanPlateKey = cleanPlate.replace(/\s+/g, '').toUpperCase();
    const cleanVehicle = isActing ? 'Acting Driver' : String(vehicle || '').trim() || 'Swift Dzire';

    const existing = drivers.find((d) => {
      const dPlateKey = String(d.plate || '').replace(/\s+/g, '').toUpperCase();
      const dPhone = String(d.phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPlateKey && dPlateKey) return dPlateKey === cleanPlateKey;
      if (cleanPlateKey && !dPlateKey) return false;
      if (!cleanPlateKey && dPlateKey) return false;
      return Boolean(cleanPhone && dPhone === cleanPhone && Boolean(d.isOwnVehicle) === isCompany);
    });

    const ownRanks = drivers
      .filter((d) => d.isOwnVehicle && (!existing || normalizeIdKey(d.id) !== normalizeIdKey(existing.id)))
      .map((d) => Number(d.priorityRank) || 9999)
      .filter((r) => r < 9999);

    const nowIso = new Date().toISOString();
    const drvRecord = existing
      ? {
          ...existing,
          name: name || existing.name,
          phone: cleanPhone || existing.phone,
          vehicle: cleanVehicle || existing.vehicle,
          category: isActing ? 'Acting Driver' : normalizeVehicleCategory(cleanVehicle || existing.vehicle || 'Swift Dzire'),
          plate: cleanPlate || existing.plate,
          partnerType: isCompany ? 'Company Own' : isActing ? 'Acting Driver' : existing.partnerType || 'Owner-Driver',
          isOwnVehicle: isCompany ? true : existing.isOwnVehicle,
          priorityRank:
            isCompany && !existing.isOwnVehicle
              ? ownRanks.length > 0
                ? Math.max(...ownRanks) + 1
                : 1
              : existing.priorityRank || 9999,
          updatedAt: nowIso
        }
      : {
          id: `DRV-${Date.now()}`,
          name,
          phone: cleanPhone,
          vehicle: cleanVehicle,
          category: isActing ? 'Acting Driver' : normalizeVehicleCategory(cleanVehicle),
          plate: cleanPlate,
          zone: 'South & OMR',
          languages: ['Tamil'],
          partnerType: isCompany ? 'Company Own' : isActing ? 'Acting Driver' : 'Owner-Driver',
          isOwnVehicle: isCompany,
          priorityRank: isCompany ? (ownRanks.length > 0 ? Math.max(...ownRanks) + 1 : 1) : 9999,
          createdAt: nowIso,
          updatedAt: nowIso
        };

    setDrivers((prev) => {
      const next = existing
        ? prev.map((d) => (d.id === existing.id ? drvRecord : d))
        : [drvRecord, ...prev];
      saveJsonArray(DRIVERS_STORAGE_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, {
      action: 'SAVE_DRIVER',
      driver: {
        ...drvRecord,
        languages: Array.isArray(drvRecord.languages) ? drvRecord.languages.join(', ') : drvRecord.languages || 'Tamil'
      }
    });
    return drvRecord;
  };

  const handleSaveNewDriverOnly = (payload) => {
    const drvRecord = createOrUpdateDriverRecord(payload);
    showToast(`Added ${drvRecord.name}${drvRecord.plate ? ` (${drvRecord.plate})` : ''} to Fleet!`);
    return drvRecord;
  };

  const handleSaveNewDriverAndAssign = ({ name, phone, vehicle, plate, officeFuelAdvance, driverType = 'owner' }) => {
    const drvRecord = createOrUpdateDriverRecord({ name, phone, vehicle, plate, driverType });
    handleAssignDriver({
      driverName: drvRecord.name,
      driverPhone: drvRecord.phone,
      vehicleNumber: drvRecord.plate,
      officeFuelAdvance
    });
  };

  const handleStartTrip = (trip) => {
    saveTrip({
      ...trip,
      closeToken: trip.closeToken || generateCloseToken(),
      manifestStatus: 'On Trip',
      startedAt: trip.startedAt || new Date().toISOString()
    });
    showToast(`Trip #${trip.id} is now On Trip.`);
  };

  const ensureTripCloseLink = async (trip) => {
    const token = trip.closeToken || generateCloseToken();
    const nowIso = new Date().toISOString();
    const updatedTrip = {
      ...trip,
      closeToken: token,
      updatedAt: nowIso
    };
    const key = normalizeIdKey(updatedTrip.id);
    setTrips((prev) => {
      const next = prev.map((t) => (normalizeIdKey(t.id) === key ? updatedTrip : t));
      saveJsonArray(LOCAL_TRIPS_KEY, next);
      return next;
    });
    const synced = await postWithOutbox(googleSheetUrl, buildSheetTripPayload(updatedTrip));
    const closeUrl = buildDriverCloseUrl(updatedTrip.id, token);
    return { updatedTrip, closeUrl, synced };
  };

  const handleSendCloseLink = async (trip) => {
    if (!trip.driverPhone) {
      showToast('Add driver phone number first.', 'error');
      setAssigningTrip(trip);
      return;
    }
    const { updatedTrip, closeUrl, synced } = await ensureTripCloseLink(trip);
    window.open(buildWhatsAppUrl(updatedTrip.driverPhone, buildDriverCloseLinkWA(updatedTrip, closeUrl)), '_blank');
    showToast(
      synced
        ? `Close link sent to ${updatedTrip.driverName || 'driver'}!`
        : 'Close link opened (offline — will sync when online)',
      synced ? 'success' : 'error'
    );
  };

  const handleCopyCloseLink = async (trip) => {
    const { closeUrl, synced } = await ensureTripCloseLink(trip);
    try {
      await navigator.clipboard.writeText(closeUrl);
      showToast(synced ? 'Driver close link copied!' : 'Link copied (sync pending — offline)');
      return true;
    } catch (_) {
      showToast('Could not copy link automatically.', 'error');
      return false;
    }
  };

  const handleUploadOfficeQr = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrSaving(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 600;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let out = canvas.toDataURL('image/webp', 0.85);
            if (!out.startsWith('data:image/webp') || out.length > 260000) {
              out = canvas.toDataURL('image/jpeg', 0.82);
            }
            resolve(out);
          };
          img.onerror = () => reject(new Error('Invalid image file'));
          img.src = String(reader.result || '');
        };
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });

      setOfficeQrUrl(dataUrl);
      try {
        window.localStorage?.setItem(OFFICE_QR_STORAGE_KEY, dataUrl);
      } catch (_) {}
      const ok = await postWithOutbox(googleSheetUrl, { action: 'SAVE_OFFICE_QR', officeQrUrl: dataUrl });
      showToast(ok ? 'Office QR saved & live on Driver Close Links!' : 'QR saved locally (sync pending)');
    } catch (err) {
      showToast(err?.message || 'Could not process QR image.', 'error');
    } finally {
      setQrSaving(false);
      e.target.value = '';
    }
  };

  const handleClearOfficeQr = async () => {
    setQrSaving(true);
    setOfficeQrUrl('');
    try {
      window.localStorage?.removeItem(OFFICE_QR_STORAGE_KEY);
    } catch (_) {}
    await postWithOutbox(googleSheetUrl, { action: 'SAVE_OFFICE_QR', officeQrUrl: '' });
    setQrSaving(false);
    showToast('Office QR removed.');
  };

  const handleSendDutySlip = (trip) => {
    if (!trip.driverPhone) {
      showToast('Add driver phone number first.', 'error');
      setAssigningTrip(trip);
      return;
    }
    const math = computeTripClosingMath(trip);
    window.open(buildWhatsAppUrl(trip.driverPhone, buildEnhancedDriverDutySlipWA(trip, math)), '_blank', 'noopener,noreferrer');
  };

  const handleSendGuestInfo = (trip) => {
    if (!trip.phone) {
      showToast('Customer phone missing.', 'error');
      setEditingTrip(trip);
      return;
    }
    const math = computeTripClosingMath(trip);
    window.open(buildWhatsAppUrl(trip.phone, buildCustomerConfirmationWA(trip, math)), '_blank', 'noopener,noreferrer');
  };

  const handleSendQuoteReminder = (trip) => {
    if (!trip.phone) {
      showToast('Customer phone missing.', 'error');
      return;
    }
    window.open(buildWhatsAppUrl(trip.phone, buildFollowUpReminderWA(trip)), '_blank', 'noopener,noreferrer');
  };

  const handleTogglePaid = (trip) => {
    const next = !(trip.driverSettledOffline || trip.commissionSettled);
    const nowIso = new Date().toISOString();
    saveTrip({
      ...trip,
      driverSettledOffline: next,
      commissionSettled: next,
      driverSettledAt: next ? nowIso : '',
      commissionSettledAt: next ? nowIso : ''
    });
    showToast(next ? 'Driver Settled Offline ✓' : 'Marked Driver Pending');
  };

  const handleSendReview = (trip) => {
    if (!trip.phone) {
      showToast('Customer phone missing.', 'error');
      return;
    }
    const math = computeTripClosingMath(trip);
    const msg = buildCustomerFinalBillAndReviewWA(trip, math, GOOGLE_REVIEW_URL);
    window.open(buildWhatsAppUrl(trip.phone, msg), '_blank');
    saveTrip({ ...trip, reviewSent: true, reviewSentAt: new Date().toISOString() });
  };

  const handleConfirmQuoteSubmit = (e, assignAfter = false) => {
    if (e) e.preventDefault();
    if (!confirmingQuoteTrip) return;
    const fare = Number(confirmFareInput) || 0;
    const baseFare = Number(confirmBaseFareInput) || fare;
    const adv = Number(confirmAdvInput) || 0;
    const hasDiscount = confirmOffer.discountType !== 'none' && Number(confirmOffer.discountAmount) > 0;
    const confirmedTrip = {
      ...confirmingQuoteTrip,
      quotedFare: hasDiscount ? baseFare : Number(confirmingQuoteTrip.quotedFare) || 0,
      agreedRate: fare,
      advance: adv,
      balance: Math.max(0, fare - adv),
      discountType: hasDiscount ? confirmOffer.discountType : 'none',
      discountValue: hasDiscount ? Number(confirmOffer.discountValue) || 0 : 0,
      discountKm: hasDiscount ? Number(confirmOffer.discountKm) || 0 : 0,
      discountAmount: hasDiscount ? Number(confirmOffer.discountAmount) || 0 : 0,
      discountLabel: hasDiscount ? confirmOffer.discountLabel || '' : '',
      manifestStatus: 'Confirmed'
    };
    saveTrip(confirmedTrip);
    setConfirmingQuoteTrip(null);
    if (assignAfter) {
      setAssigningTrip(confirmedTrip);
    } else {
      showToast('Confirmed & moved to Needs Driver!');
    }
  };

  const handleAddDriverTab = (e) => {
    e.preventDefault();
    const cleanPhone = newDrvPhone.replace(/\D/g, '').slice(-10);
    const isActing = newDrvType === 'acting';
    const isCompany = newDrvType === 'company';
    if (!newDrvName.trim() || (!isCompany && cleanPhone.length < 10)) {
      showToast(isCompany ? 'Enter Vehicle / Label Name' : 'Enter Name & 10-digit Phone', 'error');
      return false;
    }
    const ownRanks = drivers
      .filter((d) => d.isOwnVehicle)
      .map((d) => Number(d.priorityRank) || 9999)
      .filter((r) => r < 9999);
    const drv = {
      id: `DRV-${Date.now()}`,
      name: newDrvName.trim(),
      phone: cleanPhone,
      vehicle: isActing ? 'Acting Driver' : newDrvVehicle.trim() || 'Swift Dzire',
      category: isActing
        ? 'Acting Driver'
        : normalizeVehicleCategory(newDrvVehicle || 'Swift Dzire'),
      plate: isActing ? '' : formatIndianPlateNumber(newDrvPlate) || newDrvPlate.trim().toUpperCase(),
      zone: 'South & OMR',
      languages: ['Tamil'],
      partnerType: isCompany ? 'Company Own' : isActing ? 'Acting Driver' : 'Owner-Driver',
      isOwnVehicle: isCompany,
      priorityRank: isCompany ? (ownRanks.length > 0 ? Math.max(...ownRanks) + 1 : 1) : 9999,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setDrivers((prev) => {
      const next = [drv, ...prev];
      saveJsonArray(DRIVERS_STORAGE_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, { action: 'SAVE_DRIVER', driver: { ...drv, languages: 'Tamil' } });
    setNewDrvName('');
    setNewDrvPhone('');
    setNewDrvPlate('');
    showToast(`Added ${drv.name} to Fleet!`);
    return true;
  };

  const handleDeleteDriver = (id) => {
    if (!window.confirm('Remove this driver from roster?')) return;
    markDeletedId(id, DELETED_DRIVER_IDS_KEY);
    setDrivers((prev) => {
      const next = prev.filter((d) => normalizeIdKey(d.id) !== normalizeIdKey(id));
      saveJsonArray(DRIVERS_STORAGE_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, { action: 'DELETE_DRIVER', id });
    showToast('Driver removed.');
  };

  const persistDriverRecord = (drvRecord) => {
    setDrivers((prev) => {
      const exists = prev.some((d) => normalizeIdKey(d.id) === normalizeIdKey(drvRecord.id));
      const next = exists
        ? prev.map((d) => (normalizeIdKey(d.id) === normalizeIdKey(drvRecord.id) ? drvRecord : d))
        : [drvRecord, ...prev];
      saveJsonArray(DRIVERS_STORAGE_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, {
      action: 'SAVE_DRIVER',
      driver: {
        ...drvRecord,
        languages: Array.isArray(drvRecord.languages)
          ? drvRecord.languages.join(', ')
          : drvRecord.languages || 'Tamil'
      }
    });
  };

  const findOrBuildDriverForVehicle = (v) => {
    const byId = v.driverId
      ? drivers.find((d) => normalizeIdKey(d.id) === normalizeIdKey(v.driverId))
      : null;
    if (byId) return byId;
    const byKey = drivers.find(
      (d) => getVehicleMatchKey({ plate: d.plate, phone: d.phone, name: d.name }) === v.key
    );
    if (byKey) return byKey;
    return {
      id: `DRV-${Date.now()}`,
      name: v.driverName || v.vehicle || 'Company Driver',
      phone: String(v.driverPhone || '').replace(/\D/g, '').slice(-10),
      vehicle: v.vehicle || 'Cab',
      category: v.category || normalizeVehicleCategory(v.vehicle || ''),
      plate: formatIndianPlateNumber(v.plate) || String(v.plate || '').trim().toUpperCase(),
      zone: 'South & OMR',
      languages: ['Tamil'],
      partnerType: 'Company Own',
      isOwnVehicle: false,
      priorityRank: 9999,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  };

  const handleToggleOwnVehicle = (v) => {
    const existing = findOrBuildDriverForVehicle(v);
    const nextOwn = !Boolean(existing.isOwnVehicle);
    const ownRanks = drivers
      .filter((d) => d.isOwnVehicle && normalizeIdKey(d.id) !== normalizeIdKey(existing.id))
      .map((d) => Number(d.priorityRank) || 9999)
      .filter((r) => r < 9999);
    const nextRank = nextOwn ? (ownRanks.length > 0 ? Math.max(...ownRanks) + 1 : 1) : 9999;
    const updated = {
      ...existing,
      isOwnVehicle: nextOwn,
      priorityRank: nextRank,
      partnerType: nextOwn ? 'Company Own' : existing.partnerType || 'Owner-Driver',
      updatedAt: new Date().toISOString()
    };
    persistDriverRecord(updated);
    showToast(
      nextOwn
        ? `Pinned ${updated.plate || updated.vehicle} as ★ Own Company Car!`
        : `Unpinned ${updated.plate || updated.vehicle} from Own Cars.`
    );
  };

  const handleSwapVehiclePriority = (v, direction, visibleRoster = []) => {
    const idx = visibleRoster.findIndex((item) => item.key === v.key);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= visibleRoster.length) return;

    const aItem = visibleRoster[idx];
    const bItem = visibleRoster[swapIdx];
    const aDrv = findOrBuildDriverForVehicle(aItem);
    const bDrv = findOrBuildDriverForVehicle(bItem);

    // Assign clean sequential ranks based on current visible order, then swap the pair
    const nowIso = new Date().toISOString();
    const rankA = swapIdx + 1;
    const rankB = idx + 1;

    const updatedA = { ...aDrv, priorityRank: rankA, updatedAt: nowIso };
    const updatedB = { ...bDrv, priorityRank: rankB, updatedAt: nowIso };

    setDrivers((prev) => {
      const map = new Map(prev.map((d) => [normalizeIdKey(d.id), d]));
      map.set(normalizeIdKey(updatedA.id), updatedA);
      map.set(normalizeIdKey(updatedB.id), updatedB);
      const next = Array.from(map.values());
      saveJsonArray(DRIVERS_STORAGE_KEY, next);
      return next;
    });
    [updatedA, updatedB].forEach((drv) => {
      postWithOutbox(googleSheetUrl, {
        action: 'SAVE_DRIVER',
        driver: {
          ...drv,
          languages: Array.isArray(drv.languages) ? drv.languages.join(', ') : drv.languages || 'Tamil'
        }
      });
    });
    showToast(`Swapped order: ${updatedA.plate || updatedA.vehicle} ↔ ${updatedB.plate || updatedB.vehicle}`);
  };

  // PIN Lock Screen
  if (!isUnlocked) {
    return (
      <div className="min-h-[100dvh] bg-slate-100 dark:bg-[#131314] flex items-center justify-center p-4">
        <form
          onSubmit={handlePinSubmit}
          className="bg-white dark:bg-[#1E1F20] rounded-3xl p-6 max-w-xs w-full shadow-lg border border-slate-200 dark:border-[#3C4043] space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-[#0842A0]/50 text-blue-700 dark:text-[#A8C7FA] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-extrabold text-lg text-slate-900 dark:text-[#E3E3E3]">Kalidass Ops Desk</h1>
            <p className="text-xs text-slate-500 dark:text-[#9AA0A6]">Enter 4-digit Admin PIN</p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinInput}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinInput(v);
              if (v.length === 4 && v === '2015') {
                setIsUnlocked(true);
                window.sessionStorage?.setItem(PIN_KEY, 'true');
                window.localStorage?.setItem(
                  PIN_REMEMBER_UNTIL_KEY,
                  String(Date.now() + PIN_REMEMBER_DAYS * 86400000)
                );
              }
            }}
            placeholder="••••"
            className={`w-full text-center text-2xl tracking-[0.5em] font-mono font-bold py-3 rounded-xl border ${
              pinError
                ? 'border-red-500 bg-red-50 dark:bg-red-950/50 dark:border-red-500/80 dark:text-red-200'
                : 'border-slate-300 bg-slate-50 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3]'
            }`}
          />
          <button
            type="submit"
            className="w-full min-h-[48px] bg-blue-600 text-white font-bold text-sm rounded-xl"
          >
            Unlock Dispatch
          </button>
        </form>
      </div>
    );
  }

  const todayIso = getTodayIsoIST(0);

  // Clean 3-segment grouping for fast industrial Trips execution
  const tripsBySegment = useMemo(() => {
    const action = []; // Quotes + Confirmed needing car
    const active = []; // Confirmed with car + On Trip
    const closed = []; // Completed
    for (const t of filteredTrips) {
      const s = normalizeManifestStatus(t.manifestStatus);
      const hasCar = Boolean(String(t.driverName || '').trim() || String(t.vehicleNumber || '').trim());
      if (s === 'Completed') {
        const settled = Boolean(t.driverSettledOffline || t.commissionSettled);
        if (hideClosed && settled && t.reviewSent) continue;
        closed.push(t);
      } else if (s === 'Quotation' || (s === 'Confirmed' && !hasCar)) {
        action.push(t);
      } else {
        active.push(t);
      }
    }
    action.sort(compareTripsByUpcomingNext);
    active.sort(compareTripsByUpcomingNext);
    closed.sort((a, b) => {
      const aClosed = (a.driverSettledOffline || a.commissionSettled) && a.reviewSent ? 1 : 0;
      const bClosed = (b.driverSettledOffline || b.commissionSettled) && b.reviewSent ? 1 : 0;
      if (aClosed !== bClosed) return aClosed - bClosed;
      return getTripSortTimestampIST(b) - getTripSortTimestampIST(a);
    });
    return { action, active, closed };
  }, [filteredTrips, hideClosed]);

  const activeScreenTitle = (() => {
    switch (activeTab) {
      case 'calendar':
        return 'Vehicle Calendar';
      case 'drivers':
        return 'Fleet & Drivers';
      case 'settings':
        return 'Tools & Settings';
      case 'quotes':
        return 'Rate & Quote';
      case 'copilot':
        return 'AI Co-Pilot';
      case 'new-booking':
        return 'New Booking';
      default:
        return 'Kalidass Trips';
    }
  })();

  const isSubScreen = activeTab === 'quotes' || activeTab === 'copilot' || activeTab === 'new-booking';
  const pendingOutboxCount = loadJsonArray(SYNC_OUTBOX_KEY).length;

  const renderTripCard = (trip) => (
    <TripCard
      key={trip.id}
      trip={trip}
      onConfirmAdvance={(t) => {
        const origFare =
          Number(t.quotedFare) > Number(t.agreedRate)
            ? Number(t.quotedFare)
            : Number(t.agreedRate) || 0;
        setConfirmingQuoteTrip(t);
        setConfirmBaseFareInput(origFare ? String(origFare) : '');
        setConfirmFareInput(String(t.agreedRate || ''));
        setConfirmAdvInput(
          String(
            Number(t.advance) > 0
              ? t.advance
              : t.suggestedAdvance || getStandardAdvanceForVehicle(t.vehicle)
          )
        );
        setConfirmOffer({
          discountType: t.discountType || 'none',
          discountValue: Number(t.discountValue) || 0,
          discountKm: Number(t.discountKm) || 0,
          discountAmount: Number(t.discountAmount) || 0,
          discountLabel: t.discountLabel || ''
        });
      }}
      onAssignDriver={(t) => setAssigningTrip(t)}
      onStartTrip={handleStartTrip}
      onCompleteTrip={(t) => setCompletingTrip(t)}
      onSendCloseLink={handleSendCloseLink}
      onEditTrip={(t) => setEditingTrip(t)}
      onSendDutySlip={handleSendDutySlip}
      onSendGuestInfo={handleSendGuestInfo}
      onSendQuoteReminder={handleSendQuoteReminder}
      onTogglePaid={handleTogglePaid}
      onSendReview={handleSendReview}
    />
  );

  return (
    <div className="min-h-[100dvh] bg-slate-100 dark:bg-[#131314] text-slate-900 dark:text-[#E3E3E3] pb-24 md:pb-8 transition-colors duration-150">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-3 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold text-white ${
            toast.type === 'error' ? 'bg-red-600' : 'bg-slate-800 dark:bg-[#E3E3E3] dark:text-[#1E1F20]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Slim Google Material 3 Surface Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#1E1F20]/95 backdrop-blur-sm text-slate-900 dark:text-[#E3E3E3] px-3 sm:px-5 py-2.5 border-b border-slate-200/90 dark:border-[#3C4043] shadow-2xs transition-colors">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isSubScreen ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] text-slate-700 dark:text-[#C4C7C5] flex items-center justify-center shrink-0 transition"
                aria-label="Back to More"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowMobileDrawer(true)}
                className="md:hidden w-9 h-9 -ml-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] border border-slate-200/80 dark:border-[#3C4043] flex items-center justify-center shrink-0 transition"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5 text-slate-700 dark:text-[#E3E3E3]" />
              </button>
            )}
            <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-[#E3E3E3] truncate">
              {activeScreenTitle}
            </span>
            <button
              type="button"
              onClick={() => syncFromSheet()}
              className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200/80 dark:bg-[#282A2C] dark:hover:bg-[#33363A] border border-slate-200 dark:border-[#3C4043] text-[10px] font-bold shrink-0 transition"
              title="Tap to sync with Supabase"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  syncStatus === 'syncing'
                    ? 'bg-amber-500 animate-pulse'
                    : syncStatus === 'error'
                    ? 'bg-red-500'
                    : 'bg-emerald-500'
                }`}
              />
              <span className="text-slate-700 dark:text-[#C4C7C5]">
                {syncStatus === 'syncing'
                  ? 'Syncing'
                  : pendingOutboxCount > 0
                  ? `${pendingOutboxCount} Pending`
                  : syncStatus === 'error'
                  ? 'Offline'
                  : 'Live'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={cycleTheme}
              className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] text-slate-700 dark:text-[#C4C7C5] border border-slate-200/80 dark:border-[#3C4043] flex items-center justify-center gap-1.5 text-[11px] font-bold transition"
              title={`Theme: ${themePref === 'system' ? 'System (Auto)' : themePref === 'dark' ? 'Dark' : 'Light'} — tap to switch`}
              aria-label={`Switch theme (current: ${themePref})`}
            >
              {themePref === 'system' ? (
                <Monitor className="w-3.5 h-3.5" />
              ) : themePref === 'dark' ? (
                <Moon className="w-3.5 h-3.5 text-[#A8C7FA]" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              )}
              <span className="hidden sm:inline capitalize">{themePref}</span>
            </button>

            {activeTab === 'dispatch' && (
              <button
                type="button"
                onClick={() => {
                  setShowSearchBar((v) => !v);
                  if (showSearchBar) setSearchQuery('');
                }}
                className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center transition ${
                  showSearchBar || searchQuery
                    ? 'bg-[#D3E3FD] text-[#041E49] border border-blue-200 dark:bg-[#0842A0]/70 dark:text-[#D3E3FD] dark:border-[#A8C7FA]/30'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] text-slate-700 dark:text-[#C4C7C5] border border-slate-200/80 dark:border-[#3C4043]'
                }`}
                aria-label="Search trips"
              >
                {showSearchBar ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="hidden sm:flex min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0B57D0] hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#C2D7FC] text-white dark:text-[#062E6F] text-xs font-extrabold items-center gap-1.5 shadow-xs transition"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>+ Paste Quote</span>
            </button>
          </div>
        </div>

        {/* Desktop 4-Tab Nav (Google M3 Tonal Active Pill) */}
        <div className="hidden md:flex max-w-7xl mx-auto mt-2 gap-1.5">
          {[
            { id: 'dispatch', label: 'Trips', icon: LayoutGrid, badge: tripsBySegment.action.length },
            { id: 'calendar', label: 'Calendar', icon: CalendarDays, badge: needsCabCount },
            { id: 'drivers', label: `Fleet (${drivers.length})`, icon: Users, badge: 0 },
            { id: 'settings', label: 'More & Tools', icon: Settings, badge: 0 }
          ].map((nav) => {
            const Icon = nav.icon;
            const active =
              activeTab === nav.id || (nav.id === 'settings' && isSubScreen);
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#0842A0]/70 dark:text-[#D3E3FD]'
                    : 'text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-100 dark:hover:bg-[#282A2C] hover:text-slate-900 dark:hover:text-[#E3E3E3]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{nav.label}</span>
                {nav.badge > 0 && (
                  <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-900 border border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800/60">
                    {nav.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-3 sm:p-5 space-y-3">
        {activeTab === 'calendar' && (
          <Suspense fallback={<LazyFallback label="Loading Vehicle Calendar…" />}>
            <VehicleCalendarView
              trips={trips}
              drivers={drivers}
              activeAdmin={activeAdmin}
              bufferMinutes={turnaroundBufferMins}
              onBufferMinutesChange={(mins) => {
                setTurnaroundBufferMins(mins);
                try {
                  window.localStorage?.setItem(TURNAROUND_BUFFER_KEY, String(mins));
                } catch (_) {}
              }}
              onSaveTrip={(trip) => saveTrip(trip)}
              onEditTrip={(trip) => setEditingTrip(trip)}
              onAssignTrip={(trip) => setAssigningTrip(trip)}
              onOpenPasteModal={() => setShowPasteModal(true)}
              onToggleOwnVehicle={handleToggleOwnVehicle}
              onSwapVehiclePriority={handleSwapVehiclePriority}
              showToast={showToast}
            />
          </Suspense>
        )}

        {activeTab === 'dispatch' && (
          <>
            {/* Expandable Search Bar (Mobile) / Inline (Desktop) */}
            {(showSearchBar || searchQuery) && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search guest, phone, ID, driver, plate..."
                  className="w-full min-h-[42px] pl-9 pr-9 py-2 bg-white dark:bg-[#1E1F20] text-slate-900 dark:text-[#E3E3E3] border border-blue-300 dark:border-[#A8C7FA]/50 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-500 dark:focus:border-[#A8C7FA] shadow-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-[#9AA0A6] dark:hover:text-[#E3E3E3]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Compact 3 Date Filter Pills (Google M3 Tonal Filter Chips) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: 'tomorrow', label: 'Tomorrow' }
                ].map((df) => (
                  <button
                    key={df.id}
                    type="button"
                    onClick={() => setDateFilter(df.id)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold whitespace-nowrap border transition ${
                      dateFilter === df.id
                        ? 'bg-[#D3E3FD] text-[#041E49] border-blue-200 dark:bg-[#0842A0]/70 dark:text-[#D3E3FD] dark:border-[#A8C7FA]/30'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-[#1E1F20] dark:text-[#C4C7C5] dark:border-[#3C4043] dark:hover:bg-[#282A2C]'
                    }`}
                  >
                    {df.label}
                  </button>
                ))}
              </div>
              {tripsSegment === 'closed' && (
                <button
                  type="button"
                  onClick={() => setHideClosed((v) => !v)}
                  className={`md:hidden min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition ${
                    hideClosed
                      ? 'bg-[#D3E3FD] text-[#041E49] border-blue-200 dark:bg-[#0842A0]/70 dark:text-[#D3E3FD] dark:border-[#A8C7FA]/30'
                      : 'bg-white text-slate-600 border-slate-200 dark:bg-[#1E1F20] dark:text-[#C4C7C5] dark:border-[#3C4043]'
                  }`}
                >
                  {hideClosed ? 'Settled Hidden' : 'Hide Settled'}
                </button>
              )}
            </div>

            {/* Mobile 3-Segment Switcher (< md) */}
            <div className="grid grid-cols-3 gap-1.5 md:hidden sticky top-[54px] z-20 bg-slate-100/95 dark:bg-[#131314]/95 backdrop-blur-xs py-1">
              {[
                { id: 'action', label: 'Action', count: tripsBySegment.action.length, dot: 'bg-amber-500' },
                { id: 'active', label: 'Active', count: tripsBySegment.active.length, dot: 'bg-blue-600' },
                { id: 'closed', label: 'Closed', count: tripsBySegment.closed.length, dot: 'bg-emerald-600' }
              ].map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setTripsSegment(seg.id)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition ${
                    tripsSegment === seg.id
                      ? 'bg-[#D3E3FD] text-[#041E49] border-blue-200 dark:bg-[#0842A0]/70 dark:text-[#D3E3FD] dark:border-[#A8C7FA]/30 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 dark:bg-[#1E1F20] dark:text-[#C4C7C5] dark:border-[#3C4043]'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${seg.dot}`} />
                  <span>{seg.label}</span>
                  <span className="text-[11px] opacity-80">({seg.count})</span>
                </button>
              ))}
            </div>

            {/* 3-Column Board on Desktop, Single Segment on Mobile */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: 'action',
                  title: '1. Needs Action (Quotes & No Car)',
                  dot: 'bg-amber-500',
                  list: tripsBySegment.action,
                  empty: 'All caught up! No pending quotes or unassigned trips.'
                },
                {
                  id: 'active',
                  title: '2. Upcoming & On Trip',
                  dot: 'bg-blue-600',
                  list: tripsBySegment.active,
                  empty: 'No assigned or live trips in this filter.'
                },
                {
                  id: 'closed',
                  title: '3. Closed & Settlement',
                  dot: 'bg-emerald-600',
                  list: tripsBySegment.closed,
                  empty: 'No completed trips to settle.'
                }
              ].map((col) => {
                const isSearching = Boolean(searchQuery.trim());
                const visibleOnMobile = isSearching ? col.list.length > 0 : tripsSegment === col.id;
                return (
                  <section
                    key={col.id}
                    className={`${visibleOnMobile ? 'block' : 'hidden'} md:block space-y-2.5`}
                  >
                    <div
                      className={`${
                        isSearching ? 'flex' : 'hidden md:flex'
                      } items-center justify-between bg-white dark:bg-[#1E1F20] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#3C4043]`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                        <h2 className="font-bold text-xs text-slate-800 dark:text-[#E3E3E3] uppercase">{col.title}</h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {col.id === 'closed' && (
                          <button
                            type="button"
                            onClick={() => setHideClosed((v) => !v)}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition ${
                              hideClosed
                                ? 'bg-[#D3E3FD] text-[#041E49] border-blue-200 dark:bg-[#0842A0]/70 dark:text-[#D3E3FD] dark:border-[#A8C7FA]/30'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-[#282A2C] dark:text-[#C4C7C5] dark:border-[#3C4043] dark:hover:bg-[#33363A]'
                            }`}
                          >
                            {hideClosed ? 'Settled Hidden' : 'Hide Settled'}
                          </button>
                        )}
                        <span className="text-xs font-mono font-bold text-slate-600 dark:text-[#C4C7C5]">{col.list.length}</span>
                      </div>
                    </div>

                    {col.list.length === 0 ? (
                      <div className="bg-white/70 dark:bg-[#1E1F20]/70 border border-dashed border-slate-300 dark:border-[#3C4043] rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6]">
                        {col.empty}
                      </div>
                    ) : (
                      <div className="space-y-2">{col.list.map(renderTripCard)}</div>
                    )}
                  </section>
                );
              })}

              {searchQuery.trim() && filteredTrips.length === 0 && (
                <div className="md:hidden bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-[#9AA0A6]">
                  No trips match &ldquo;{searchQuery}&rdquo;
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'drivers' && (
          <div className="space-y-3 max-w-5xl mx-auto">
            {/* Fleet Header: 2 Sub-Tabs + Clean "+ Add" Button */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="grid grid-cols-2 gap-1 bg-white dark:bg-[#1E1F20] p-1 rounded-2xl border border-slate-200 dark:border-[#3C4043]">
                <button
                  type="button"
                  onClick={() => setFleetSubTab('roster')}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold transition ${
                    fleetSubTab === 'roster'
                      ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#0842A0]/75 dark:text-[#D3E3FD]'
                      : 'text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
                  }`}
                >
                  Roster ({drivers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFleetSubTab('directory')}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold transition ${
                    fleetSubTab === 'directory'
                      ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#0842A0]/75 dark:text-[#D3E3FD]'
                      : 'text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
                  }`}
                >
                  Attachments
                </button>
              </div>
              {fleetSubTab === 'roster' && (
                <button
                  type="button"
                  onClick={() => setShowAddFleetModal(true)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#0B57D0] hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#C2D7FC] text-white dark:text-[#062E6F] text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Car / Driver</span>
                </button>
              )}
            </div>

            {fleetSubTab === 'directory' ? (
              <Suspense fallback={<LazyFallback label="Loading Fleet Directory & Attachments…" />}>
                <FleetDirectoryDesk />
              </Suspense>
            ) : (
              <div className="space-y-2 max-w-3xl">
                {(() => {
                  const sortedDrivers = [...drivers].sort((a, b) => {
                    if (Boolean(a.isOwnVehicle) !== Boolean(b.isOwnVehicle)) {
                      return a.isOwnVehicle ? -1 : 1;
                    }
                    const rA = Number(a.priorityRank) || 9999;
                    const rB = Number(b.priorityRank) || 9999;
                    if (rA !== rB) return rA - rB;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                  });
                  const rosterRefs = sortedDrivers.map((d) => ({
                    driverId: d.id,
                    key: getVehicleMatchKey({ plate: d.plate, phone: d.phone, name: d.name }),
                    plate: d.plate,
                    vehicle: d.vehicle,
                    driverName: d.name,
                    driverPhone: d.phone
                  }));
                  return sortedDrivers.map((d, dIdx) => {
                    const vKey = rosterRefs[dIdx].key;
                    const todayTrips = vKey
                      ? getVehicleTripsForDate(vKey, todayIso, trips, turnaroundBufferMins).filter(
                          (e) => e.status !== 'Completed'
                        )
                      : [];
                    return (
                      <div
                        key={d.id}
                        className={`rounded-2xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                          d.isOwnVehicle
                            ? 'bg-white border-slate-400 dark:bg-[#1E1F20] dark:border-[#A8C7FA]/45'
                            : 'bg-white border-slate-200 dark:bg-[#1E1F20] dark:border-[#3C4043]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {d.isOwnVehicle && (
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]">
                                Company
                              </span>
                            )}
                            <span className="font-bold text-xs text-slate-900 dark:text-[#E3E3E3]">{d.name}</span>
                            {d.plate && (
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 dark:bg-[#282A2C] dark:text-[#E3E3E3] dark:border-[#3C4043]">
                                {d.plate}
                              </span>
                            )}
                            <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded dark:bg-[#282A2C] dark:text-[#C4C7C5]">
                              {d.vehicle}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-[#9AA0A6]">
                              {todayTrips.length > 0 ? `· ${todayTrips.length} Trip Today` : '· Free'}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-[#9AA0A6] mt-0.5">{d.phone}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {d.isOwnVehicle && (
                            <>
                              <button
                                type="button"
                                disabled={dIdx === 0}
                                onClick={() => handleSwapVehiclePriority(rosterRefs[dIdx], 'up', rosterRefs)}
                                className="min-h-[36px] min-w-[32px] rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#282A2C] dark:border-[#3C4043] dark:hover:bg-[#33363A] disabled:opacity-30 flex items-center justify-center text-slate-700 dark:text-[#C4C7C5]"
                                title="Move Up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={dIdx === sortedDrivers.length - 1 || !sortedDrivers[dIdx + 1]?.isOwnVehicle}
                                onClick={() => handleSwapVehiclePriority(rosterRefs[dIdx], 'down', rosterRefs)}
                                className="min-h-[36px] min-w-[32px] rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#282A2C] dark:border-[#3C4043] dark:hover:bg-[#33363A] disabled:opacity-30 flex items-center justify-center text-slate-700 dark:text-[#C4C7C5]"
                                title="Move Down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleOwnVehicle(rosterRefs[dIdx])}
                            className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center border transition ${
                              d.isOwnVehicle
                                ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#A8C7FA] dark:text-[#062E6F] dark:border-[#A8C7FA]'
                                : 'bg-slate-50 text-slate-400 border-slate-200 hover:text-slate-900 dark:bg-[#282A2C] dark:text-[#9AA0A6] dark:border-[#3C4043] dark:hover:text-[#E3E3E3]'
                            }`}
                            title={d.isOwnVehicle ? 'Unpin Company Car' : 'Pin as Company Car'}
                            aria-label="Toggle Company Car"
                          >
                            <Star className={`w-3.5 h-3.5 ${d.isOwnVehicle ? 'fill-current' : ''}`} />
                          </button>
                          {d.phone && (
                            <>
                              <a
                                href={buildWhatsAppUrl(d.phone, '')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] min-w-[36px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-950/90 dark:text-emerald-300 dark:border-emerald-800/60 rounded-xl flex items-center justify-center"
                                title={`WhatsApp ${d.name}`}
                                aria-label={`WhatsApp ${d.name}`}
                              >
                                <MessageCircle className="w-4 h-4" />
                              </a>
                              <a
                                href={`tel:${d.phone}`}
                                className="min-h-[36px] min-w-[36px] bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] rounded-xl flex items-center justify-center text-slate-700 dark:text-[#C4C7C5]"
                                title={`Call ${d.name}`}
                                aria-label={`Call ${d.name}`}
                              >
                                <Phone className="w-4 h-4" />
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteDriver(d.id)}
                            className="min-h-[36px] min-w-[36px] bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/50 dark:hover:bg-red-950/80 dark:text-red-300 rounded-xl flex items-center justify-center"
                            aria-label={`Delete ${d.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            )}

            {/* Add Car / Driver Modal (only opens when tapping + Add) */}
            {showAddFleetModal && (
              <div
                className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setShowAddFleetModal(false)}
              >
                <form
                  onSubmit={(e) => {
                    if (handleAddDriverTab(e)) {
                      setShowAddFleetModal(false);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white dark:bg-[#1E1F20] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#3C4043] p-4 sm:p-5 pb-safe max-w-md w-full max-h-[90dvh] overflow-y-auto space-y-3 shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#2E3134]">
                    <h2 className="font-extrabold text-sm text-slate-900 dark:text-[#E3E3E3]">Add Vehicle or Driver</h2>
                    <div className="flex items-center gap-1.5">
                      <Suspense fallback={null}>
                        <ContactPickerControl
                          contacts={savedContacts}
                          onImportedContactsChange={setImportedContacts}
                          showToast={showToast}
                          defaultFilter="Phonebook"
                          buttonLabel="Phonebook"
                          onSelect={({ name, phone }) => {
                            if (name) setNewDrvName(name);
                            if (phone) setNewDrvPhone(String(phone).replace(/\D/g, '').slice(-10));
                          }}
                        />
                      </Suspense>
                      <button
                        type="button"
                        onClick={() => setShowAddFleetModal(false)}
                        className="p-1.5 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-[#282A2C] p-1 rounded-xl">
                    {[
                      { id: 'company', label: 'Company Car' },
                      { id: 'owner', label: 'Owner-Driver' },
                      { id: 'acting', label: 'Acting Driver' }
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setNewDrvType(t.id)}
                        className={`min-h-[34px] rounded-lg text-xs font-bold transition ${
                          newDrvType === t.id
                            ? 'bg-slate-900 text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]'
                            : 'text-slate-600 dark:text-[#C4C7C5]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      value={newDrvName}
                      onChange={(e) => setNewDrvName(e.target.value)}
                      placeholder={
                        newDrvType === 'company'
                          ? 'Label / Default Driver *'
                          : newDrvType === 'acting'
                          ? 'Driver Name (e.g. Hari / Karthik) *'
                          : 'Owner-Driver Name *'
                      }
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-xs"
                    />
                    <input
                      type="tel"
                      required={newDrvType !== 'company'}
                      value={newDrvPhone}
                      onChange={(e) => setNewDrvPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                      placeholder={newDrvType === 'company' ? 'Phone (Optional)' : '10-Digit Mobile *'}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-xs font-mono"
                    />
                    {newDrvType !== 'acting' && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          list="clean-drv-models"
                          value={newDrvVehicle}
                          onChange={(e) => setNewDrvVehicle(e.target.value)}
                          placeholder="Vehicle (Swift Dzire / Tempo)"
                          className="min-h-[42px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-xs"
                        />
                        <datalist id="clean-drv-models">
                          {ALL_STANDARDIZED_MODELS.map((m) => (
                            <option key={m.model} value={m.model} />
                          ))}
                        </datalist>
                        <input
                          type="text"
                          value={newDrvPlate}
                          onChange={(e) => setNewDrvPlate(e.target.value.toUpperCase())}
                          onBlur={(e) =>
                            setNewDrvPlate(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())
                          }
                          placeholder="TN 14 AM 6796"
                          className="min-h-[42px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-xs font-mono uppercase"
                        />
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[44px] bg-slate-900 hover:bg-slate-800 dark:bg-[#A8C7FA] dark:hover:bg-[#C2D7FC] text-white dark:text-[#062E6F] font-bold text-xs rounded-xl"
                  >
                    Save to Fleet
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {activeTab === 'copilot' && (
          <Suspense fallback={<LazyFallback label="Loading AI Co-Pilot…" />}>
            <MobileDispatchCopilot
              onPushToDispatch={(tripData) => {
                const newTrip = {
                  ...tripData,
                  id: tripData.id || `KT-${Date.now().toString().slice(-6)}`,
                  manifestStatus: normalizeManifestStatus(tripData.manifestStatus || 'Confirmed'),
                  commissionPct: '',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                };
                saveTrip(newTrip);
                setActiveTab('dispatch');
                showToast(`Added #${newTrip.id} to Trips!`);
              }}
            />
          </Suspense>
        )}

        {activeTab === 'quotes' && (
          <Suspense fallback={<LazyFallback label="Loading Rate & Quote Desk…" />}>
            <FastQuoteDesk />
          </Suspense>
        )}

        {activeTab === 'new-booking' && (
          <Suspense fallback={<LazyFallback label="Loading New Booking Form…" />}>
            <DirectBookingWithTariff
              savedContacts={savedContacts}
              onImportedContactsChange={setImportedContacts}
              onSaveBooking={(newTrip) => {
                const prepared = {
                  ...newTrip,
                  id: newTrip.id || `KT-${Date.now().toString().slice(-6)}`,
                  manifestStatus: normalizeManifestStatus(newTrip.manifestStatus || 'Confirmed'),
                  commissionPct: newTrip.commissionPct ?? '',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                };
                saveTrip(prepared);
                setActiveTab('dispatch');
                showToast(`Saved #${prepared.id} to Trips!`);
              }}
              onCancel={() => setActiveTab('dispatch')}
              showToast={showToast}
            />
          </Suspense>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-4 max-w-xl mx-auto">
            {/* Android Operations Tools Hub */}
            <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] divide-y divide-slate-100 dark:divide-[#2E3134] overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#242628] text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9AA0A6]">
                Operations Tools
              </div>
              {[
                {
                  title: 'Rate & Quote Calculator',
                  desc: 'Calculate outstation/local fares & send WhatsApp quote',
                  icon: Calculator,
                  color: 'text-blue-600 bg-blue-50 dark:text-[#A8C7FA] dark:bg-[#0842A0]/50',
                  onClick: () => setActiveTab('quotes')
                },
                {
                  title: 'AI Dispatch Co-Pilot',
                  desc: 'Parse complex itineraries or multi-day trips with AI',
                  icon: Bot,
                  color: 'text-indigo-600 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/60',
                  onClick: () => setActiveTab('copilot')
                },
                {
                  title: 'WhatsApp Quick Replies',
                  desc: 'One-tap templates for airport, toll, and advance messages',
                  icon: MessageSquareText,
                  color: 'text-emerald-600 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/60',
                  onClick: () => setShowQuickReplies(true)
                },
                {
                  title: 'Manual New Booking Form',
                  desc: 'Full booking form when creating without a WhatsApp paste',
                  icon: FilePlus2,
                  color: 'text-amber-700 bg-amber-50 dark:text-amber-200 dark:bg-amber-950/60',
                  onClick: () => setActiveTab('new-booking')
                }
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.title}
                    type="button"
                    onClick={tool.onClick}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#282A2C] active:bg-slate-100 dark:active:bg-[#303235] text-left transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tool.color}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 dark:text-[#E3E3E3]">{tool.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6] truncate">{tool.desc}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#9AA0A6] shrink-0" />
                  </button>
                );
              })}

              <a
                href="/admin/rnd/"
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#282A2C] active:bg-slate-100 dark:active:bg-[#303235] text-left transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-purple-600 bg-purple-50 dark:text-purple-300 dark:bg-purple-950/60">
                    <Activity className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-slate-900 dark:text-[#E3E3E3]">Website Activity &amp; R&amp;D Leads</div>
                    <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6] truncate">
                      Inspect website fare calculations &amp; AI chat queries
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#9AA0A6] shrink-0" />
              </a>
            </div>

            {/* Office Payment QR */}
            <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-blue-600 dark:text-[#A8C7FA]" />
                  <h2 className="font-bold text-sm text-slate-900 dark:text-[#E3E3E3]">Office Payment QR Image</h2>
                </div>
                {officeQrUrl && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200">
                    Active on Driver Links
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-[#C4C7C5]">
                Upload your official Kalidass Travels QR scanner image so drivers can display it on their Close Link.
              </p>
              {officeQrUrl && (
                <div className="bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl p-3 flex flex-col items-center gap-2">
                  <img
                    src={officeQrUrl}
                    alt="Kalidass Travels Official Payment QR"
                    className="max-w-[180px] h-auto rounded-lg border border-slate-200 dark:border-[#3C4043] bg-white p-1"
                  />
                  <button
                    type="button"
                    disabled={qrSaving}
                    onClick={handleClearOfficeQr}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-[#C4C7C5] dark:hover:text-[#E3E3E3] underline"
                  >
                    Remove QR Image
                  </button>
                </div>
              )}
              <label className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-[#A8C7FA] dark:hover:bg-[#C2D7FC] text-white dark:text-[#062E6F] font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{qrSaving ? 'Saving QR...' : officeQrUrl ? 'Replace QR Image' : 'Upload Office QR Image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={qrSaving}
                  onChange={handleUploadOfficeQr}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Supabase Sync Endpoint */}
            <div className="bg-white dark:bg-[#1E1F20] rounded-2xl border border-slate-200 dark:border-[#3C4043] p-4 space-y-3">
              <h2 className="font-bold text-sm text-slate-900 dark:text-[#E3E3E3]">Supabase Sync Endpoint</h2>
              <input
                type="url"
                value={sheetInputUrl}
                onChange={(e) => setSheetInputUrl(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = sanitizeSheetUrl(sheetInputUrl);
                  setGoogleSheetUrl(clean);
                  localStorage.setItem(GOOGLE_SHEET_URL_KEY, clean);
                  syncFromSheet(clean);
                  showToast('Endpoint saved & synced!');
                }}
                className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#C2D7FC] text-white dark:text-[#062E6F] font-bold text-xs rounded-xl flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Save &amp; Sync Now</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Slide-Out Hamburger Navigation Drawer */}
      {showMobileDrawer && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex"
          onClick={() => setShowMobileDrawer(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[82vw] bg-white dark:bg-[#1E1F20] h-full shadow-2xl flex flex-col overflow-y-auto pb-safe"
          >
            <div className="bg-slate-50 dark:bg-[#242628] text-slate-900 dark:text-[#E3E3E3] border-b border-slate-200 dark:border-[#3C4043] px-4 py-4 flex items-center justify-between">
              <div>
                <div className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-[#E3E3E3]">KT Ops</div>
                <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6]">Kalidass Travels Dispatch</div>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileDrawer(false)}
                className="w-8 h-8 rounded-full bg-slate-200/80 hover:bg-slate-200 dark:bg-[#303235] dark:hover:bg-[#3C4043] flex items-center justify-center text-slate-700 dark:text-[#E3E3E3]"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-4 flex-1">
              <div className="space-y-1">
                <div className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-[#9AA0A6]">
                  Tools
                </div>
                {[
                  {
                    label: 'Rate & Quote Calculator',
                    icon: Calculator,
                    onClick: () => {
                      setActiveTab('quotes');
                      setShowMobileDrawer(false);
                    }
                  },
                  {
                    label: 'AI Co-Pilot',
                    icon: Bot,
                    onClick: () => {
                      setActiveTab('copilot');
                      setShowMobileDrawer(false);
                    }
                  },
                  {
                    label: 'WhatsApp Quick Replies',
                    icon: MessageSquareText,
                    onClick: () => {
                      setShowMobileDrawer(false);
                      setShowQuickReplies(true);
                    }
                  }
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.label}
                      type="button"
                      onClick={tool.onClick}
                      className="w-full min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3] hover:bg-slate-100 dark:hover:bg-[#282A2C] flex items-center gap-3 transition"
                    >
                      <Icon className="w-4 h-4 text-slate-500 dark:text-[#9AA0A6]" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
                <a
                  href="/admin/rnd/"
                  className="w-full min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3] hover:bg-slate-100 dark:hover:bg-[#282A2C] flex items-center gap-3 transition"
                >
                  <Activity className="w-4 h-4 text-slate-500 dark:text-[#9AA0A6]" />
                  <span>Website R&amp;D Leads</span>
                </a>
              </div>

              <div className="space-y-1 border-t border-slate-100 dark:border-[#3C4043] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    syncFromSheet();
                    setShowMobileDrawer(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3] hover:bg-slate-100 dark:hover:bg-[#282A2C] flex items-center gap-3 transition"
                >
                  <RefreshCw className={`w-4 h-4 text-slate-500 dark:text-[#9AA0A6] ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('settings');
                    setShowMobileDrawer(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-[#E3E3E3] hover:bg-slate-100 dark:hover:bg-[#282A2C] flex items-center gap-3 transition"
                >
                  <Settings className="w-4 h-4 text-slate-500 dark:text-[#9AA0A6]" />
                  <span>Settings &amp; Webhooks</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Thumb-Zone Android Material 3 Primary Container FAB (Mobile only — Desktop uses top bar) */}
      <button
        type="button"
        onClick={() => setShowFabMenu(true)}
        className="md:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-2xl bg-[#D3E3FD] hover:bg-[#C2D7FC] dark:bg-[#0842A0] dark:hover:bg-[#0B57D0] active:scale-95 text-[#041E49] dark:text-[#D3E3FD] border border-blue-200/80 dark:border-[#A8C7FA]/25 shadow-lg flex items-center justify-center transition"
        aria-label="Add Booking or Paste Quote"
        title="Paste Quote / New Booking"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* FAB Bottom Sheet */}
      {showFabMenu && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowFabMenu(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#1E1F20] w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl p-4 pb-safe shadow-2xl space-y-2 border border-slate-200 dark:border-[#3C4043]"
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-[#5F6368] rounded-full mx-auto sm:hidden mb-1" />
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#2E3134]">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-[#E3E3E3]">Quick Action</h3>
              <button
                type="button"
                onClick={() => setShowFabMenu(false)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowFabMenu(false);
                setShowPasteModal(true);
              }}
              className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/45 dark:hover:bg-amber-950/70 border border-amber-200 dark:border-amber-800/60 text-left flex items-center gap-3 transition"
            >
              <span className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                <ClipboardPaste className="w-4 h-4" />
              </span>
              <div>
                <div className="font-extrabold text-xs text-slate-950 dark:text-amber-100">Paste WhatsApp Quote</div>
                <div className="text-[11px] text-slate-600 dark:text-amber-200/80">Auto-parses &amp; adds to Trips + Calendar</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowFabMenu(false);
                setActiveTab('new-booking');
              }}
              className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-[#242628] dark:hover:bg-[#282A2C] border border-slate-200 dark:border-[#3C4043] text-left flex items-center gap-3 transition"
            >
              <span className="w-9 h-9 rounded-xl bg-[#D3E3FD] text-[#041E49] dark:bg-[#0842A0]/70 dark:text-[#D3E3FD] flex items-center justify-center shrink-0">
                <FilePlus2 className="w-4 h-4" />
              </span>
              <div>
                <div className="font-extrabold text-xs text-slate-900 dark:text-[#E3E3E3]">New Manual Booking</div>
                <div className="text-[11px] text-slate-500 dark:text-[#9AA0A6]">Enter guest, route, car &amp; fare directly</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Clean 3-Tab Android Bottom Navigation (Trips · Calendar · Fleet — Tools live in ☰) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#1E1F20] border-t border-slate-200 dark:border-[#3C4043] grid grid-cols-3 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        {[
          { id: 'dispatch', label: 'Trips', icon: LayoutGrid, badge: tripsBySegment.action.length },
          { id: 'calendar', label: 'Calendar', icon: CalendarDays, badge: needsCabCount },
          { id: 'drivers', label: 'Fleet', icon: Users, badge: 0 }
        ].map((nav) => {
          const Icon = nav.icon;
          const active = activeTab === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                active ? 'text-[#041E49] dark:text-[#D3E3FD]' : 'text-slate-500 dark:text-[#9AA0A6]'
              }`}
            >
              <span
                className={`relative px-5 py-1 rounded-full transition ${
                  active ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#0842A0]/70 dark:text-[#D3E3FD]' : ''
                }`}
              >
                <Icon className="w-4 h-4" />
                {nav.badge > 0 && (
                  <span className="absolute -top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                    {nav.badge > 9 ? '9+' : nav.badge}
                  </span>
                )}
              </span>
              <span>{nav.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Lazy Modals (Only mounted & downloaded when opened) */}
      <Suspense fallback={null}>
        {showPasteModal && (
          <PasteQuoteModal
            isOpen={showPasteModal}
            onClose={() => setShowPasteModal(false)}
            onSaveTrip={(trip) => {
              saveTrip(trip);
              showToast(`Saved #${trip.id}!`);
            }}
            savedContacts={savedContacts}
            trips={trips}
            onImportedContactsChange={setImportedContacts}
            showToast={showToast}
          />
        )}

        {assigningTrip && (
          <AssignDriverModal
            trip={assigningTrip}
            drivers={drivers}
            bufferMinutes={turnaroundBufferMins}
            onClose={() => setAssigningTrip(null)}
            onAssign={handleAssignDriver}
            onSaveNewDriverAndAssign={handleSaveNewDriverAndAssign}
            onSaveNewDriverOnly={handleSaveNewDriverOnly}
            savedContacts={savedContacts}
            trips={trips}
            onImportedContactsChange={setImportedContacts}
            showToast={showToast}
          />
        )}

        {editingTrip && (
          <EditTripModal
            trip={editingTrip}
            trips={trips}
            onClose={() => setEditingTrip(null)}
            onSave={(updated) => {
              saveTrip(updated);
              setEditingTrip(null);
              showToast(`Updated #${updated.id}!`);
            }}
            onDelete={handleDeleteTrip}
          />
        )}

        {completingTrip && (
          <CompleteTripModal
            trip={completingTrip}
            onClose={() => setCompletingTrip(null)}
            onSendCloseLink={handleSendCloseLink}
            onCopyCloseLink={handleCopyCloseLink}
            onConfirmComplete={(completed) => {
              saveTrip(completed);
              setCompletingTrip(null);
              showToast(`Closed customer trip #${completed.id}!`);
            }}
          />
        )}

        {showQuickReplies && (
          <QuickRepliesModal
            isOpen={showQuickReplies}
            onClose={() => setShowQuickReplies(false)}
            showToast={showToast}
          />
        )}
      </Suspense>

      {/* Post-Assign 1-Tap WhatsApp Dispatch Sheet */}
      {postAssignTrip && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 dark:bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPostAssignTrip(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-t-3xl sm:rounded-2xl p-5 pb-safe max-w-sm w-full space-y-3 shadow-2xl"
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-[#5F6368] rounded-full mx-auto sm:hidden" />
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-[#E3E3E3]">Driver Assigned! Send WhatsApp Now?</h3>
              <p className="text-xs text-slate-500 dark:text-[#9AA0A6] mt-0.5">
                {postAssignTrip.driverName} {postAssignTrip.vehicleNumber ? `(${postAssignTrip.vehicleNumber})` : ''} → {postAssignTrip.customerName}
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleSendDutySlip(postAssignTrip)}
                className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl"
              >
                1. Send Duty Slip to Driver (WhatsApp)
              </button>
              <button
                type="button"
                onClick={() => handleSendGuestInfo(postAssignTrip)}
                className="w-full min-h-[48px] bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl"
              >
                2. Send Driver Details to Customer (WhatsApp)
              </button>
              <button
                type="button"
                onClick={() => setPostAssignTrip(null)}
                className="w-full min-h-[44px] bg-slate-100 hover:bg-slate-200 dark:bg-[#282A2C] dark:hover:bg-[#33363A] text-slate-700 dark:text-[#C4C7C5] font-bold text-xs rounded-xl"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Quote & Advance Modal */}
      {confirmingQuoteTrip && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 dark:bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setConfirmingQuoteTrip(null)}
        >
          <form
            onSubmit={handleConfirmQuoteSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#1E1F20] border border-slate-200 dark:border-[#3C4043] rounded-t-3xl sm:rounded-2xl p-5 pb-safe max-w-md w-full space-y-3 shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <h3 className="font-bold text-base text-slate-900 dark:text-[#E3E3E3]">Confirm &amp; Record Advance</h3>
            <p className="text-xs text-slate-500 dark:text-[#9AA0A6]">
              {confirmingQuoteTrip.customerName}
              {confirmingQuoteTrip.vehicle ? ` • ${confirmingQuoteTrip.vehicle}` : ''}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Standard Fare (₹)</label>
                <input
                  type="number"
                  required
                  value={confirmBaseFareInput}
                  onChange={(e) => {
                    const nextBase = e.target.value;
                    setConfirmBaseFareInput(nextBase);
                    const calc = computeCustomerDiscount({
                      baseFare: Number(nextBase) || 0,
                      discountType: confirmOffer.discountType,
                      discountValue: confirmOffer.discountValue,
                      kmBasis: confirmOffer.discountKm || confirmingQuoteTrip.includedKm || 250
                    });
                    setConfirmOffer(calc);
                    setConfirmFareInput(
                      calc.discountAmount > 0 ? String(calc.finalFare) : nextBase
                    );
                  }}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Final Agreed Fare (₹)</label>
                <input
                  type="number"
                  required
                  value={confirmFareInput}
                  onChange={(e) => {
                    setConfirmFareInput(e.target.value);
                    if (confirmOffer.discountType !== 'none') {
                      setConfirmOffer({
                        discountType: 'none',
                        discountValue: 0,
                        discountKm: 0,
                        discountAmount: 0,
                        discountLabel: ''
                      });
                    }
                  }}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-[#E3E3E3]"
                />
              </div>
            </div>

            <Suspense fallback={null}>
              <CustomerOfferControl
                baseFare={Number(confirmBaseFareInput) || Number(confirmFareInput) || 0}
                includedKm={Number(confirmingQuoteTrip.includedKm) || 0}
                discountType={confirmOffer.discountType}
                discountValue={confirmOffer.discountValue}
                discountKm={confirmOffer.discountKm}
                suggestedOffer={findLastCustomerOffer(
                  trips.filter((t) => normalizeIdKey(t.id) !== normalizeIdKey(confirmingQuoteTrip.id)),
                  confirmingQuoteTrip.phone,
                  confirmingQuoteTrip.customerName
                )}
                onChange={(calc) => {
                  setConfirmOffer(calc);
                  setConfirmFareInput(String(calc.finalFare || 0));
                }}
              />
            </Suspense>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-[#C4C7C5] mb-1">Advance Received (₹)</label>
              <input
                type="number"
                required
                value={confirmAdvInput}
                onChange={(e) => setConfirmAdvInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E3E3E3] rounded-xl text-sm font-mono font-bold"
              />
            </div>
            <div className="bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-xl px-3 py-2 flex items-center justify-between text-xs font-mono">
              <span className="text-slate-600 dark:text-[#C4C7C5]">Balance after Advance</span>
              <strong className="text-slate-900 dark:text-[#E3E3E3]">
                ₹{Math.max(0, (Number(confirmFareInput) || 0) - (Number(confirmAdvInput) || 0)).toLocaleString('en-IN')}
              </strong>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmingQuoteTrip(null)}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#C4C7C5] hover:bg-slate-100 dark:hover:bg-[#282A2C]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] px-3.5 bg-slate-900 hover:bg-slate-800 dark:bg-[#282A2C] dark:hover:bg-[#33363A] dark:border dark:border-[#3C4043] text-white dark:text-[#E3E3E3] font-bold text-xs rounded-xl"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => handleConfirmQuoteSubmit(null, true)}
                className="flex-1 min-h-[46px] bg-blue-600 hover:bg-blue-700 dark:bg-[#A8C7FA] dark:hover:bg-[#C2D7FC] text-white dark:text-[#062E6F] font-bold text-xs rounded-xl"
              >
                Confirm &amp; Assign
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
