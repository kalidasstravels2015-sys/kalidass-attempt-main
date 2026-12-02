import { supabaseRequest } from './_supabase.js';

let edgeDriverSeq = 101;

// Cloudflare Pages Function: /api/record-driver-lead
// Logs driver/cab attachment leads to Supabase R&D table (rd_driver_leads).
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

    const leadId = data.leadId || `#KT-DRV-${edgeDriverSeq++}`;
    const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    await supabaseRequest(env, 'rd_driver_leads?on_conflict=lead_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: {
        lead_id: String(leadId),
        name: String(data.name || ''),
        phone: String(data.phone || ''),
        category: String(data.category || 'Attach Car'),
        car_count: String(data.carCount || '1 Car'),
        cars: String(data.cars || ''),
        license_type: String(data.licenseType || ''),
        experience: String(data.experience || ''),
        city: String(data.city || ''),
        has_dl_photo: Boolean(data.hasDlPhoto),
        has_rc_photo: Boolean(data.hasRcPhoto),
        notes: String(data.notes || '')
      }
    }).catch(() => {});

    return new Response(JSON.stringify({ success: true, leadId, timestamp, driveFolderUrl: '' }), {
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

export async function onRequestGet({ env }) {
  try {
    const res = await supabaseRequest(env, 'rd_driver_leads?select=*&order=created_at.desc&limit=500');
    if (res.ok && Array.isArray(res.data)) {
      const rawLeads = res.data.map((r) => ({
        leadId: r.lead_id,
        date: r.created_at,
        name: r.name,
        phone: r.phone,
        category: r.category,
        carCount: r.car_count,
        cars: r.cars,
        licenseType: r.license_type,
        experience: r.experience,
        city: r.city,
        hasDlPhoto: r.has_dl_photo,
        hasRcPhoto: r.has_rc_photo,
        notes: r.notes
      }));
      const phoneMap = new Map();
      const testLeads = [];
      rawLeads.forEach((l) => {
        const cleanPhone = String(l.phone || '').replace(/\D/g, '').slice(-10);
        const isTest =
          !cleanPhone ||
          cleanPhone.length !== 10 ||
          cleanPhone === '9999999999' ||
          cleanPhone.startsWith('00000') ||
          (/test|verify|applicant|visitor/i.test(l.name) && cleanPhone.length !== 10) ||
          String(l.leadId || '').includes('TEST');
        if (isTest) {
          testLeads.push(l);
        } else {
          if (!phoneMap.has(cleanPhone)) phoneMap.set(cleanPhone, []);
          phoneMap.get(cleanPhone).push(l);
        }
      });
      const deduplicated = [];
      phoneMap.forEach((group) => {
        group.sort((a, b) => {
          const aHasCar = a.details && a.details.includes('Car (') && !a.details.includes('Car ()');
          const bHasCar = b.details && b.details.includes('Car (') && !b.details.includes('Car ()');
          if (aHasCar && !bHasCar) return -1;
          if (!aHasCar && bHasCar) return 1;
          return 0;
        });
        deduplicated.push(group[0]);
      });
      const resultLeads = [...deduplicated, ...testLeads];

      return new Response(JSON.stringify({
        success: true,
        count: resultLeads.length,
        leads: resultLeads
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message, leads: [] }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
  return new Response(JSON.stringify({ success: true, leads: [] }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

export async function onRequestPatch({ request }) {
  try {
    const body = await request.json().catch(() => ({}));
    return new Response(JSON.stringify({ success: true, updated: body }), {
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
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
