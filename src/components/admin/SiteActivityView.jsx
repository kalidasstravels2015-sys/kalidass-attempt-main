import React, { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Search, Calculator, Bot, MessageCircle, AlertCircle, PhoneCall, Phone } from 'lucide-react';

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
  const routeText = `${row.pickup || 'Chennai'} to ${row.drop || 'Outstation'}`;
  const fareText = row.estimatedFare > 0 ? ` (Est. ₹${Number(row.estimatedFare).toLocaleString('en-IN')})` : '';
  const vehicleText = row.vehicle ? `${row.vehicle} for ` : '';
  const msg = [
    'Hi, Kalidass Travels Dispatch here.',
    `You requested a quote for ${vehicleText}${routeText}${fareText}.`,
    'Please share your travel date & pickup time to confirm.'
  ].join('\n');
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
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

export default function SiteActivityView({ googleSheetUrl = '' }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [datePreset, setDatePreset] = useState('today'); // 'today' | 'yesterday' | '7d' | 'all' | 'custom'
  const [customDate, setCustomDate] = useState(getIstDateStr(0));
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'callback' | 'abandoned' | 'search' | 'ai' | 'converted'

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

  const displayed = useMemo(() => {
    return dateFiltered.filter(r => {
      if (typeFilter === 'all') return true;
      return classifyStatus(r.status) === typeFilter;
    });
  }, [dateFiltered, typeFilter]);

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Header & Date Controls */}
      <div className="bg-white border border-[#C4C7C5] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#1F1F1F]">Day-Wise Customer Activity &amp; Abandoned Quotes</h3>
          <p className="text-xs text-[#444746]">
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
                datePreset === p.id ? 'bg-[#0B57D0] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
          />
          <button
            type="button"
            onClick={fetchActivity}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-indigo-800 flex items-center gap-1">
            <PhoneCall className="w-3.5 h-3.5" /> Callback Leads
          </div>
          <div className="text-2xl font-extrabold text-indigo-950 font-mono mt-1">{counts.callback}</div>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-amber-800 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" /> Abandoned Quotes
          </div>
          <div className="text-2xl font-extrabold text-amber-950 font-mono mt-1">{counts.abandoned}</div>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-blue-800 flex items-center gap-1">
            <Search className="w-3.5 h-3.5" /> Site Searches
          </div>
          <div className="text-2xl font-extrabold text-blue-950 font-mono mt-1">{counts.search}</div>
        </div>
        <div className="bg-purple-50 border border-purple-200 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-purple-800 flex items-center gap-1">
            <Bot className="w-3.5 h-3.5" /> AI Chat Queries
          </div>
          <div className="text-2xl font-extrabold text-purple-950 font-mono mt-1">{counts.ai}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp / Calls
          </div>
          <div className="text-2xl font-extrabold text-emerald-950 font-mono mt-1">{counts.converted}</div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
          <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
            <Calculator className="w-3.5 h-3.5" /> From Google Ads
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">{counts.fromAds}</div>
        </div>
      </div>

      {/* Type Filter Pills */}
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
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Activity Table */}
      <div className="bg-white border border-[#C4C7C5] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-3">Time</th>
                <th className="py-3 px-3">Action / Status</th>
                <th className="py-3 px-3">Customer Contact</th>
                <th className="py-3 px-3">Route / Search / Query</th>
                <th className="py-3 px-3">Vehicle &amp; Fare</th>
                <th className="py-3 px-3">Source Page</th>
                <th className="py-3 px-3">Ad / Keyword</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">Loading activity...</td>
                </tr>
              ) : displayed.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">No activity recorded for this filter.</td>
                </tr>
              ) : (
                displayed.slice(0, 150).map((r, idx) => {
                  const st = String(r.status || '');
                  const cat = classifyStatus(st);
                  const badgeCls = cat === 'callback'
                    ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                    : cat === 'search'
                    ? 'bg-blue-100 text-blue-800'
                    : cat === 'ai'
                    ? 'bg-purple-100 text-purple-800'
                    : cat === 'converted'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900';
                  const leadPhone = r.phone || r.meta?.phone || '';
                  const waFollowUpUrl = leadPhone ? buildDispatchFollowUpWaUrl(r, leadPhone) : '';
                  const telHref = leadPhone ? `tel:+${normalizePhoneDigits(leadPhone)}` : '';

                  return (
                    <tr key={`${r.quoteId}-${idx}`} className={cat === 'callback' ? 'bg-indigo-50/40 hover:bg-indigo-50/70' : 'hover:bg-slate-50/70'}>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                        {r.timestamp}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeCls}`}>
                          {st || 'Calculated'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {leadPhone ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 text-[11px]">
                              {formatDisplayPhone(leadPhone)}
                            </span>
                            <a
                              href={telHref}
                              title="Call Customer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold text-[11px] transition"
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
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold text-[11px] transition"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-xs truncate" title={`${r.pickup} -> ${r.drop}`}>
                        {r.tripType === 'Search' || st.includes('AI')
                          ? r.drop
                          : `${r.pickup || 'Chennai'} → ${r.drop || '-'}`}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {r.estimatedFare > 0 ? (
                          <span className="font-bold text-slate-900">
                            {r.vehicle} • ₹{Number(r.estimatedFare).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-[160px] truncate" title={r.sourcePage}>
                        {r.sourcePage || '/'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                        {r.meta?.utm_campaign || r.meta?.utm_term || r.meta?.has_gclid ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
                            {r.meta.utm_campaign || 'Google Ads'}
                            {r.meta.utm_term ? ` (${r.meta.utm_term})` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">Direct / Organic</span>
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
