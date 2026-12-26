import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Search, Calculator, Bot, MessageCircle, AlertCircle, PhoneCall, Phone, ExternalLink, Globe } from 'lucide-react';

function normalizePhoneDigits(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
}

function formatDisplayPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  const ten = digits.length >= 10 ? digits.slice(-10) : digits;
  if (ten.length === 10) return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
  return String(raw || '');
}

function classifyStatus(statusRaw) {
  const st = String(statusRaw || '').toLowerCase();
  if (st.includes('callback')) return 'callback';
  if (st.includes('search')) return 'search';
  if (st.includes('ai query')) return 'ai';
  if (st.includes('no whatsapp')) return 'abandoned';
  if (st.includes('whatsapp') || st.includes('call') || st.includes('quote sent') || st.includes('follow-up')) {
    return 'converted';
  }
  return 'abandoned';
}

function buildDispatchFollowUpWaUrl(row, phoneRaw) {
  const waDigits = normalizePhoneDigits(phoneRaw);
  if (!waDigits) return '';

  // Primary: send the exact Rate Summary captured from BookingEngine when the customer calculated
  const exactRateSummary = String(row.meta?.rateSummaryText || '').trim();
  if (exactRateSummary) {
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(exactRateSummary)}`;
  }

  // Fallback for legacy rows recorded before rateSummaryText was captured
  const refId = String(row.meta?.quoteRefId || row.quoteId || '').trim();
  const routeText = `${row.pickup || 'Chennai'} ➔ ${row.drop || 'Outstation'}`;
  const daysNum = Number(row.meta?.days || 0);
  const tripRaw = String(row.tripType || 'Outstation').trim();
  const tripLine =
    daysNum > 0 && /round/i.test(tripRaw) && !/\bday/i.test(tripRaw)
      ? `${tripRaw} (${daysNum} Day${daysNum > 1 ? 's' : ''})`
      : tripRaw;
  const pickupDate = String(row.meta?.pickupDate || '').trim() || 'As requested';
  const returnDate = String(row.meta?.returnDate || '').trim();
  const vehicleRaw = String(row.vehicle || 'Cab').trim();
  const vehicleLine = /\bac\b/i.test(vehicleRaw) ? vehicleRaw : `${vehicleRaw} AC`;
  const totalFare = Number(row.estimatedFare || 0);
  const isLargeVehicle = /tempo|urbania|bus|traveller|12|14|17|20|26/i.test(vehicleRaw);
  const advanceNum = isLargeVehicle ? 1000 : 500;
  const balanceNum = Math.max(0, totalFare - advanceNum);
  const distNum = Number(String(row.distanceKm || '').replace(/[^0-9.]/g, ''));

  const lines = [
    '*KALIDASS TRAVELS — QUOTATION*',
    ...(refId ? [`Ref: ${String(refId).replace(/^#/, '')}`] : []),
    '',
    '*TRIP*',
    `Route: ${routeText}`,
    ...(tripLine ? [tripLine] : []),
    `Date: ${pickupDate}`,
    ...(returnDate ? [`Return: ${returnDate}`] : []),
    `Cab: ${vehicleLine}`,
    '',
    '*FARE DETAILS*',
    ...(totalFare > 0 ? [`*Total Fare: ₹${totalFare.toLocaleString('en-IN')}*`] : []),
    ...(distNum > 0 ? [`Included: ${Math.round(distNum)} km`] : []),
    '',
    '*PAYMENT*',
    `Advance: ₹${advanceNum.toLocaleString('en-IN')}`,
    'UPI: saravn.appu@okhdfcbank',
    ...(totalFare > 0 ? [`Balance: *₹${balanceNum.toLocaleString('en-IN')} + Toll & Parking*`] : [])
  ];
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function getIstDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function parseMeta(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    if (raw && raw !== 'None') return JSON.parse(raw);
  } catch (_) {}
  return {};
}

function normalizePagePath(raw) {
  const s = String(raw || '').trim();
  if (!s || s === 'None') return '/';
  try {
    const u = s.startsWith('http') ? new URL(s) : new URL(s, 'https://kalidasstravels.in');
    const p = u.pathname || '/';
    return p === '/' ? '/' : (p.endsWith('/') ? p : `${p}/`);
  } catch (_) {
    const clean = s.split(/[?#]/)[0] || '/';
    if (clean === '/') return '/';
    const withLead = clean.startsWith('/') ? clean : `/${clean}`;
    return withLead.endsWith('/') ? withLead : `${withLead}/`;
  }
}

function formatPageLabel(rawPath, pageTitle = '') {
  const path = normalizePagePath(rawPath);
  if (path === '/') return 'Homepage';

  const trimmedTitle = String(pageTitle || '').trim();
  if (trimmedTitle && trimmedTitle.length <= 42 && !/^kalidass travels$/i.test(trimmedTitle)) {
    return trimmedTitle;
  }

  const clean = path.replace(/^\/|\/$/g, '');
  const lastSegment = clean.split('/').pop() || clean;
  return lastSegment
    .split('-')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatTabLabel(tabRaw) {
  const t = String(tabRaw || '').trim().toLowerCase();
  if (!t) return '';
  if (t === 'outstation') return 'Outstation';
  if (t === 'local') return 'Local Hourly';
  if (t === 'airport') return 'Airport Taxi';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default function SiteActivityView({ googleSheetUrl = '' }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [datePreset, setDatePreset] = useState('today'); // 'today' | 'yesterday' | '7d' | 'all' | 'custom'
  const [customDate, setCustomDate] = useState(getIstDateStr(0));
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'callback' | 'abandoned' | 'search' | 'ai' | 'converted'
  const [pageFilter, setPageFilter] = useState('all');

  const fetchActivity = async () => {
    setLoading(true);
    try {
      let list = [];
      const res = await fetch('/api/calculations.json');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.calculations)) {
          list = data.calculations;
        }
      }
      if (list.length === 0 && googleSheetUrl && googleSheetUrl.startsWith('http')) {
        try {
          const sep = googleSheetUrl.includes('?') ? '&' : '?';
          const gRes = await fetch(`${googleSheetUrl}${sep}action=get_calculations`, { redirect: 'follow' });
          if (gRes.ok) {
            const gData = await gRes.json();
            if (Array.isArray(gData?.calculations)) {
              list = gData.calculations.slice().reverse();
            }
          }
        } catch (_) {}
      }
      setRows(list.map(r => {
        const meta = parseMeta(r.meta || r.metadata);
        let isoDate = r.isoDate || meta.isoDate || '';
        if (!isoDate && r.timestamp) {
          const parsed = new Date(r.timestamp);
          if (!Number.isNaN(parsed.getTime())) {
            isoDate = parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          }
        }
        return { ...r, meta, isoDate };
      }));
    } catch (_) {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivity();
  }, []);

  const todayStr = getIstDateStr(0);
  const yesterdayStr = getIstDateStr(-1);
  const sevenDaysAgoStr = getIstDateStr(-6);

  const dateFiltered = useMemo(() => {
    return rows.filter(r => {
      if (datePreset === 'all') return true;
      if (!r.isoDate) return datePreset === 'today';
      if (datePreset === 'today') return r.isoDate === todayStr;
      if (datePreset === 'yesterday') return r.isoDate === yesterdayStr;
      if (datePreset === '7d') return r.isoDate >= sevenDaysAgoStr;
      if (datePreset === 'custom') return r.isoDate === customDate;
      return true;
    });
  }, [rows, datePreset, customDate, todayStr, yesterdayStr, sevenDaysAgoStr]);

  const counts = useMemo(() => {
    let callback = 0;
    let abandoned = 0;
    let search = 0;
    let ai = 0;
    let converted = 0;
    let fromAds = 0;

    dateFiltered.forEach(r => {
      const cat = classifyStatus(r.status);
      if (cat === 'callback') callback++;
      else if (cat === 'search') search++;
      else if (cat === 'ai') ai++;
      else if (cat === 'converted') converted++;
      else abandoned++;

      if (r.meta?.has_gclid || r.meta?.utm_campaign || r.meta?.utm_source) fromAds++;
    });

    return { callback, abandoned, search, ai, converted, fromAds, total: dateFiltered.length };
  }, [dateFiltered]);

  const pageOptions = useMemo(() => {
    const map = new Map();
    dateFiltered.forEach(r => {
      const p = normalizePagePath(r.sourcePage);
      const prev = map.get(p);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(p, {
          path: p,
          label: formatPageLabel(p, r.meta?.pageTitle),
          count: 1
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.path.localeCompare(b.path));
  }, [dateFiltered]);

  const displayed = useMemo(() => {
    return dateFiltered.filter(r => {
      if (typeFilter !== 'all' && classifyStatus(r.status) !== typeFilter) return false;
      if (pageFilter !== 'all' && normalizePagePath(r.sourcePage) !== pageFilter) return false;
      return true;
    });
  }, [dateFiltered, typeFilter, pageFilter]);

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Header & Date Controls */}
      <div className="bg-white dark:bg-[#1E1F20] border border-[#C4C7C5] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#1F1F1F] dark:text-[#E3E3E3]">Day-Wise Customer Activity &amp; Abandoned Quotes</h3>
          <p className="text-xs text-[#444746] dark:text-[#C4C7C5]">
            Tracks fare calculations (even without WhatsApp), site searches, AI queries &amp; Google Ads sources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: '7d', label: 'Last 7 Days' },
            { id: 'all', label: 'All' }
          ].map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => setDatePreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                datePreset === p.id ? 'bg-[#0B57D0] text-white' : 'bg-slate-100 dark:bg-[#282A2C] text-slate-700 dark:text-[#C4C7C5] hover:bg-slate-200 dark:hover:bg-[#383B3F]'
              }`}
            >
              {p.label}
            </button>
          ))}
          <input
            type="date"
            value={customDate}
            onChange={(e) => {
              setCustomDate(e.target.value);
              setDatePreset('custom');
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#4A4E52] text-xs font-semibold text-slate-700 dark:text-[#C4C7C5]"
          />
          <button
            type="button"
            onClick={fetchActivity}
            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#282A2C] hover:bg-slate-200 dark:hover:bg-[#383B3F] text-slate-700 dark:text-[#C4C7C5] text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div className="bg-indigo-50 dark:bg-indigo-950/45 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-indigo-800 dark:text-indigo-200 flex items-center gap-1">
            <PhoneCall className="w-3.5 h-3.5" /> Callback Leads
          </div>
          <div className="text-2xl font-extrabold text-indigo-950 dark:text-indigo-100 font-mono mt-1">{counts.callback}</div>
        </div>
        <div className="bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" /> Abandoned Quotes
          </div>
          <div className="text-2xl font-extrabold text-amber-950 dark:text-amber-200 font-mono mt-1">{counts.abandoned}</div>
        </div>
        <div className="bg-blue-50 dark:bg-[#0842A0]/35 border border-blue-200 dark:border-[#A8C7FA]/30 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-blue-800 dark:text-[#D3E3FD] flex items-center gap-1">
            <Search className="w-3.5 h-3.5" /> Site Searches
          </div>
          <div className="text-2xl font-extrabold text-blue-950 dark:text-[#D3E3FD] font-mono mt-1">{counts.search}</div>
        </div>
        <div className="bg-purple-50 dark:bg-purple-950/45 border border-purple-200 dark:border-purple-800/60 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-purple-800 dark:text-purple-200 flex items-center gap-1">
            <Bot className="w-3.5 h-3.5" /> AI Chat Queries
          </div>
          <div className="text-2xl font-extrabold text-purple-950 dark:text-purple-100 font-mono mt-1">{counts.ai}</div>
        </div>
        <div className="bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1">
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp / Calls
          </div>
          <div className="text-2xl font-extrabold text-emerald-950 dark:text-emerald-200 font-mono mt-1">{counts.converted}</div>
        </div>
        <div className="bg-slate-50 dark:bg-[#242628] border border-slate-200 dark:border-[#3C4043] rounded-2xl p-3">
          <div className="text-[11px] font-bold text-slate-700 dark:text-[#C4C7C5] flex items-center gap-1">
            <Calculator className="w-3.5 h-3.5" /> From Google Ads
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-[#E3E3E3] font-mono mt-1">{counts.fromAds}</div>
        </div>
      </div>

      {/* Type & Page Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All (${counts.total})` },
            { id: 'callback', label: `Callback Requested (${counts.callback})` },
            { id: 'abandoned', label: `Calculated (No WhatsApp) (${counts.abandoned})` },
            { id: 'search', label: `Site Searches (${counts.search})` },
            { id: 'ai', label: `AI Queries (${counts.ai})` },
            { id: 'converted', label: `WhatsApp / Calls (${counts.converted})` }
          ].map(f => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                typeFilter === f.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white dark:bg-[#1E1F20] text-slate-700 dark:text-[#C4C7C5] border-slate-300 dark:border-[#4A4E52] hover:bg-slate-50 dark:hover:bg-[#282A2C]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-[#9AA0A6] shrink-0" />
          <select
            aria-label="Filter by calculated page"
            value={pageFilter}
            onChange={(e) => setPageFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#4A4E52] bg-white dark:bg-[#1E1F20] text-xs font-semibold text-slate-700 dark:text-[#C4C7C5] max-w-[240px]"
          >
            <option value="all">All Pages ({counts.total})</option>
            {pageOptions.map(opt => (
              <option key={opt.path} value={opt.path}>
                {opt.label} ({opt.path}) — {opt.count}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Activity Table */}
      <div className="bg-white dark:bg-[#1E1F20] border border-[#C4C7C5] rounded-2xl">
        <div
          role="region"
          aria-label="Site Activity Log"
          tabIndex={0}
          className="overflow-x-auto max-h-[75vh] overflow-y-auto rounded-2xl focus-visible:outline-2 focus-visible:outline-m3-primary focus-visible:outline-offset-2"
        >
          <table className="kt-table w-full text-left text-xs">
            <thead className="text-slate-600 dark:text-[#C4C7C5] font-bold uppercase tracking-wider">
              <tr>
                <th scope="col" className="kt-sticky-corner bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] border-r border-slate-200/80 dark:border-[#3C4043] py-3 px-3 rounded-tl-2xl whitespace-nowrap">Time</th>
                <th scope="col" className="kt-sticky-th bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] py-3 px-3 whitespace-nowrap">Action / Status</th>
                <th scope="col" className="kt-sticky-th bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] py-3 px-3 whitespace-nowrap">Customer Contact</th>
                <th scope="col" className="kt-sticky-th bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] py-3 px-3 min-w-[200px]">Route / Search / Query</th>
                <th scope="col" className="kt-sticky-th bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] py-3 px-3 whitespace-nowrap">Vehicle &amp; Fare</th>
                <th scope="col" className="kt-sticky-th bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] py-3 px-3 whitespace-nowrap">Calculated On (Page)</th>
                <th scope="col" className="kt-sticky-th bg-slate-50 dark:bg-[#242628] border-b border-slate-200 dark:border-[#3C4043] py-3 px-3 rounded-tr-2xl whitespace-nowrap">Ad / Keyword</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#2E3134]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-[#9AA0A6]">Loading activity...</td>
                </tr>
              ) : displayed.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-[#9AA0A6]">No activity recorded for this filter.</td>
                </tr>
              ) : (
                displayed.slice(0, 150).map((r, idx) => {
                  const st = String(r.status || '');
                  const cat = classifyStatus(st);
                  const badgeCls = cat === 'callback'
                    ? 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800/60'
                    : cat === 'search'
                    ? 'bg-blue-100 dark:bg-[#0842A0]/60 text-blue-800 dark:text-[#D3E3FD]'
                    : cat === 'ai'
                    ? 'bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200'
                    : cat === 'converted'
                    ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200';
                  const leadPhone = r.phone || r.meta?.phone || '';
                  const waFollowUpUrl = leadPhone ? buildDispatchFollowUpWaUrl(r, leadPhone) : '';
                  const telHref = leadPhone ? `tel:+${normalizePhoneDigits(leadPhone)}` : '';

                  return (
                    <tr key={`${r.quoteId}-${idx}`} className={cat === 'callback' ? 'group bg-indigo-50 hover:bg-indigo-100/70 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/60' : 'group bg-white dark:bg-[#1E1F20] hover:bg-slate-50 dark:hover:bg-[#282A2C]'}>
                      <th scope="row" className={`kt-sticky-col py-2.5 px-3 text-left font-normal whitespace-nowrap text-slate-600 dark:text-[#C4C7C5] font-mono text-[11px] border-r border-slate-200/80 dark:border-[#3C4043] transition-colors ${cat === 'callback' ? 'bg-indigo-50 group-hover:bg-indigo-100 dark:bg-[#1c1f35] dark:group-hover:bg-[#232746]' : 'bg-white dark:bg-[#1E1F20] group-hover:bg-slate-50 dark:group-hover:bg-[#282A2C]'}`}>
                        {r.timestamp}
                      </th>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeCls}`}>
                          {st || 'Calculated'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {leadPhone ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 dark:text-[#E3E3E3] text-[11px]">
                              {formatDisplayPhone(leadPhone)}
                            </span>
                            <a
                              href={telHref}
                              title="Call Customer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 dark:bg-[#0842A0]/35 hover:bg-blue-100 dark:hover:bg-[#0842A0]/75 text-blue-900 dark:text-[#D3E3FD] border border-blue-200 dark:border-[#A8C7FA]/30 font-bold text-[11px] transition"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call</span>
                            </a>
                            {waFollowUpUrl && (
                              <a
                                href={waFollowUpUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Message on WhatsApp"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/45 hover:bg-emerald-100 dark:hover:bg-emerald-950/85 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60 font-bold text-[11px] transition"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-[#9AA0A6]">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-[#E3E3E3] max-w-xs truncate" title={`${r.pickup} -> ${r.drop}`}>
                        {r.tripType === 'Search' || st.includes('AI')
                          ? r.drop
                          : `${r.pickup || 'Chennai'} → ${r.drop || '-'}`}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {r.estimatedFare > 0 ? (
                          <span className="font-bold text-slate-900 dark:text-[#E3E3E3]">
                            {r.vehicle} • ₹{Number(r.estimatedFare).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-[#9AA0A6]">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-[#C4C7C5] max-w-[220px]">
                        {(() => {
                          const pagePath = normalizePagePath(r.sourcePage);
                          const pageLabel = formatPageLabel(pagePath, r.meta?.pageTitle);
                          const tabLabel = formatTabLabel(r.meta?.tab);
                          const landingPath = r.meta?.landingPage ? normalizePagePath(r.meta.landingPage) : '';
                          const showLanded = landingPath && landingPath !== pagePath;

                          return (
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-slate-900 dark:text-[#E3E3E3] truncate" title={pageLabel}>
                                  {pageLabel}
                                </span>
                                {tabLabel && (
                                  <span className="shrink-0 px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#282A2C] text-slate-600 dark:text-[#C4C7C5] text-[10px] font-semibold">
                                    {tabLabel}
                                  </span>
                                )}
                              </div>
                              <a
                                href={pagePath}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Open ${pagePath}`}
                                className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-700 dark:text-[#A8C7FA] hover:text-blue-900 hover:underline max-w-full truncate"
                              >
                                <span className="truncate">{pagePath}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                              {showLanded && (
                                <div
                                  className="text-[10px] text-slate-500 dark:text-[#9AA0A6] truncate"
                                  title={`First landed on ${landingPath}`}
                                >
                                  Landed: {formatPageLabel(landingPath)} ({landingPath})
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                        {r.meta?.utm_campaign || r.meta?.utm_term || r.meta?.has_gclid ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-200 font-semibold border border-emerald-200 dark:border-emerald-800/60">
                            {r.meta.utm_campaign || 'Google Ads'}
                            {r.meta.utm_term ? ` (${r.meta.utm_term})` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-[#9AA0A6]">Direct / Organic</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
