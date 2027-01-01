import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_POPULAR_DESTINATIONS,
  DEFAULT_RANKING_CONFIG,
  rankPopularDestinations
} from '../../utils/popularDestinations.js';

export const prerender = false;

const CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400'
};

function parseCsvLine(line: string): string[] {
  const matches = line.match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
  if (!matches) return [];
  return matches.map((m) => {
    let s = m.replace(/^,/, '').trim();
    if (s.startsWith('"') && s.endsWith('"')) {
      s = s.slice(1, -1).replace(/""/g, '"');
    }
    return s;
  });
}

function readEnvValue(key: string): string {
  if (process.env[key]) return String(process.env[key]).trim();
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const raw = fs.readFileSync(envPath, 'utf8');
      const re = new RegExp(`^${key}=([^\\r\\n]+)`, 'm');
      const match = raw.match(re);
      if (match && match[1]) return match[1].trim().replace(/^["']|["']$/g, '');
    }
  } catch (_) {}
  return '';
}

async function fetchSupabaseTable(url: string, key: string, queryPath: string) {
  try {
    const res = await fetch(`${url}/rest/v1/${queryPath}`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json'
      }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return [];
  }
}

function readLocalCalculationsCsv() {
  const csvPath = path.resolve(process.cwd(), 'Kalidass_Calculations_Log_2026.csv');
  if (!fs.existsSync(csvPath)) return [];
  try {
    const content = fs.readFileSync(csvPath, 'utf8');
    const lines = content.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length <= 1) return [];

    // Read only the most recent 1000 rows for speed
    const recentLines = lines.slice(Math.max(1, lines.length - 1000));
    return recentLines.map((line) => {
      const cols = parseCsvLine(line);
      return {
        timestamp: cols[1] || '',
        source_page: cols[2] || '',
        trip_type: cols[4] || '',
        drop_location: cols[6] || '',
        estimated_fare: cols[9] || ''
      };
    });
  } catch (_) {
    return [];
  }
}

export const GET: APIRoute = async () => {
  try {
    const supabaseUrl = (readEnvValue('SUPABASE_URL') || readEnvValue('PUBLIC_SUPABASE_URL')).replace(/\/+$/, '');
    const supabaseKey = readEnvValue('SUPABASE_SERVICE_ROLE_KEY') || readEnvValue('SUPABASE_ANON_KEY');

    let trips: any[] = [];
    let calculations: any[] = [];
    let source = 'fallback';

    if (supabaseUrl && supabaseKey) {
      const cutoffMs = Date.now() - DEFAULT_RANKING_CONFIG.lookbackDays * 86400000;
      const cutoffIso = encodeURIComponent(new Date(cutoffMs).toISOString());

      const [sbTrips, sbCalcs] = await Promise.all([
        fetchSupabaseTable(
          supabaseUrl,
          supabaseKey,
          `dispatch_trips?select=id,manifest_status,pickup_date,data,created_at,updated_at&created_at=gte.${cutoffIso}&order=created_at.desc&limit=500`
        ),
        fetchSupabaseTable(
          supabaseUrl,
          supabaseKey,
          `rd_calculations?select=source_page,trip_type,drop_location,estimated_fare,phone,created_at&created_at=gte.${cutoffIso}&order=created_at.desc&limit=1000`
        )
      ]);
      trips = sbTrips;
      calculations = sbCalcs;
      if (trips.length > 0 || calculations.length > 0) {
        source = 'supabase';
      }
    }

    if (trips.length === 0 && calculations.length === 0) {
      const localCalcs = readLocalCalculationsCsv();
      if (localCalcs.length > 0) {
        calculations = localCalcs;
        source = 'local_csv';
      }
    }

    const result = rankPopularDestinations({ trips, calculations });

    return new Response(
      JSON.stringify({
        success: true,
        source,
        ...result
      }),
      { status: 200, headers: CACHE_HEADERS }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: true,
        source: 'fallback',
        destinations: DEFAULT_POPULAR_DESTINATIONS,
        ranked: DEFAULT_POPULAR_DESTINATIONS.map((city) => ({
          city,
          score: 0,
          bookings: 0,
          searches: 0,
          isAnchor: DEFAULT_RANKING_CONFIG.anchors.includes(city)
        })),
        meta: {
          algorithm: 'exponential-time-decay-v1',
          error: err?.message || 'Unexpected error',
          updatedAt: new Date().toISOString()
        }
      }),
      { status: 200, headers: CACHE_HEADERS }
    );
  }
};
