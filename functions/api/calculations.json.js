// Cloudflare Pages Function: /api/calculations.json
// Serves persisted R&D telemetry from Supabase (rd_calculations + rd_ai_chat_queries)
// merged with in-memory edge buffer as fallback.

import { getRecentQuotes } from './_quotesBuffer.js';
import { supabaseRequest } from './_supabase.js';

function formatIstTimestamp(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

function formatIstIsoDate(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function mapCalculationRow(row) {
  const meta =
    row.metadata && typeof row.metadata === 'object'
      ? row.metadata
      : (() => {
          try {
            return row.metadata ? JSON.parse(row.metadata) : {};
          } catch (_) {
            return {};
          }
        })();

  const createdAt = row.created_at || '';
  const isoDate = meta.isoDate || formatIstIsoDate(createdAt);

  return {
    id: row.id,
    quoteId: row.quote_id || '',
    timestamp: formatIstTimestamp(createdAt),
    isoDate,
    createdAt,
    sourcePage: row.source_page || '/',
    calculatorEngine: row.calculator_engine || 'Booking Engine',
    tripType: row.trip_type || 'Standard',
    pickup: row.pickup || 'Chennai',
    drop: row.drop_location || '',
    vehicle: row.vehicle || '',
    distanceKm: row.distance_km || 'N/A',
    estimatedFare: Number(row.estimated_fare || 0),
    status: row.status || 'Rate Locked',
    guestName: row.guest_name || '',
    phone: row.phone || '',
    meta,
    metadata: JSON.stringify(meta)
  };
}

function mapAiQueryRow(row) {
  const createdAt = row.created_at || '';
  const isoDate = formatIstIsoDate(createdAt);
  const meta = {
    isoDate,
    intent: row.intent || 'General Inquiry',
    engine: row.engine || '',
    sessionId: row.session_id || ''
  };

  return {
    id: `ai-${row.id}`,
    quoteId: `#AI-${row.id}`,
    timestamp: formatIstTimestamp(createdAt),
    isoDate,
    createdAt,
    sourcePage: row.source_page || '/',
    calculatorEngine: 'AI Concierge',
    tripType: row.intent || 'AI Query',
    pickup: 'Website',
    drop: row.user_query || '',
    vehicle: '-',
    distanceKm: '-',
    estimatedFare: 0,
    status: 'AI Query',
    guestName: '',
    phone: row.contact && row.contact !== 'None' ? row.contact : '',
    meta,
    metadata: JSON.stringify(meta)
  };
}

export async function handleCalculationsGet({ request, env }) {
  const url = request ? new URL(request.url) : null;
  const filterDate = url?.searchParams?.get('date') || '';

  const [calcRes, aiRes] = await Promise.all([
    supabaseRequest(env, 'rd_calculations?select=*&order=created_at.desc&limit=500'),
    supabaseRequest(env, 'rd_ai_chat_queries?select=*&order=created_at.desc&limit=200')
  ]);

  let calculations = [];
  if (calcRes.ok && Array.isArray(calcRes.data)) {
    calculations = calcRes.data.map(mapCalculationRow);
  }

  if (aiRes.ok && Array.isArray(aiRes.data)) {
    const aiRows = aiRes.data.map(mapAiQueryRow);
    calculations = [...calculations, ...aiRows];
  }

  // Merge any ultra-recent in-memory buffer items not yet in Supabase
  const bufferQuotes = getRecentQuotes();
  if (bufferQuotes.length > 0) {
    const seen = new Set(calculations.map(c => `${c.quoteId}|${c.status}|${c.drop}`));
    for (const b of bufferQuotes) {
      const key = `${b.quoteId}|${b.status}|${b.drop}`;
      if (!seen.has(key)) {
        calculations.push({
          ...b,
          isoDate: b.isoDate || formatIstIsoDate(new Date().toISOString())
        });
      }
    }
  }

  // Sort newest first by createdAt if available
  calculations.sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });

  if (filterDate) {
    calculations = calculations.filter(c => c.isoDate === filterDate);
  }

  return new Response(
    JSON.stringify({
      success: true,
      count: calculations.length,
      source: calcRes.configured ? (calcRes.ok ? 'supabase' : 'supabase_error_fallback') : 'memory_buffer',
      calculations
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store, max-age=0'
      }
    }
  );
}

export async function onRequestGet(context) {
  return handleCalculationsGet(context);
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
