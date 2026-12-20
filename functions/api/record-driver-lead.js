import { supabaseRequest, uploadSupabaseStorage } from './_supabase.js';

let edgeDriverSeq = 101;
const DEFAULT_DRIVER_LEADS_WEBHOOK =
  'https://script.google.com/macros/s/AKfycbzjPh0a2ju-Xv9KRFQ5gCg9s5Y4P8QR9C2rkO4nh4XYBBO5QD-tbKIXWcDav2ydgaUW/exec';

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*'
};

// Cloudflare Pages Function: /api/record-driver-lead
// Logs driver/cab attachment leads to Supabase (rd_driver_leads),
// uploads DL / RC / Car photos to Supabase Storage (`driver-docs`),
// and forwards to Google Apps Script for Google Drive folder backup.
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
    const cleanLeadId = String(leadId).replace(/[^a-zA-Z0-9_-]/g, '') || `DRV-${Date.now()}`;
    const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    const firstVehicle = Array.isArray(data.vehicles) && data.vehicles.length > 0 ? data.vehicles[0] : null;
    const dlFile = data.dlFile?.base64 ? data.dlFile : null;
    const rcFile = firstVehicle?.rcFile?.base64 ? firstVehicle.rcFile : data.rcFile?.base64 ? data.rcFile : null;
    const carFile = firstVehicle?.carFile?.base64 ? firstVehicle.carFile : data.carFile?.base64 ? data.carFile : null;

    // 1. Upload photos to Supabase Storage (`driver-docs`) in parallel
    const stamp = Date.now();
    const [dlUpload, rcUpload, carUpload] = await Promise.all([
      dlFile
        ? uploadSupabaseStorage(env, 'driver-docs', `leads/${cleanLeadId}/dl-${stamp}.jpg`, dlFile.base64, dlFile.mimeType || 'image/jpeg')
        : Promise.resolve({ ok: false, publicUrl: '' }),
      rcFile
        ? uploadSupabaseStorage(env, 'driver-docs', `leads/${cleanLeadId}/rc-${stamp}.jpg`, rcFile.base64, rcFile.mimeType || 'image/jpeg')
        : Promise.resolve({ ok: false, publicUrl: '' }),
      carFile
        ? uploadSupabaseStorage(env, 'driver-docs', `leads/${cleanLeadId}/car-${stamp}.jpg`, carFile.base64, carFile.mimeType || 'image/jpeg')
        : Promise.resolve({ ok: false, publicUrl: '' })
    ]);

    const dlPhotoUrl = dlUpload.ok ? dlUpload.publicUrl : '';
    const rcPhotoUrl = rcUpload.ok ? rcUpload.publicUrl : '';
    const carPhotoUrl = carUpload.ok ? carUpload.publicUrl : '';

    // 2. Forward to Google Apps Script for Google Drive folder backup
    let driveFolderUrl = '';
    const webhookUrl =
      (data.webhookUrl && String(data.webhookUrl).startsWith('https://script.google.com/macros/s/')
        ? data.webhookUrl
        : '') || DEFAULT_DRIVER_LEADS_WEBHOOK;

    if (webhookUrl) {
      try {
        const gRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({
            type: 'driver_lead',
            leadId,
            timestamp,
            name: data.name || '',
            phone: data.phone || '',
            category: data.category || 'Attach Car',
            partnerType: data.partnerType || 'Owner-Driver',
            carCount: data.carCount || '1 Car',
            cars: data.cars || '',
            plateType: data.plateType || '',
            licenseType: data.licenseType || '',
            experience: data.experience || '',
            preferredDuty: data.preferredDuty || '',
            area: data.area || data.city || '',
            pincode: data.pincode || '',
            city: data.city || data.area || '',
            notes: data.notes || '',
            dlFile,
            rcFile,
            carFile
          })
        });
        if (gRes.ok) {
          const gData = await gRes.json().catch(() => null);
          if (gData && gData.driveFolderUrl) {
            driveFolderUrl = String(gData.driveFolderUrl).trim();
          }
        }
      } catch (_) {}
    }

    // 3. Save record to Supabase rd_driver_leads (with graceful fallback if extended columns aren't migrated yet)
    const baseRow = {
      lead_id: String(leadId),
      name: String(data.name || ''),
      phone: String(data.phone || ''),
      category: String(data.category || 'Attach Car'),
      car_count: String(data.carCount || '1 Car'),
      cars: String(data.cars || ''),
      license_type: String(data.licenseType || ''),
      experience: String(data.experience || ''),
      city: String(data.area || data.city || ''),
      has_dl_photo: Boolean(data.hasDlPhoto || dlFile),
      has_rc_photo: Boolean(data.hasRcPhoto || rcFile),
      notes: String(data.notes || '')
    };

    const extendedRow = {
      ...baseRow,
      pincode: String(data.pincode || ''),
      status: 'Pending',
      drive_folder_url: driveFolderUrl,
      dl_photo_url: dlPhotoUrl,
      rc_photo_url: rcPhotoUrl,
      car_photo_url: carPhotoUrl
    };

    const extRes = await supabaseRequest(env, 'rd_driver_leads?on_conflict=lead_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: extendedRow
    });

    if (!extRes.ok) {
      await supabaseRequest(env, 'rd_driver_leads?on_conflict=lead_id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: baseRow
      }).catch(() => {});
    }

    return new Response(
      JSON.stringify({
        success: true,
        leadId,
        timestamp,
        driveFolderUrl,
        dlPhotoUrl,
        rcPhotoUrl,
        carPhotoUrl
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: CORS_HEADERS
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
        area: r.city,
        pincode: r.pincode || '',
        status: r.status || 'Pending',
        hasDlPhoto: r.has_dl_photo,
        hasRcPhoto: r.has_rc_photo,
        driveFolderUrl: r.drive_folder_url || '',
        dlPhotoUrl: r.dl_photo_url || '',
        rcPhotoUrl: r.rc_photo_url || '',
        carPhotoUrl: r.car_photo_url || '',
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
          const aScore = (a.dlPhotoUrl || a.driveFolderUrl ? 5 : 0) + (a.cars ? 3 : 0);
          const bScore = (b.dlPhotoUrl || b.driveFolderUrl ? 5 : 0) + (b.cars ? 3 : 0);
          return bScore - aScore;
        });
        deduplicated.push(group[0]);
      });
      const resultLeads = [...deduplicated, ...testLeads];

      return new Response(
        JSON.stringify({
          success: true,
          count: resultLeads.length,
          leads: resultLeads
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message, leads: [] }), {
      status: 200,
      headers: CORS_HEADERS
    });
  }
  return new Response(JSON.stringify({ success: true, leads: [] }), {
    status: 200,
    headers: CORS_HEADERS
  });
}

export async function onRequestPatch({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const leadId = String(body?.leadId || '').trim();
    const status = String(body?.status || '').trim();
    if (leadId && status) {
      await supabaseRequest(env, `rd_driver_leads?lead_id=eq.${encodeURIComponent(leadId)}`, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: { status }
      }).catch(() => {});
    }
    return new Response(JSON.stringify({ success: true, updated: body }), {
      status: 200,
      headers: CORS_HEADERS
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: CORS_HEADERS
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
