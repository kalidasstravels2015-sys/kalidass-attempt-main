import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  ExternalLink,
  LayoutGrid,
  List,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import { DRIVER_LEADS_WEBHOOK_URL } from '../../config/googleSheets.js';
import {
  PIN_KEY,
  PIN_REMEMBER_UNTIL_KEY,
  PIN_REMEMBER_DAYS,
  GOOGLE_SHEET_URL_KEY,
  DRIVERS_STORAGE_KEY,
  DELETED_DRIVER_IDS_KEY,
  DEFAULT_GOOGLE_SHEET_URL,
  sanitizeSheetUrl,
  normalizeIdKey,
  loadJsonArray,
  saveJsonArray,
  loadDeletedIds,
  markDeletedId,
  decodeRemoteDrivers,
  postWithOutbox,
  flushOutbox
} from './dispatch/dispatchStore.js';
import {
  VEHICLE_CATEGORIES,
  ALL_STANDARDIZED_MODELS,
  CHENNAI_ZONES,
  ALL_CHENNAI_LOCALITIES,
  formatIndianPlateNumber,
  inferZoneFromAddress,
  normalizeVehicleCategory,
  matchChennaiLocality
} from '../../data/chennaiFleetStandards.js';

const DISMISSED_LEADS_KEY = 'kt_dismissed_leads_v2';
const ADMIN_PIN = '2015';

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'Sedan', label: 'Sedan' },
  { id: 'SUV / Ertiga', label: 'SUV / Ertiga' },
  { id: 'Innova Crysta', label: 'Innova / Prime' },
  { id: 'Tempo Traveller', label: 'Tempo / Van' },
  { id: 'Acting Driver', label: 'Acting Driver' }
];

function cleanPhone(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10);
}

function buildWaLink(phone, text = '') {
  const clean = cleanPhone(phone);
  if (clean.length !== 10) return '#';
  const base = `https://wa.me/91${clean}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * Splits "Medavakkam (South & OMR)" into { area: "Medavakkam", zone: "South & OMR" }
 * without ever duplicating the zone text.
 */
function parseAreaAndZone(rawArea = '', rawZone = '') {
  let area = String(rawArea || '').trim();
  let zone = String(rawZone || '').trim();

  const parenMatch = area.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch) {
    area = parenMatch[1].trim();
    if (!zone) zone = parenMatch[2].trim();
  }

  // Strip trailing ", Chennai" if present
  area = area.replace(/,\s*chennai$/i, '').trim();

  // Match canonical zone ID
  if (zone) {
    const matchedZone = CHENNAI_ZONES.find(
      (z) =>
        z.id.toLowerCase() === zone.toLowerCase() ||
        z.label.toLowerCase() === zone.toLowerCase()
    );
    if (matchedZone) zone = matchedZone.id;
  }

  if (!zone) {
    zone = inferZoneFromAddress(area) || 'South & OMR';
  }

  return { area: area || 'Chennai', zone };
}

/**
 * Accurately parses vehicles from real /attach-cab/ sheet rows:
 * notes format: "#1: Maruti Ertiga [TN 18 CF 5656 • Yellow Board • With Carrier]"
 * details format: "1 Vehicle(s) (Maruti Ertiga) - Plate: Yellow Board"
 */
function parseLeadVehicles(lead) {
  if (Array.isArray(lead.vehicles) && lead.vehicles.length > 0) {
    return lead.vehicles.map((v) => {
      const model = String(v.model || '').trim() || 'Sedan';
      return {
        model,
        category: v.category || normalizeVehicleCategory(model),
        plate: v.plate ? formatIndianPlateNumber(String(v.plate)) || String(v.plate).toUpperCase() : '',
        boardType: v.boardType || 'Yellow Board',
        carrier: v.carrier || ''
      };
    });
  }

  const notes = String(lead.notes || '');
  const parsed = [];

  // Primary parser: "#1: Maruti Ertiga [TN 18 CF 5656 • Yellow Board • With Carrier]"
  const regex = /#\d+:\s*([^\[\n|]+?)\s*\[([^\]]+)\]/g;
  let m;
  while ((m = regex.exec(notes)) !== null) {
    const model = m[1].trim();
    const parts = m[2].split(/[•|]/).map((s) => s.trim()).filter(Boolean);
    let plate = '';
    let boardType = '';
    let carrier = '';

    for (const part of parts) {
      if (/yellow\s*board|white\s*board/i.test(part)) {
        boardType = /white/i.test(part) ? 'White Board' : 'Yellow Board';
      } else if (/carrier/i.test(part)) {
        carrier = /no\s*carrier/i.test(part) ? 'No Carrier' : 'With Carrier';
      } else if (!plate && /[A-Z]{2}\s*\d/i.test(part)) {
        plate = formatIndianPlateNumber(part) || part.toUpperCase();
      }
    }

    parsed.push({
      model,
      category: normalizeVehicleCategory(model),
      plate,
      boardType: boardType || 'Yellow Board',
      carrier
    });
  }

  if (parsed.length > 0) return parsed;

  // Fallback parser for older rows: "1 Vehicle(s) (Maruti Ertiga) - Plate: Yellow Board"
  if (lead.category !== 'Driver Job Only') {
    const details = String(lead.details || '').replace(/Vehicle\(s\)/gi, 'Vehicles');
    const parenMatches = [...details.matchAll(/\(([^()]+)\)/g)].map((x) => x[1].trim()).filter(Boolean);
    const model = parenMatches[0] || String(lead.cars || '').trim();
    if (model) {
      const boardType = /white\s*board/i.test(details) ? 'White Board' : 'Yellow Board';
      const plateMatch = details.match(/\b([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{3,4})\b/i);
      return [
        {
          model,
          category: normalizeVehicleCategory(model),
          plate: plateMatch ? formatIndianPlateNumber(plateMatch[1]) : '',
          boardType,
          carrier: ''
        }
      ];
    }
  }

  return [];
}

function parseTimestamp(raw) {
  if (!raw) return 0;
  const iso = Date.parse(raw);
  if (!Number.isNaN(iso)) return iso;
  const m = String(raw).match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:,?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?)?/i);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]) - 1;
    const year = Number(m[3]);
    let hours = Number(m[4] || 0);
    const mins = Number(m[5] || 0);
    const ampm = (m[6] || '').toLowerCase();
    if (ampm === 'pm' && hours < 12) hours += 12;
    if (ampm === 'am' && hours === 12) hours = 0;
    return new Date(year, month, day, hours, mins).getTime();
  }
  return 0;
}

function formatShortDate(ts, fallback = '') {
  if (!ts) return fallback;
  try {
    return new Date(ts).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch (_) {
    return fallback;
  }
}

function normalizeDriverRecord(d) {
  const vehicle = String(d?.vehicle || '').trim() || 'Swift Dzire';
  const category = d?.category || normalizeVehicleCategory(vehicle);
  const { area, zone } = parseAreaAndZone(d?.area || d?.city || '', d?.zone || '');
  return {
    id: String(d?.id || `DRV-${Date.now()}`),
    name: String(d?.name || '').trim() || 'Unnamed Driver',
    phone: cleanPhone(d?.phone),
    category,
    vehicle,
    plate: d?.plate ? formatIndianPlateNumber(String(d.plate)) || String(d.plate).toUpperCase() : '',
    zone,
    area,
    boardType: d?.boardType || (category === 'Acting Driver' ? '' : 'Yellow Board'),
    carrier: d?.carrier || '',
    notes: String(d?.notes || '').trim(),
    createdAt: d?.createdAt || '',
    updatedAt: d?.updatedAt || ''
  };
}

function getNextDriverId(existing, offset = 0) {
  let maxNum = 100;
  for (const d of existing || []) {
    const m = String(d?.id || '').match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum && n < 999999) maxNum = n;
    }
  }
  return `KT-DRV-${maxNum + 1 + offset}`;
}

function matchesSearch(haystack, rawQuery, itemZone) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    const compact = tok.replace(/[^a-z0-9]/g, '');
    if (haystack.includes(tok) || (compact.length >= 3 && haystack.includes(compact))) {
      return true;
    }
    const locHits = matchChennaiLocality(tok);
    if (locHits.length > 0 && itemZone) {
      return locHits.some(
        (loc) =>
          haystack.includes(loc.name.toLowerCase()) ||
          loc.zoneId.toLowerCase() === String(itemZone).toLowerCase()
      );
    }
    return false;
  });
}

const EMPTY_FORM = {
  id: '',
  name: '',
  phone: '',
  category: 'Sedan',
  vehicle: 'Swift Dzire',
  plate: '',
  zone: 'South & OMR',
  area: '',
  boardType: 'Yellow Board',
  carrier: 'With Carrier',
  notes: ''
};

export default function FleetDirectoryDesk() {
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

  const [sheetUrl] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_GOOGLE_SHEET_URL;
    return sanitizeSheetUrl(window.localStorage?.getItem(GOOGLE_SHEET_URL_KEY));
  });

  const [activeTab, setActiveTab] = useState('fleet'); // 'fleet' | 'pending'
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'

  const [drivers, setDrivers] = useState(() => {
    const deletedSet = new Set(loadDeletedIds(DELETED_DRIVER_IDS_KEY));
    return loadJsonArray(DRIVERS_STORAGE_KEY)
      .filter((d) => !deletedSet.has(normalizeIdKey(d?.id)))
      .map(normalizeDriverRecord);
  });
  const [pendingLeads, setPendingLeads] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState(null);

  // Filters (applied cleanly to whichever tab is active)
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [areaFilter, setAreaFilter] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDriverId, setEditingDriverId] = useState(null);
  const [formState, setFormState] = useState(EMPTY_FORM);

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr && curr.msg === msg ? null : curr));
    }, 3000);
  }, []);

  useEffect(() => {
    saveJsonArray(DRIVERS_STORAGE_KEY, drivers);
  }, [drivers]);

  const fetchActiveDrivers = useCallback(async () => {
    await flushOutbox(sheetUrl);
    const res = await fetch(sheetUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.drivers)) {
      const deletedSet = new Set(loadDeletedIds(DELETED_DRIVER_IDS_KEY));
      const remote = decodeRemoteDrivers(data.drivers, deletedSet).map(normalizeDriverRecord);
      setDrivers((prev) => {
        const byId = new Map(remote.map((d) => [normalizeIdKey(d.id), d]));
        for (const local of prev) {
          const k = normalizeIdKey(local.id);
          if (!deletedSet.has(k) && !byId.has(k)) {
            byId.set(k, local);
          }
        }
        return Array.from(byId.values());
      });
    }
  }, [sheetUrl]);

  const fetchPendingLeads = useCallback(async () => {
    let rawLeads = [];
    try {
      const res = await fetch('/api/record-driver-lead', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.leads) && data.leads.length > 0) {
          rawLeads = data.leads;
        }
      }
    } catch (_) {}

    if (rawLeads.length === 0 && DRIVER_LEADS_WEBHOOK_URL) {
      try {
        const gRes = await fetch(DRIVER_LEADS_WEBHOOK_URL, { redirect: 'follow' });
        if (gRes.ok) {
          const gData = await gRes.json();
          if (gData && Array.isArray(gData.leads)) {
            rawLeads = gData.leads;
          }
        }
      } catch (_) {}
    }

    let dismissed = [];
    try {
      dismissed = JSON.parse(window.localStorage?.getItem(DISMISSED_LEADS_KEY) || '[]');
    } catch (_) {}
    const dismissedSet = new Set(dismissed.map((x) => String(x || '').trim()));

    const byPhone = new Map();

    rawLeads.forEach((l) => {
      const phone = cleanPhone(l.phone);
      const rawId = String(l.leadId || l.id || '').trim();
      const name = String(l.name || l.applicantName || '').trim();

      // Skip test/garbage rows or already approved/dismissed rows
      if (phone.length !== 10 || phone === '9999999999' || phone.startsWith('00000')) return;
      if (/test/i.test(rawId) || /\(test\)/i.test(name) || /testing automated/i.test(String(l.notes || ''))) return;
      if (l.status === 'Approved' || l.status === 'Dismissed') return;
      if (dismissedSet.has(phone)) return;

      const vehicles = parseLeadVehicles(l);
      const { area, zone } = parseAreaAndZone(l.area || l.city || '', l.zone || '');
      const ts = parseTimestamp(l.timestamp || l.date);
      const isActing = l.category === 'Driver Job Only' || vehicles.length === 0;
      const primaryCategory = isActing
        ? 'Acting Driver'
        : vehicles[0].category || normalizeVehicleCategory(vehicles[0].model);

      // Only keep a real https:// URL if present (never fake search links)
      const rawFolder = String(l.driveFolderUrl || l.folderUrl || '').trim();
      const realDocUrl = rawFolder.startsWith('http') ? rawFolder : '';

      // Clean extra notes (avoid repeating the "#1: Model [Plate]" line already rendered cleanly)
      const cleanedNotes = isActing
        ? String(l.notes || l.details || '').trim()
        : String(l.notes || '')
            .replace(/#\d+:\s*[^\[\n|]+?\s*\[[^\]]+\]/g, '')
            .replace(/^[|\s•-]+|[|\s•-]+$/g, '')
            .trim();

      const item = {
        key: phone,
        leadId: rawId || phone,
        name: name || 'Partner Driver',
        phone,
        area,
        zone,
        isActing,
        category: primaryCategory,
        vehicles,
        extraNotes: cleanedNotes,
        docUrl: realDocUrl,
        ts,
        dateLabel: formatShortDate(ts, String(l.timestamp || l.date || ''))
      };

      const existing = byPhone.get(phone);
      if (!existing) {
        byPhone.set(phone, item);
      } else {
        // Keep the entry with more complete vehicle info, or newer timestamp
        const itemScore = (item.vehicles.length > 0 ? 10 : 0) + (item.vehicles[0]?.plate ? 5 : 0);
        const existingScore = (existing.vehicles.length > 0 ? 10 : 0) + (existing.vehicles[0]?.plate ? 5 : 0);
        if (itemScore > existingScore || (itemScore === existingScore && item.ts > existing.ts)) {
          byPhone.set(phone, item);
        }
      }
    });

    const list = Array.from(byPhone.values()).sort((a, b) => b.ts - a.ts);
    setPendingLeads(list);
  }, []);

  const syncAll = useCallback(
    async (silent = false) => {
      setSyncing(true);
      try {
        await Promise.allSettled([fetchActiveDrivers(), fetchPendingLeads()]);
        if (!silent) showToast('Synced.');
      } catch (_) {
        if (!silent) showToast('Sync failed — showing cached data.', 'error');
      } finally {
        setSyncing(false);
      }
    },
    [fetchActiveDrivers, fetchPendingLeads, showToast]
  );

  useEffect(() => {
    if (isUnlocked) syncAll(true);
  }, [isUnlocked, syncAll]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      setIsUnlocked(true);
      setPinError(false);
      try {
        window.sessionStorage?.setItem(PIN_KEY, 'true');
        window.localStorage?.setItem(
          PIN_REMEMBER_UNTIL_KEY,
          String(Date.now() + PIN_REMEMBER_DAYS * 86400000)
        );
      } catch (_) {}
    } else {
      setPinError(true);
    }
  };

  // Current tab dataset for accurate dynamic counts and dropdown options
  const activeDataset = activeTab === 'fleet' ? drivers : pendingLeads;

  const categoryCounts = useMemo(() => {
    const counts = { all: activeDataset.length };
    CATEGORY_TABS.forEach((c) => {
      if (c.id !== 'all') counts[c.id] = 0;
    });
    activeDataset.forEach((item) => {
      const cat = item.category || 'Sedan';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [activeDataset]);

  const zoneCounts = useMemo(() => {
    const counts = { all: activeDataset.length };
    CHENNAI_ZONES.forEach((z) => {
      counts[z.id] = 0;
    });
    activeDataset.forEach((item) => {
      const z = item.zone || 'South & OMR';
      counts[z] = (counts[z] || 0) + 1;
    });
    return counts;
  }, [activeDataset]);

  const availableModels = useMemo(() => {
    const set = new Set();
    activeDataset.forEach((item) => {
      if (activeTab === 'fleet') {
        if (item.vehicle) set.add(item.vehicle);
      } else {
        (item.vehicles || []).forEach((v) => {
          if (v.model) set.add(v.model);
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeDataset, activeTab]);

  const availableAreas = useMemo(() => {
    const map = new Map();
    activeDataset.forEach((item) => {
      if (item.area) map.set(item.area.toLowerCase(), item.area);
    });
    ALL_CHENNAI_LOCALITIES.forEach((loc) => {
      if (!map.has(loc.name.toLowerCase())) map.set(loc.name.toLowerCase(), loc.name);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [activeDataset]);

  // Filtered Active Fleet
  const filteredDrivers = useMemo(() => {
    const areaQ = areaFilter.trim().toLowerCase();
    return drivers.filter((d) => {
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      if (modelFilter !== 'all' && d.vehicle.toLowerCase() !== modelFilter.toLowerCase()) return false;
      if (zoneFilter !== 'all' && d.zone !== zoneFilter) return false;
      if (areaQ) {
        const areaHay = `${d.area} ${d.zone}`.toLowerCase();
        const locHits = matchChennaiLocality(areaQ);
        if (!areaHay.includes(areaQ) && !locHits.some((loc) => areaHay.includes(loc.name.toLowerCase()))) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const hay = [
          d.name,
          d.phone,
          d.vehicle,
          d.category,
          d.plate,
          String(d.plate || '').replace(/[^a-z0-9]/gi, ''),
          d.area,
          d.zone,
          d.notes
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!matchesSearch(hay, searchQuery, d.zone)) return false;
      }
      return true;
    });
  }, [drivers, categoryFilter, modelFilter, zoneFilter, areaFilter, searchQuery]);

  // Filtered Pending Leads
  const filteredPending = useMemo(() => {
    const areaQ = areaFilter.trim().toLowerCase();
    return pendingLeads.filter((l) => {
      if (categoryFilter !== 'all') {
        const matchesCat =
          l.category === categoryFilter ||
          (l.vehicles || []).some((v) => v.category === categoryFilter);
        if (!matchesCat) return false;
      }
      if (modelFilter !== 'all') {
        const matchesModel = (l.vehicles || []).some(
          (v) => v.model.toLowerCase() === modelFilter.toLowerCase()
        );
        if (!matchesModel) return false;
      }
      if (zoneFilter !== 'all' && l.zone !== zoneFilter) return false;
      if (areaQ) {
        const areaHay = `${l.area} ${l.zone}`.toLowerCase();
        const locHits = matchChennaiLocality(areaQ);
        if (!areaHay.includes(areaQ) && !locHits.some((loc) => areaHay.includes(loc.name.toLowerCase()))) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const vehText = (l.vehicles || [])
          .map((v) => `${v.model} ${v.plate} ${String(v.plate || '').replace(/[^a-z0-9]/gi, '')}`)
          .join(' ');
        const hay = [l.name, l.phone, l.category, l.area, l.zone, vehText, l.extraNotes]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!matchesSearch(hay, searchQuery, l.zone)) return false;
      }
      return true;
    });
  }, [pendingLeads, categoryFilter, modelFilter, zoneFilter, areaFilter, searchQuery]);

  const hasFilters =
    searchQuery.trim() !== '' ||
    categoryFilter !== 'all' ||
    modelFilter !== 'all' ||
    zoneFilter !== 'all' ||
    areaFilter.trim() !== '';

  const clearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setModelFilter('all');
    setZoneFilter('all');
    setAreaFilter('');
  };

  // Add / Edit / Delete Driver
  const openAddModal = () => {
    setEditingDriverId(null);
    setFormState({ ...EMPTY_FORM });
    setModalOpen(true);
  };

  const openEditModal = (driver) => {
    setEditingDriverId(driver.id);
    setFormState({
      id: driver.id,
      name: driver.name || '',
      phone: driver.phone || '',
      category: driver.category || 'Sedan',
      vehicle: driver.vehicle || 'Swift Dzire',
      plate: driver.plate || '',
      zone: driver.zone || 'South & OMR',
      area: driver.area || '',
      boardType: driver.boardType || 'Yellow Board',
      carrier: driver.carrier || 'With Carrier',
      notes: driver.notes || ''
    });
    setModalOpen(true);
  };

  const handleSaveDriver = (e) => {
    e.preventDefault();
    const name = formState.name.trim();
    const phone = cleanPhone(formState.phone);
    if (!name || phone.length !== 10) {
      showToast('Enter driver name and 10-digit mobile number.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const record = normalizeDriverRecord({
      ...formState,
      id: editingDriverId || getNextDriverId(drivers),
      name,
      phone,
      plate: formState.plate ? formatIndianPlateNumber(formState.plate) || formState.plate.toUpperCase() : '',
      createdAt: editingDriverId ? drivers.find((d) => d.id === editingDriverId)?.createdAt || nowIso : nowIso,
      updatedAt: nowIso
    });

    setDrivers((prev) =>
      editingDriverId ? prev.map((d) => (d.id === editingDriverId ? record : d)) : [record, ...prev]
    );
    postWithOutbox(sheetUrl, { action: 'SAVE_DRIVER', driver: record });
    setModalOpen(false);
    showToast(editingDriverId ? `Saved ${record.name}` : `Added ${record.name}`);
  };

  const handleDeleteDriver = (driver) => {
    if (!window.confirm(`Remove ${driver.name} (${driver.plate || driver.vehicle})?`)) return;
    markDeletedId(driver.id, DELETED_DRIVER_IDS_KEY);
    setDrivers((prev) => prev.filter((d) => normalizeIdKey(d.id) !== normalizeIdKey(driver.id)));
    postWithOutbox(sheetUrl, { action: 'DELETE_DRIVER', id: driver.id });
    showToast(`Removed ${driver.name}.`);
  };

  const handleCopyDriver = async (driver) => {
    const text = [
      `Driver: ${driver.name}`,
      `Phone: +91 ${driver.phone}`,
      `Vehicle: ${driver.vehicle}${driver.plate ? ` (${driver.plate})` : ''}`,
      `Location: ${driver.area}, ${driver.zone}`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${driver.name}'s details.`);
    } catch (_) {
      showToast('Clipboard blocked.', 'error');
    }
  };

  // Approve / Dismiss Pending Attachment
  const handleApproveLead = async (lead) => {
    const nowIso = new Date().toISOString();
    const newCards = [];

    if (lead.isActing || lead.vehicles.length === 0) {
      newCards.push(
        normalizeDriverRecord({
          id: getNextDriverId(drivers, 0),
          name: lead.name,
          phone: lead.phone,
          category: 'Acting Driver',
          vehicle: 'Acting Driver',
          plate: '',
          zone: lead.zone,
          area: lead.area,
          boardType: '',
          carrier: '',
          notes: lead.extraNotes || '',
          createdAt: nowIso,
          updatedAt: nowIso
        })
      );
    } else {
      lead.vehicles.forEach((v, idx) => {
        newCards.push(
          normalizeDriverRecord({
            id: getNextDriverId(drivers, idx),
            name: lead.name,
            phone: lead.phone,
            category: v.category || normalizeVehicleCategory(v.model),
            vehicle: v.model,
            plate: v.plate,
            zone: lead.zone,
            area: lead.area,
            boardType: v.boardType || 'Yellow Board',
            carrier: v.carrier || '',
            notes: lead.extraNotes || '',
            createdAt: nowIso,
            updatedAt: nowIso
          })
        );
      });
    }

    setDrivers((prev) => [...newCards, ...prev]);
    newCards.forEach((card) => {
      postWithOutbox(sheetUrl, { action: 'SAVE_DRIVER', driver: card });
    });

    try {
      await fetch('/api/record-driver-lead', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.leadId, status: 'Approved' })
      });
    } catch (_) {}

    try {
      const existing = JSON.parse(window.localStorage?.getItem(DISMISSED_LEADS_KEY) || '[]');
      window.localStorage?.setItem(
        DISMISSED_LEADS_KEY,
        JSON.stringify(Array.from(new Set([...existing, lead.phone])))
      );
    } catch (_) {}

    setPendingLeads((prev) => prev.filter((item) => item.phone !== lead.phone));
    showToast(`Approved ${lead.name} into Active Fleet.`);
  };

  const handleDismissLead = async (lead) => {
    if (!window.confirm(`Dismiss ${lead.name}?`)) return;
    try {
      await fetch('/api/record-driver-lead', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: lead.leadId, status: 'Dismissed' })
      });
    } catch (_) {}
    try {
      const existing = JSON.parse(window.localStorage?.getItem(DISMISSED_LEADS_KEY) || '[]');
      window.localStorage?.setItem(
        DISMISSED_LEADS_KEY,
        JSON.stringify(Array.from(new Set([...existing, lead.phone])))
      );
    } catch (_) {}
    setPendingLeads((prev) => prev.filter((item) => item.phone !== lead.phone));
    showToast(`Dismissed ${lead.name}.`);
  };

  // PIN Lock Gate
  if (!isUnlocked) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 flex items-center justify-center p-4">
        <form
          onSubmit={handlePinSubmit}
          aria-labelledby="fleet-lock-title"
          className="bg-white rounded-2xl p-6 max-w-xs w-full shadow-2xl space-y-4 text-center"
        >
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id="fleet-lock-title" className="font-bold text-base text-slate-900">
              Fleet &amp; Attachments
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">Enter 4-digit Admin PIN</p>
          </div>
          <div>
            <label htmlFor="fleet-admin-pin" className="sr-only">
              Admin PIN
            </label>
            <input
              id="fleet-admin-pin"
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                setPinInput(v);
                setPinError(false);
                if (v === ADMIN_PIN) {
                  setIsUnlocked(true);
                  try {
                    window.sessionStorage?.setItem(PIN_KEY, 'true');
                    window.localStorage?.setItem(
                      PIN_REMEMBER_UNTIL_KEY,
                      String(Date.now() + PIN_REMEMBER_DAYS * 86400000)
                    );
                  } catch (_) {}
                }
              }}
              placeholder="••••"
              aria-invalid={pinError ? 'true' : undefined}
              className={`w-full text-center text-2xl tracking-[0.5em] font-mono font-bold py-2.5 rounded-xl border ${
                pinError ? 'border-red-500 bg-red-50' : 'border-slate-300 bg-slate-50'
              }`}
            />
            {pinError && (
              <p role="alert" className="text-xs font-semibold text-red-600 mt-1">
                Wrong PIN
              </p>
            )}
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl"
          >
            Unlock
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-slate-100 text-slate-900 pb-10">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-3 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 rounded-xl shadow-lg text-xs font-bold text-white ${
            toast.type === 'error' ? 'bg-red-600' : 'bg-slate-900'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Simple Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="/admin/"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
              aria-label="Back to Admin"
              title="Back to Admin"
            >
              <ArrowLeft className="w-4 h-4" />
            </a>
            <h1 className="font-bold text-sm sm:text-base truncate">Fleet &amp; Attachments</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => syncAll(false)}
              disabled={syncing}
              className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing' : 'Sync'}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[38px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Driver</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-5 pt-4 space-y-3.5">
        {/* Tabs + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div role="tablist" aria-label="Directory tabs" className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fleet'}
              onClick={() => {
                setActiveTab('fleet');
                setModelFilter('all');
              }}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-bold inline-flex items-center gap-2 ${
                activeTab === 'fleet' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Car className="w-4 h-4" />
              <span>Active Fleet ({drivers.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pending'}
              onClick={() => {
                setActiveTab('pending');
                setModelFilter('all');
              }}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-bold inline-flex items-center gap-2 ${
                activeTab === 'pending' ? 'bg-amber-500 text-slate-950' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Pending Attachments ({pendingLeads.length})</span>
            </button>
          </div>

          <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-pressed={viewMode === 'cards'}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                viewMode === 'cards' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                viewMode === 'table' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <search aria-label="Search and filter fleet" className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-5">
              <label htmlFor="fleet-search" className="block text-[11px] font-bold text-slate-600 mb-1">
                Search (Name, Phone, Plate, Vehicle, Area)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="fleet-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Ertiga, TN 18, Medavakkam, Saravanan…"
                  className="w-full min-h-[42px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-500 focus:outline-none text-base sm:text-sm"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="fleet-zone" className="block text-[11px] font-bold text-slate-600 mb-1">
                Zone
              </label>
              <select
                id="fleet-zone"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-sm"
              >
                <option value="all">All Zones ({activeDataset.length})</option>
                {CHENNAI_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label} ({zoneCounts[z.id] || 0})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="fleet-area" className="block text-[11px] font-bold text-slate-600 mb-1">
                Location / Area
              </label>
              <input
                id="fleet-area"
                type="text"
                list="fleet-areas-list"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                placeholder="Medavakkam…"
                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-sm"
              />
              <datalist id="fleet-areas-list">
                {availableAreas.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="fleet-model" className="block text-[11px] font-bold text-slate-600 mb-1">
                Vehicle
              </label>
              <select
                id="fleet-model"
                value={modelFilter}
                onChange={(e) => setModelFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-sm"
              >
                <option value="all">All Vehicles</option>
                {availableModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Vehicle Category Chips + Result Count */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_TABS.map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    aria-pressed={active}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {cat.label} ({categoryCounts[cat.id] || 0})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>
                Showing{' '}
                <strong className="text-slate-900">
                  {activeTab === 'fleet' ? filteredDrivers.length : filteredPending.length}
                </strong>{' '}
                of {activeDataset.length}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </search>

        {/* ============================================================ */}
        {/* TAB 1: ACTIVE FLEET                                          */}
        {/* ============================================================ */}
        {activeTab === 'fleet' && (
          <>
            {filteredDrivers.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                No drivers match your filters.
              </div>
            ) : viewMode === 'cards' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredDrivers.map((d) => (
                  <article
                    key={d.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
                  >
                    <header className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-bold text-sm text-slate-900 truncate">{d.name}</h2>
                        <p className="text-xs font-mono text-slate-500">+91 {d.phone || '—'}</p>
                      </div>
                      {d.plate && (
                        <span className="shrink-0 font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-950 border border-amber-300">
                          {d.plate}
                        </span>
                      )}
                    </header>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                          {d.vehicle}
                        </span>
                        {d.boardType && (
                          <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            {d.boardType}
                          </span>
                        )}
                        {d.carrier && (
                          <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            {d.carrier}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-slate-700">
                        <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className="font-semibold">{d.area}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{d.zone}</span>
                      </div>

                      {d.notes && <p className="text-[11px] text-slate-500">{d.notes}</p>}
                    </div>

                    <footer className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-1.5">
                        {d.phone && (
                          <>
                            <a
                              href={`tel:+91${d.phone}`}
                              className="min-h-[38px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                            >
                              <Phone className="w-3.5 h-3.5" /> Call
                            </a>
                            <a
                              href={buildWaLink(d.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> WA
                            </a>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyDriver(d)}
                          aria-label={`Copy ${d.name}`}
                          title="Copy"
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center"
                        >
                          <ClipboardCopy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(d)}
                          aria-label={`Edit ${d.name}`}
                          title="Edit"
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDriver(d)}
                          aria-label={`Delete ${d.name}`}
                          title="Delete"
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </footer>
                  </article>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th scope="col" className="py-2.5 px-3 font-bold">Driver</th>
                      <th scope="col" className="py-2.5 px-3 font-bold">Vehicle &amp; Plate</th>
                      <th scope="col" className="py-2.5 px-3 font-bold">Location</th>
                      <th scope="col" className="py-2.5 px-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDrivers.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{d.name}</div>
                          <div className="font-mono text-slate-500">+91 {d.phone}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-blue-800">{d.vehicle}</div>
                          {d.plate && (
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                              {d.plate}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{d.area}</div>
                          <div className="text-[11px] text-slate-500">{d.zone}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            {d.phone && (
                              <>
                                <a
                                  href={`tel:+91${d.phone}`}
                                  aria-label={`Call ${d.name}`}
                                  className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-900 text-white flex items-center justify-center"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                </a>
                                <a
                                  href={buildWaLink(d.phone)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`WhatsApp ${d.name}`}
                                  className="min-h-[34px] min-w-[34px] rounded-lg bg-emerald-600 text-white flex items-center justify-center"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(d)}
                              aria-label={`Edit ${d.name}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDriver(d)}
                              aria-label={`Delete ${d.name}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-red-50 text-red-600 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ============================================================ */}
        {/* TAB 2: PENDING /attach-cab/ ATTACHMENTS                      */}
        {/* ============================================================ */}
        {activeTab === 'pending' && (
          <>
            {filteredPending.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                No pending attachments match your filters.
              </div>
            ) : viewMode === 'cards' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredPending.map((lead) => (
                  <article
                    key={lead.key}
                    className="bg-white rounded-2xl border border-amber-200 p-4 flex flex-col justify-between gap-3"
                  >
                    <header className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-bold text-sm text-slate-900 truncate">{lead.name}</h2>
                        <p className="text-xs font-mono text-slate-500">
                          +91 {lead.phone}
                          {lead.dateLabel ? ` · ${lead.dateLabel}` : ''}
                        </p>
                      </div>
                      {lead.docUrl && (
                        <a
                          href={lead.docUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 text-[11px] font-bold px-2 py-1 rounded-lg bg-blue-50 text-blue-700 inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Doc
                        </a>
                      )}
                    </header>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-1 text-slate-700">
                        <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className="font-semibold">{lead.area}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{lead.zone}</span>
                      </div>

                      {lead.vehicles.length > 0 ? (
                        <div className="space-y-1.5">
                          {lead.vehicles.map((v, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-blue-800 truncate">{v.model}</div>
                                {(v.boardType || v.carrier) && (
                                  <div className="text-[11px] text-slate-500">
                                    {[v.boardType, v.carrier].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </div>
                              {v.plate && (
                                <span className="shrink-0 font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-950 border border-amber-300">
                                  {v.plate}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="font-bold text-slate-800">Acting Driver</div>
                          {lead.extraNotes && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{lead.extraNotes}</div>
                          )}
                        </div>
                      )}

                      {!lead.isActing && lead.extraNotes && (
                        <p className="text-[11px] text-slate-500">{lead.extraNotes}</p>
                      )}
                    </div>

                    <footer className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`tel:+91${lead.phone}`}
                          className="min-h-[38px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call
                        </a>
                        <a
                          href={buildWaLink(lead.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> WA
                        </a>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDismissLead(lead)}
                          className="min-h-[38px] px-2.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveLead(lead)}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                      </div>
                    </footer>
                  </article>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th scope="col" className="py-2.5 px-3 font-bold">Applicant</th>
                      <th scope="col" className="py-2.5 px-3 font-bold">Vehicle &amp; Plate</th>
                      <th scope="col" className="py-2.5 px-3 font-bold">Location</th>
                      <th scope="col" className="py-2.5 px-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPending.map((lead) => (
                      <tr key={lead.key} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{lead.name}</div>
                          <div className="font-mono text-slate-500">+91 {lead.phone}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          {lead.vehicles.length > 0 ? (
                            lead.vehicles.map((v, i) => (
                              <div key={i} className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-blue-800">{v.model}</span>
                                {v.plate && (
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                                    {v.plate}
                                  </span>
                                )}
                              </div>
                            ))
                          ) : (
                            <span className="font-semibold text-slate-700">Acting Driver</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{lead.area}</div>
                          <div className="text-[11px] text-slate-500">{lead.zone}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <a
                              href={`tel:+91${lead.phone}`}
                              aria-label={`Call ${lead.name}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-900 text-white flex items-center justify-center"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                            <a
                              href={buildWaLink(lead.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`WhatsApp ${lead.name}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-emerald-600 text-white flex items-center justify-center"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleApproveLead(lead)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissLead(lead)}
                              className="min-h-[34px] px-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold"
                            >
                              Dismiss
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {/* Simple Add / Edit Driver Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="driver-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <h2 id="driver-modal-title" className="font-bold text-sm text-slate-900">
                {editingDriverId ? 'Edit Driver' : 'Add Driver'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDriver} className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="drv-name" className="block text-xs font-bold text-slate-700 mb-1">
                    Driver Name *
                  </label>
                  <input
                    id="drv-name"
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="drv-phone" className="block text-xs font-bold text-slate-700 mb-1">
                    10-Digit Mobile *
                  </label>
                  <input
                    id="drv-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    pattern="\d{10}"
                    value={formState.phone}
                    onChange={(e) => setFormState((p) => ({ ...p, phone: cleanPhone(e.target.value) }))}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 font-mono text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="drv-vehicle" className="block text-xs font-bold text-slate-700 mb-1">
                    Vehicle Model
                  </label>
                  <input
                    id="drv-vehicle"
                    type="text"
                    list="modal-models"
                    value={formState.vehicle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormState((p) => ({ ...p, vehicle: val, category: normalizeVehicleCategory(val) }));
                    }}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 text-base sm:text-sm"
                  />
                  <datalist id="modal-models">
                    {ALL_STANDARDIZED_MODELS.map((m) => (
                      <option key={m.model} value={m.model} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="drv-category" className="block text-xs font-bold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    id="drv-category"
                    value={formState.category}
                    onChange={(e) => setFormState((p) => ({ ...p, category: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-sm"
                  >
                    {VEHICLE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                    <option value="Acting Driver">Acting Driver</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="drv-plate" className="block text-xs font-bold text-slate-700 mb-1">
                    Plate Number
                  </label>
                  <input
                    id="drv-plate"
                    type="text"
                    value={formState.plate}
                    onChange={(e) => setFormState((p) => ({ ...p, plate: e.target.value.toUpperCase() }))}
                    onBlur={(e) =>
                      setFormState((p) => ({
                        ...p,
                        plate: formatIndianPlateNumber(e.target.value) || e.target.value.toUpperCase()
                      }))
                    }
                    placeholder="TN 14 AK 2026"
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 font-mono uppercase text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="drv-area" className="block text-xs font-bold text-slate-700 mb-1">
                    Location / Area
                  </label>
                  <input
                    id="drv-area"
                    type="text"
                    list="modal-areas"
                    value={formState.area}
                    onChange={(e) => {
                      const val = e.target.value;
                      const inferred = inferZoneFromAddress(val);
                      setFormState((p) => ({ ...p, area: val, zone: inferred || p.zone }));
                    }}
                    placeholder="Medavakkam"
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 text-base sm:text-sm"
                  />
                  <datalist id="modal-areas">
                    {ALL_CHENNAI_LOCALITIES.map((loc) => (
                      <option key={loc.name} value={loc.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="drv-zone" className="block text-xs font-bold text-slate-700 mb-1">
                    Zone
                  </label>
                  <select
                    id="drv-zone"
                    value={formState.zone}
                    onChange={(e) => setFormState((p) => ({ ...p, zone: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-base sm:text-sm"
                  >
                    {CHENNAI_ZONES.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="drv-board" className="block text-xs font-bold text-slate-700 mb-1">
                    Board / Carrier
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      id="drv-board"
                      aria-label="Board Type"
                      value={formState.boardType}
                      onChange={(e) => setFormState((p) => ({ ...p, boardType: e.target.value }))}
                      className="min-h-[42px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
                    >
                      <option value="Yellow Board">Yellow Board</option>
                      <option value="White Board">White Board</option>
                      <option value="">None</option>
                    </select>
                    <select
                      aria-label="Carrier"
                      value={formState.carrier}
                      onChange={(e) => setFormState((p) => ({ ...p, carrier: e.target.value }))}
                      className="min-h-[42px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
                    >
                      <option value="With Carrier">With Carrier</option>
                      <option value="No Carrier">No Carrier</option>
                      <option value="">None</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="drv-notes" className="block text-xs font-bold text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  id="drv-notes"
                  type="text"
                  value={formState.notes}
                  onChange={(e) => setFormState((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional notes"
                  className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 text-base sm:text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
