// Cloudflare Pages Function: /api/record-calculation
// Logs website calculator & WhatsApp quote clicks to Supabase R&D table (rd_calculations), separate from Live Dispatch.

import { addQuoteToBuffer } from './_quotesBuffer.js';
import { supabaseRequest } from './_supabase.js';

export async function onRequestPost({ request, env }) {
  try {
    let data = {};
    try {
      data = await request.json();
    } catch (_) {
      try {
        const text = await request.text();
        data = JSON.parse(text);
      } catch (e) {}
    }

    const isEnquiry = data.type === 'enquiry' || data.leadType === 'enquiry';
    const defaultPrefix = isEnquiry ? '#ENQ-' : '#QT-';
    let incomingId = data.quoteId || (data.meta && data.meta.quoteRefId);
    let quoteId = '';
    if (incomingId) {
      const match = String(incomingId).match(/(?:QT|ENQ|KT|CALC|CALL|WA)-?(\d+)/i);
      const n = match ? parseInt(match[1], 10) : 0;
      if (n >= 101 && n <= 500) {
        quoteId = String(incomingId);
      }
    }
    if (!quoteId) {
      const recentList = typeof getRecentQuotes === 'function' ? getRecentQuotes() : [];
      quoteId = `${defaultPrefix}${101 + recentList.length}`;
    }
    const metaObj =
      typeof data.meta === 'object' && data.meta !== null
        ? data.meta
        : data.metadata
          ? { raw: data.metadata }
          : {};

    // Store in edge worker memory buffer
    addQuoteToBuffer({
      quoteId,
      timestamp: data.timestamp || new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      sourcePage: data.sourcePage || '/services/outstation-cabs/',
      calculatorEngine: data.calculatorEngine || 'Booking Engine',
      tripType: data.tripType || 'Round Trip',
      pickup: data.pickup || 'Chennai',
      drop: data.drop || 'Outstation',
      vehicle: data.vehicle || 'Swift Dzire',
      distanceKm: data.distanceKm || data.distance || 'N/A',
      estimatedFare: Number(data.estimatedFare || data.fare || data.estimate || 0),
      status: data.status || 'Rate Locked',
      metadata: typeof data.meta === 'object' ? JSON.stringify(data.meta) : (data.metadata || '')
    });

    // Store in Supabase R&D table (rd_calculations) — completely separate from Live Dispatch
    await supabaseRequest(env, 'rd_calculations', {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        quote_id: quoteId,
        source_page: String(data.sourcePage || '/services/outstation-cabs/'),
        calculator_engine: String(data.calculatorEngine || 'Booking Engine'),
        trip_type: String(data.tripType || 'Round Trip'),
        pickup: String(data.pickup || 'Chennai'),
        drop_location: String(data.drop || 'Outstation'),
        vehicle: String(data.vehicle || 'Swift Dzire'),
        distance_km: String(data.distanceKm || data.distance || 'N/A'),
        estimated_fare: Number(data.estimatedFare || data.fare || data.estimate || 0),
        status: String(data.status || 'Rate Locked'),
        guest_name: String(data.guestName || data.name || ''),
        phone: String(data.phone || data.mobile || ''),
        metadata: metaObj
      }
    }).catch(() => {});

    return new Response(JSON.stringify({ success: true, quoteId }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
