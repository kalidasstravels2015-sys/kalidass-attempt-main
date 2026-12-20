import React, { useState, useEffect, useMemo } from 'react';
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
  IndianRupee,
  FilePlus2,
  MessageSquareText,
  QrCode,
  Upload
} from 'lucide-react';
import ContactPickerControl from '../ContactPickerControl.jsx';
import MobileDispatchCopilot from '../MobileDispatchCopilot.jsx';
import FastQuoteDesk from '../FastQuoteDesk.jsx';
import DirectBookingIntakeForm from '../DirectBookingIntakeForm.jsx';
import tariffConfig from '../../../data/tariff_config.json' with { type: 'json' };
import PasteQuoteModal from './PasteQuoteModal.jsx';
import AssignDriverModal from './AssignDriverModal.jsx';
import TripCard from './TripCard.jsx';
import EditTripModal from './EditTripModal.jsx';
import CompleteTripModal from './CompleteTripModal.jsx';
import QuickRepliesModal from './QuickRepliesModal.jsx';
import WebhookSettingsPanel from './WebhookSettingsPanel.jsx';
import CustomerOfferControl from './CustomerOfferControl.jsx';
import { fireCustomWebhook } from './whatsappOpsStore.js';
import { getStandardAdvanceForVehicle } from '../../../utils/tripSchema.js';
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

  const [activeTab, setActiveTab] = useState('dispatch'); // 'dispatch' | 'drivers' | 'settings'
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
            if (!deletedDrvSet.has(k) && !byId.has(k)) byId.set(k, d);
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
    syncFromSheet();
    const handleOnline = () => syncFromSheet();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isUnlocked]);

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
    const withTs = { ...trip, updatedAt: new Date().toISOString() };
    const key = normalizeIdKey(withTs.id);
    const existingTrip = trips.find((t) => normalizeIdKey(t.id) === key);
    const isNew = !existingTrip;
    const prevStatus = existingTrip ? normalizeManifestStatus(existingTrip.manifestStatus) : '';
    const nextStatus = normalizeManifestStatus(withTs.manifestStatus);
    setTrips((prev) => {
      const exists = prev.some((t) => normalizeIdKey(t.id) === key);
      const next = exists ? prev.map((t) => (normalizeIdKey(t.id) === key ? withTs : t)) : [withTs, ...prev];
      saveJsonArray(LOCAL_TRIPS_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, buildSheetTripPayload(withTs));
    if (isNew) {
      fireCustomWebhook('trip_created', withTs);
    } else if (prevStatus !== 'Cancelled' && nextStatus === 'Cancelled') {
      fireCustomWebhook('trip_cancelled', withTs);
    }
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
    fireCustomWebhook('driver_assigned', updated);
    setAssigningTrip(null);
    setPostAssignTrip(updated);
    showToast(`Assigned ${driverName}${vehicleNumber ? ` (${vehicleNumber})` : ''}!`);
  };

  const handleSaveNewDriverAndAssign = ({ name, phone, vehicle, plate, officeFuelAdvance }) => {
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    const cleanPlate = formatIndianPlateNumber(plate) || plate;
    const existing = drivers.find((d) => cleanPhone && String(d.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone);
    const drvRecord = existing
      ? {
          ...existing,
          name: name || existing.name,
          vehicle: vehicle || existing.vehicle,
          category: normalizeVehicleCategory(vehicle || existing.vehicle || 'Swift Dzire'),
          plate: cleanPlate || existing.plate,
          updatedAt: new Date().toISOString()
        }
      : {
          id: `DRV-${Date.now()}`,
          name,
          phone: cleanPhone,
          vehicle: vehicle || 'Swift Dzire',
          category: normalizeVehicleCategory(vehicle || 'Swift Dzire'),
          plate: cleanPlate,
          zone: 'South & OMR',
          languages: ['Tamil'],
          partnerType: 'Owner-Driver',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
    setDrivers((prev) => {
      const next = existing
        ? prev.map((d) => (d.id === existing.id ? drvRecord : d))
        : [drvRecord, ...prev];
      saveJsonArray(DRIVERS_STORAGE_KEY, next);
      return next;
    });
    postWithOutbox(googleSheetUrl, { action: 'SAVE_DRIVER', driver: { ...drvRecord, languages: 'Tamil' } });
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
    if (!newDrvName.trim() || cleanPhone.length < 10) {
      showToast('Enter Name & 10-digit Phone', 'error');
      return;
    }
    const drv = {
      id: `DRV-${Date.now()}`,
      name: newDrvName.trim(),
      phone: cleanPhone,
      vehicle: newDrvVehicle.trim() || 'Swift Dzire',
      category: normalizeVehicleCategory(newDrvVehicle || 'Swift Dzire'),
      plate: formatIndianPlateNumber(newDrvPlate) || newDrvPlate.trim().toUpperCase(),
      zone: 'South & OMR',
      languages: ['Tamil'],
      partnerType: 'Owner-Driver',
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
    showToast(`Added ${drv.name} to Roster!`);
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

  // PIN Lock Screen
  if (!isUnlocked) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 flex items-center justify-center p-4">
        <form
          onSubmit={handlePinSubmit}
          className="bg-white rounded-3xl p-6 max-w-xs w-full shadow-2xl space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-extrabold text-lg text-slate-900">Kalidass Ops Desk</h1>
            <p className="text-xs text-slate-500">Enter 4-digit Admin PIN</p>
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
              pinError ? 'border-red-500 bg-red-50' : 'border-slate-300 bg-slate-50'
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

  const STAGES = [
    { id: 'Quotation', label: '1. Quotes', dot: 'bg-amber-500' },
    { id: 'Confirmed', label: '2. Confirmed', dot: 'bg-blue-600' },
    { id: 'On Trip', label: '3. On Trip', dot: 'bg-emerald-600' },
    { id: 'Completed', label: '4. Pay & Review', dot: 'bg-slate-600' }
  ];

  return (
    <div className="min-h-[100dvh] bg-slate-100 text-slate-900 pb-20 md:pb-6">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-3 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold text-white ${
            toast.type === 'error' ? 'bg-red-600' : 'bg-slate-900'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white px-3 sm:px-5 py-3 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-extrabold text-sm sm:text-base tracking-tight truncate">
              Kalidass Dispatch
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                syncStatus === 'syncing'
                  ? 'bg-amber-500/20 text-amber-300'
                  : syncStatus === 'error'
                  ? 'bg-red-500/20 text-red-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {syncStatus === 'syncing'
                ? 'Syncing…'
                : (() => {
                    const pending = loadJsonArray(SYNC_OUTBOX_KEY).length;
                    return pending > 0 ? `Pending (${pending})` : syncMessage || 'Ready';
                  })()}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => syncFromSheet()}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
              title="Sync with Google Sheet"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setShowQuickReplies(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-extrabold flex items-center gap-1"
              title="Open WhatsApp Quick Replies"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quick Replies</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>+ Paste Quote</span>
            </button>
          </div>
        </div>

        {/* Desktop Nav */}
        <div className="hidden md:flex max-w-7xl mx-auto mt-2.5 gap-1.5 flex-wrap">
          {[
            { id: 'dispatch', label: 'Live Dispatch', icon: LayoutGrid },
            { id: 'copilot', label: 'AI Co-Pilot', icon: Bot },
            { id: 'quotes', label: 'Rate & Quote', icon: Calculator },
            { id: 'new-booking', label: 'New Booking', icon: FilePlus2 },
            { id: 'drivers', label: `Drivers (${drivers.length})`, icon: Users },
            { id: 'settlements', label: 'Settlements', icon: IndianRupee },
            { id: 'settings', label: 'Settings & Webhooks', icon: Settings }
          ].map((nav) => {
            const Icon = nav.icon;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  activeTab === nav.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-3 sm:p-5 space-y-3">
        {activeTab === 'dispatch' && (
          <>
            {/* Search & IST Date Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, ID, driver, plate..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shrink-0 overflow-x-auto">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: 'tomorrow', label: 'Tomorrow' },
                  { id: 'needs_cab', label: `Needs Cab (${needsCabCount})` }
                ].map((df) => (
                  <button
                    key={df.id}
                    type="button"
                    onClick={() => {
                      setDateFilter(df.id);
                      if (df.id === 'needs_cab') setMobileStage('Confirmed');
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                      dateFilter === df.id
                        ? df.id === 'needs_cab'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {df.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setHideClosed((v) => !v)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                    hideClosed ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {hideClosed ? 'Closed Hidden' : 'Hide Closed'}
                </button>
              </div>
            </div>

            {/* Mobile Stage Tabs (< md) */}
            <div className="grid grid-cols-4 gap-1.5 md:hidden sticky top-[62px] z-20 bg-slate-100 py-1">
              {STAGES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setMobileStage(st.id)}
                  className={`min-h-[42px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold border flex flex-col items-center justify-center transition ${
                    mobileStage === st.id
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <span className="truncate max-w-full">{st.label.replace(/^\d+\.\s*/, '')}</span>
                  <span className="text-[10px] opacity-80">({byStage[st.id].length})</span>
                </button>
              ))}
            </div>

            {/* 4-Stage Board (Single Stage on Mobile unless Searching, 4 Columns on Desktop) */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {STAGES.map((st) => {
                const list = byStage[st.id];
                const isSearching = Boolean(searchQuery.trim());
                const isVisibleOnMobile = isSearching ? list.length > 0 : mobileStage === st.id;
                return (
                  <section
                    key={st.id}
                    className={`${isVisibleOnMobile ? 'block' : 'hidden'} md:block space-y-2.5`}
                  >
                    <div className={`${isSearching ? 'flex' : 'hidden md:flex'} items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} />
                        <h2 className="font-bold text-xs text-slate-800 uppercase">{st.label}</h2>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-600">{list.length}</span>
                    </div>

                    {list.length === 0 ? (
                      <div className="bg-white/70 border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
                        No trips in {st.label}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {list.map((trip) => (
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
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
              {searchQuery.trim() && filteredTrips.length === 0 && (
                <div className="md:hidden bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                  No trips match "{searchQuery}"
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'drivers' && (
          <div className="space-y-4 max-w-3xl mx-auto">
            <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div>
                <h2 className="font-extrabold text-sm">Full Fleet &amp; Attachments Directory</h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Search drivers &amp; vehicles by Chennai location, model, plate, and approve pending <code>/attach-cab/</code> requests.
                </p>
              </div>
              <a
                href="/admin/fleet/"
                className="shrink-0 min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
              >
                <Search className="w-4 h-4" />
                <span>Open Fleet Directory</span>
              </a>
            </div>

            <form
              onSubmit={handleAddDriverTab}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-sm text-slate-900">Add Driver to Roster</h2>
                <ContactPickerControl
                  contacts={savedContacts}
                  onImportedContactsChange={setImportedContacts}
                  showToast={showToast}
                  defaultFilter="Phonebook"
                  buttonLabel="Pick Phone Contact"
                  onSelect={({ name, phone }) => {
                    if (name) setNewDrvName(name);
                    if (phone) setNewDrvPhone(String(phone).replace(/\D/g, '').slice(-10));
                  }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={newDrvName}
                  onChange={(e) => setNewDrvName(e.target.value)}
                  placeholder="Driver Name *"
                  className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs"
                />
                <input
                  type="tel"
                  required
                  value={newDrvPhone}
                  onChange={(e) => setNewDrvPhone(e.target.value.replace(/\D/g, '').slice(-10))}
                  placeholder="10-Digit Mobile *"
                  className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                />
                <input
                  type="text"
                  list="clean-drv-models"
                  value={newDrvVehicle}
                  onChange={(e) => setNewDrvVehicle(e.target.value)}
                  placeholder="Vehicle (e.g. Swift Dzire)"
                  className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs"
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
                  onBlur={(e) => setNewDrvPlate(formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase())}
                  placeholder="Plate (TN 01 AB 1234)"
                  className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono uppercase"
                />
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 bg-blue-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Save Driver</span>
              </button>
            </form>

            <div className="space-y-2">
              {drivers.map((d) => (
                <div
                  key={d.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-xs text-slate-900">{d.name}</span>
                      {d.plate && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                          {d.plate}
                        </span>
                      )}
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                        {d.vehicle}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-slate-500 mt-0.5">{d.phone}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {d.phone && (
                      <a
                        href={`tel:${d.phone}`}
                        className="min-h-[40px] min-w-[40px] bg-slate-100 rounded-xl flex items-center justify-center text-slate-700"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteDriver(d.id)}
                      className="min-h-[40px] min-w-[40px] bg-red-50 text-red-600 rounded-xl flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'copilot' && (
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
              showToast(`Added #${newTrip.id} to Dispatch!`);
            }}
          />
        )}

        {activeTab === 'quotes' && <FastQuoteDesk />}

        {activeTab === 'new-booking' && (
          <DirectBookingIntakeForm
            tariffConfig={tariffConfig}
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
              showToast(`Saved #${prepared.id} to Dispatch!`);
            }}
            onCancel={() => setActiveTab('dispatch')}
            showToast={showToast}
          />
        )}

        {activeTab === 'settlements' && (() => {
          const allCompletedTrips = (trips || []).filter(
            (t) => normalizeManifestStatus(t.manifestStatus) === 'Completed'
          );
          return (
          <div className="space-y-3 max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-sm text-slate-900">Settlements &amp; Reviews</h2>
                <p className="text-xs text-slate-500">All completed trips &amp; Google review tracking</p>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                {allCompletedTrips.length} Trips
              </span>
            </div>
            {allCompletedTrips.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                No completed trips yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {allCompletedTrips.map((trip) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    onConfirmAdvance={() => {}}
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
                ))}
              </div>
            )}
          </div>
          );
        })()}

        {activeTab === 'settings' && (
          <div className="space-y-4 max-w-xl mx-auto">
            <div className="grid grid-cols-2 gap-2 md:hidden">
              <button
                type="button"
                onClick={() => setActiveTab('new-booking')}
                className="min-h-[48px] bg-white border border-slate-200 rounded-2xl p-3 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5"
              >
                <FilePlus2 className="w-4 h-4 text-blue-600" />
                <span>New Booking Entry</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settlements')}
                className="min-h-[48px] bg-white border border-slate-200 rounded-2xl p-3 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5"
              >
                <IndianRupee className="w-4 h-4 text-emerald-600" />
                <span>Settlements &amp; Reviews</span>
              </button>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-blue-600" />
                  <h2 className="font-bold text-sm text-slate-900">Office Payment QR Image</h2>
                </div>
                {officeQrUrl && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Active on Driver Links
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Upload your official Kalidass Travels QR scanner image. Drivers can display it on their Close Link so customers scan &amp; pay Kalidass directly (no raw UPI text).
              </p>
              {officeQrUrl && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center gap-2">
                  <img
                    src={officeQrUrl}
                    alt="Kalidass Travels Official Payment QR"
                    className="max-w-[180px] h-auto rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <button
                    type="button"
                    disabled={qrSaving}
                    onClick={handleClearOfficeQr}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 underline"
                  >
                    Remove QR Image
                  </button>
                </div>
              )}
              <label className="min-h-[46px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer">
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

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="font-bold text-sm text-slate-900">Supabase Sync Endpoint</h2>
            <input
              type="url"
              value={sheetInputUrl}
              onChange={(e) => setSheetInputUrl(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => {
                const clean = sanitizeSheetUrl(sheetInputUrl);
                setGoogleSheetUrl(clean);
                localStorage.setItem(GOOGLE_SHEET_URL_KEY, clean);
                syncFromSheet(clean);
                showToast('Sheet URL saved & synced!');
              }}
              className="min-h-[44px] px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save &amp; Sync Now</span>
            </button>
            </div>
            <WebhookSettingsPanel showToast={showToast} />
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-safe">
        {[
          { id: 'dispatch', label: 'Dispatch', icon: LayoutGrid },
          { id: 'quotes', label: 'Quote', icon: Calculator },
          { id: 'copilot', label: 'Co-Pilot', icon: Bot },
          { id: 'drivers', label: 'Drivers', icon: Users },
          { id: 'settings', label: 'More', icon: Settings }
        ].map((nav) => {
          const Icon = nav.icon;
          const active = activeTab === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{nav.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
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

      <AssignDriverModal
        trip={assigningTrip}
        drivers={drivers}
        onClose={() => setAssigningTrip(null)}
        onAssign={handleAssignDriver}
        onSaveNewDriverAndAssign={handleSaveNewDriverAndAssign}
        savedContacts={savedContacts}
        trips={trips}
        onImportedContactsChange={setImportedContacts}
        showToast={showToast}
      />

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

      <CompleteTripModal
        trip={completingTrip}
        onClose={() => setCompletingTrip(null)}
        onSendCloseLink={handleSendCloseLink}
        onCopyCloseLink={handleCopyCloseLink}
        onConfirmComplete={(completed) => {
          saveTrip(completed);
          fireCustomWebhook('trip_completed', completed);
          setCompletingTrip(null);
          showToast(`Closed customer trip #${completed.id}!`);
        }}
      />

      {/* Post-Assign 1-Tap WhatsApp Dispatch Sheet */}
      {postAssignTrip && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPostAssignTrip(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-2xl p-5 pb-safe max-w-sm w-full space-y-3 shadow-2xl"
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div>
              <h3 className="font-bold text-base text-slate-900">Driver Assigned! Send WhatsApp Now?</h3>
              <p className="text-xs text-slate-500 mt-0.5">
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
                className="w-full min-h-[44px] bg-slate-100 text-slate-700 font-bold text-xs rounded-xl"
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
          className="fixed inset-0 z-50 bg-slate-900/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setConfirmingQuoteTrip(null)}
        >
          <form
            onSubmit={handleConfirmQuoteSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-2xl p-5 pb-safe max-w-md w-full space-y-3 shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <h3 className="font-bold text-base text-slate-900">Confirm &amp; Record Advance</h3>
            <p className="text-xs text-slate-500">
              {confirmingQuoteTrip.customerName}
              {confirmingQuoteTrip.vehicle ? ` • ${confirmingQuoteTrip.vehicle}` : ''}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Standard Fare (₹)</label>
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
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Final Agreed Fare (₹)</label>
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
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900"
                />
              </div>
            </div>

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

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Advance Received (₹)</label>
              <input
                type="number"
                required
                value={confirmAdvInput}
                onChange={(e) => setConfirmAdvInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono font-bold"
              />
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between text-xs font-mono">
              <span className="text-slate-600">Balance after Advance</span>
              <strong className="text-slate-900">
                ₹{Math.max(0, (Number(confirmFareInput) || 0) - (Number(confirmAdvInput) || 0)).toLocaleString('en-IN')}
              </strong>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmingQuoteTrip(null)}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] px-3.5 bg-slate-900 text-white font-bold text-xs rounded-xl"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => handleConfirmQuoteSubmit(null, true)}
                className="flex-1 min-h-[46px] bg-blue-600 text-white font-bold text-xs rounded-xl"
              >
                Confirm &amp; Assign
              </button>
            </div>
          </form>
        </div>
      )}

      <QuickRepliesModal
        isOpen={showQuickReplies}
        onClose={() => setShowQuickReplies(false)}
        showToast={showToast}
      />
    </div>
  );
}
