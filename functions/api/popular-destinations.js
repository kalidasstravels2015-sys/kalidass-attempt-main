// Cloudflare Pages Function: /api/popular-destinations
// Computes dynamic top outstation destinations from Supabase (dispatch_trips + rd_calculations)
// using exponential time-decay weighting, cached at the Cloudflare edge for 1 hour.

import { supabaseRequest, getSupabaseConfig } from './_supabase.js';
import {
  DEFAULT_POPULAR_DESTINATIONS,
  DEFAULT_RANKING_CONFIG,
  rankPopularDestinations
} from '../../src/utils/popularDestinations.js';

const CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400'
};

export async function onRequestGet({ env }) {
  try {
    const cfg = getSupabaseConfig(env);
    if (!cfg.configured) {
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
            reason: 'supabase_unconfigured',
            updatedAt: new Date().toISOString()
          }
        }),
        { status: 200, headers: CACHE_HEADERS }
      );
    }

    const cutoffMs = Date.now() - DEFAULT_RANKING_CONFIG.lookbackDays * 86400000;
    const cutoffIso = encodeURIComponent(new Date(cutoffMs).toISOString());

    const [tripsRes, calcsRes] = await Promise.all([
      supabaseRequest(
        env,
        `dispatch_trips?select=id,manifest_status,pickup_date,data,created_at,updated_at&created_at=gte.${cutoffIso}&order=created_at.desc&limit=500`
      ),
      supabaseRequest(
        env,
        `rd_calculations?select=source_page,trip_type,drop_location,estimated_fare,phone,created_at&created_at=gte.${cutoffIso}&order=created_at.desc&limit=1000`
      )
    ]);

    const trips = tripsRes.ok && Array.isArray(tripsRes.data) ? tripsRes.data : [];
    const calculations = calcsRes.ok && Array.isArray(calcsRes.data) ? calcsRes.data : [];

    const result = rankPopularDestinations({ trips, calculations });

    return new Response(
      JSON.stringify({
        success: true,
        source: trips.length > 0 || calculations.length > 0 ? 'supabase' : 'fallback',
        ...result
      }),
      { status: 200, headers: CACHE_HEADERS }
    );
  } catch (err) {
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
}
