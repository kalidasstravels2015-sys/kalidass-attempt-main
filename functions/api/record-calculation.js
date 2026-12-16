// Cloudflare Pages Function: /api/record-calculation
// Logs website calculator, search, & WhatsApp/Call clicks to Supabase R&D table (rd_calculations), separate from Live Dispatch.

import { addQuoteToBuffer, getRecentQuotes } from './_quotesBuffer.js';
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
    const isSearch = String(data.tripType || '').toLowerCase() === 'search' || String(data.status || '').toLowerCase().includes('search');
    const isCall = data.leadType === 'call' || String(data.status || '').toLowerCase().includes('call');
    const isWa = data.leadType === 'whatsapp' || String(data.status || '').toLowerCase().includes('whatsapp');

    const defaultPrefix = isEnquiry ? '#ENQ-' : isSearch ? '#SRCH-' : isCall ? '#CALL-' : isWa ? '#WA-' : '#QT-';
    const incomingId = String(data.quoteId || (data.meta && data.meta.quoteRefId) || '').trim();
    let quoteId = incomingId;
    if (!quoteId) {
      const recentList = getRecentQuotes();
      quoteId = `${defaultPrefix}${101 + recentList.length}-${Date.now().toString().slice(-4)}`;
    }

    const metaObj =
      typeof data.meta === 'object' && data.meta !== null
        ? { ...data.meta }
        : data.metadata
          ? { raw: data.metadata }
          : {};

    if (!metaObj.isoDate) {
      metaObj.isoDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    }

    const timestamp =
      data.timestamp ||
      new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

    let resolvedSourcePage = String(data.sourcePage || '').trim();
    if (!resolvedSourcePage) {
      try {
        const referer = request.headers.get('referer') || request.headers.get('referrer') || '';
        if (referer) {
          resolvedSourcePage = new URL(referer).pathname || '/';
        }
      } catch (_) {}
    }
    if (!resolvedSourcePage) {
      resolvedSourcePage = '/';
    }

    // Store in edge worker memory buffer
    addQuoteToBuffer({
      quoteId,
      timestamp,
      isoDate: metaObj.isoDate,
      createdAt: new Date().toISOString(),
      sourcePage: resolvedSourcePage,
      calculatorEngine: data.calculatorEngine || 'Booking Engine',
      tripType: data.tripType || 'Round Trip',
      pickup: data.pickup || 'Chennai',
      drop: data.drop || 'Outstation',
      vehicle: data.vehicle || 'Swift Dzire',
      distanceKm: data.distanceKm || data.distance || 'N/A',
      estimatedFare: Number(data.estimatedFare || data.fare || data.estimate || 0),
      status: data.status || 'Rate Locked',
      meta: metaObj,
      metadata: JSON.stringify(metaObj)
    });

    // Store in Supabase R&D table (rd_calculations) — completely separate from Live Dispatch
    const dbRes = await supabaseRequest(env, 'rd_calculations', {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        quote_id: quoteId,
        source_page: resolvedSourcePage,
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
    });

    return new Response(
      JSON.stringify({
        success: true,
        quoteId,
        persisted: dbRes.ok,
        ...(dbRes.ok ? {} : { dbError: dbRes.error || `HTTP ${dbRes.status}` })
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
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
