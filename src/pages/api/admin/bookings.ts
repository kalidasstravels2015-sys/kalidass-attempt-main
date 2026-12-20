import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';

export const prerender = false;

function parseCsvLine(line: string): string[] {
  const matches = line.match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
  if (!matches) return [];
  return matches.map(m => {
    let s = m.replace(/^,/, '').trim();
    if (s.startsWith('"') && s.endsWith('"')) {
      s = s.slice(1, -1).replace(/""/g, '"');
    }
    return s;
  });
}

function escapeCsvCell(cell: any): string {
  const str = String(cell ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getEnvWebhook(): string {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const raw = fs.readFileSync(envPath, 'utf8');
      const match = raw.match(/(?:PUBLIC_)?GOOGLE_SHEET_WEBHOOK_URL=([^\r\n]+)/);
      if (match && match[1]) return match[1].trim();
    }
  } catch (_) {}
  return process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL || '';
}

export const GET: APIRoute = async ({ request, url }) => {
  try {
    const targetUrl = url || new URL(request.url);
    const actionQuery = (request.headers.get('x-action') || targetUrl.searchParams.get('action') || '').trim().toLowerCase();
    const queryRef = (request.headers.get('x-booking-id') || targetUrl.searchParams.get('bookingId') || targetUrl.searchParams.get('ref') || targetUrl.searchParams.get('id') || '').trim().toLowerCase();
    const customWebhook = targetUrl.searchParams.get('webhook') || getEnvWebhook();

    const csvPath = path.resolve(process.cwd(), 'Kalidass_Operations_Control_2026.csv');

    // Universal Delete / Cancel Handler via GET (supports query params and headers)
    if (actionQuery === 'delete' || actionQuery === 'cancel') {
      const deleteBookingId = (request.headers.get('x-booking-id') || targetUrl.searchParams.get('bookingId') || targetUrl.searchParams.get('id') || targetUrl.searchParams.get('ref') || queryRef || '').trim();
      if (deleteBookingId) {
        const targetId = deleteBookingId.toLowerCase();

        // 1. Remove from local Operations Control CSV
        if (fs.existsSync(csvPath)) {
          const content = fs.readFileSync(csvPath, 'utf8');
          const lines = content.trim().split(/\r?\n/).filter(Boolean);
          if (lines.length > 0) {
            const header = lines[0];
            const remainingLines = [header];
            for (let i = 1; i < lines.length; i++) {
              const row = parseCsvLine(lines[i]);
              const rowId = (row[0] || '').trim().toLowerCase();
              if (rowId !== targetId) {
                remainingLines.push(lines[i]);
              }
            }
            fs.writeFileSync(csvPath, remainingLines.join('\n') + '\n', 'utf8');
          }
        }

        // 2. Remove duty slip if present
        const slipsPath = path.resolve(process.cwd(), 'Kalidass_Duty_Slips_2026.json');
        if (fs.existsSync(slipsPath)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(slipsPath, 'utf8') || '[]');
            if (Array.isArray(parsed)) {
              const remainingSlips = parsed.filter((s: any) => (s?.bookingId || '').trim().toLowerCase() !== targetId);
              fs.writeFileSync(slipsPath, JSON.stringify(remainingSlips, null, 2), 'utf8');
            }
          } catch (_) {}
        }

        // 3. Forward delete & cancel to Google Sheets Webhook
        if (customWebhook && customWebhook.startsWith('http')) {
          try {
            await fetch(customWebhook, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain' },
              body: JSON.stringify({
                type: 'admin_booking_sync',
                action: 'delete',
                bookingId: deleteBookingId,
                manifestStatus: 'Cancelled'
              })
            });
          } catch (_) {}
        }

        return new Response(JSON.stringify({ success: true, bookingId: deleteBookingId, action: 'deleted' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store, max-age=0'
          }
        });
      }
    }

    let remoteBookings: any[] = [];

    // Fetch from Google Apps Script if configured
    if (customWebhook && customWebhook.startsWith('http')) {
      try {
        const remoteRes = await fetch(customWebhook, {
          method: 'GET',
          redirect: 'follow',
          headers: { 'Accept': 'application/json' }
        });
        if (remoteRes.ok) {
          const remoteJson = await remoteRes.json();
          if (remoteJson && remoteJson.success && Array.isArray(remoteJson.bookings)) {
            // Strictly exclude any cancelled bookings returned by remote
            remoteBookings = remoteJson.bookings.filter((b: any) => b && b.manifestStatus !== 'Cancelled');
          }
        }
      } catch (remoteErr: any) {
        console.warn('Google Sheet Sync bookings notice:', remoteErr.message);
      }
    }

    const bookings: any[] = [...remoteBookings];

    // Load duty slips if available to enrich booking
    let dutySlipsMap = new Map();
    const slipsPath = path.resolve(process.cwd(), 'Kalidass_Duty_Slips_2026.json');
    if (fs.existsSync(slipsPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(slipsPath, 'utf8') || '[]');
        if (Array.isArray(parsed)) {
          parsed.forEach((s: any) => {
            if (s.bookingId) dutySlipsMap.set(s.bookingId.toLowerCase(), s);
          });
        }
      } catch (_) {}
    }

    if (fs.existsSync(csvPath)) {
      const content = fs.readFileSync(csvPath, 'utf8');
      const lines = content.trim().split(/\r?\n/).filter(Boolean);

      for (let i = 1; i < lines.length; i++) {
        const row = parseCsvLine(lines[i]);
        if (row.length > 0 && row[0]) {
          const bId = row[0] || '';
          const manifestStatus = row[9] || 'Pending';
          if (manifestStatus === 'Cancelled') continue;

          const exists = bookings.some(b => b.bookingId.toLowerCase() === bId.toLowerCase());
          if (!exists) {
            const slip = dutySlipsMap.get(bId.toLowerCase()) || null;
            const kycRaw = row[6] || 'Pending';
            const advMatch = kycRaw.match(/(\d+)/);
            const parsedAdv = advMatch ? parseInt(advMatch[1], 10) : (kycRaw.includes('Advance Paid') ? 500 : 0);
            const termFare = parseInt(row[10] || '0', 10) || 0;
            bookings.push({
              bookingId: bId,
              guestNamePhone: row[1] || '',
              travelDateTime: row[2] || '',
              pickupAddress: row[3] || '',
              vehicleCategory: row[4] || 'Sedan',
              partySize: row[5] || '4 Seats',
              kycStatus: kycRaw,
              darshanStatus: row[7] || 'Unassigned',
              assignedChauffeur: row[8] || 'Unassigned',
              manifestStatus: manifestStatus,
              terminalFare: termFare,
              chauffeurPayout: parseInt(row[11] || '0', 10) || 0,
              companyMargin: parseInt(row[12] || '0', 10) || (termFare - (parseInt(row[11] || '0', 10) || 0)),
              advancePaid: parsedAdv,
              balanceDue: Math.max(0, termFare - parsedAdv),
              financialClosure: row[13] || 'Unreconciled',
              reviewStatus: row[14] || 'Pending',
              notes: row[15] || '',
              dutySlip: slip
            });
          }
        }
      }
    }

    if (queryRef) {
      const matched = bookings.find(b =>
        b.bookingId.toLowerCase().includes(queryRef) ||
        queryRef.includes(b.bookingId.toLowerCase().replace(/[^a-z0-9]/g, ''))
      );
      if (matched) {
        return new Response(JSON.stringify({ success: true, booking: matched }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store, max-age=0'
          }
        });
      }
    }

    return new Response(JSON.stringify({ success: true, count: bookings.length, bookings }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const targetUrl = new URL(request.url);
    let data: any = {};
    try {
      data = await request.json();
    } catch (_) {}

    const action = String(data.action || request.headers.get('x-action') || targetUrl.searchParams.get('action') || '').trim();
    const bookingId = String(data.bookingId || request.headers.get('x-booking-id') || targetUrl.searchParams.get('bookingId') || '').trim();
    const manifestStatusParam = String(data.manifestStatus || request.headers.get('x-manifest-status') || targetUrl.searchParams.get('manifestStatus') || '').trim();

    const csvPath = path.resolve(process.cwd(), 'Kalidass_Operations_Control_2026.csv');

    if (!fs.existsSync(csvPath)) {
      const header = 'Booking ID,Guest Name & Phone,Travel Date & Pickup Time,Pickup Address,Vehicle Category,Pilgrim Party Size,KYC Status,Darshan Ticket Status,Assigned Chauffeur & Plate,Chauffeur Manifest,Terminal Fare (Guest),Chauffeur Payout,Company Margin,Financial Closure,Review Status\n';
      fs.writeFileSync(csvPath, header, 'utf8');
    }

    const content = fs.readFileSync(csvPath, 'utf8');
    const lines = content.trim().split(/\r?\n/).filter(Boolean);

    // If deleting / cancelling a booking from Active Trips
    if ((action === 'delete' || action === 'cancel') && bookingId) {
      const targetId = bookingId.toLowerCase();

      // 1. Remove from local Operations Control CSV
      if (lines.length > 0) {
        const header = lines[0];
        const remainingLines = [header];
        for (let i = 1; i < lines.length; i++) {
          const row = parseCsvLine(lines[i]);
          const rowId = (row[0] || '').trim().toLowerCase();
          if (rowId !== targetId) {
            remainingLines.push(lines[i]);
          }
        }
        fs.writeFileSync(csvPath, remainingLines.join('\n') + '\n', 'utf8');
      }

      // 2. Remove duty slip if present
      const slipsPath = path.resolve(process.cwd(), 'Kalidass_Duty_Slips_2026.json');
      if (fs.existsSync(slipsPath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(slipsPath, 'utf8') || '[]');
          if (Array.isArray(parsed)) {
            const remainingSlips = parsed.filter((s: any) => (s?.bookingId || '').trim().toLowerCase() !== targetId);
            fs.writeFileSync(slipsPath, JSON.stringify(remainingSlips, null, 2), 'utf8');
          }
        } catch (_) {}
      }

      // 3. Forward delete & cancel to Google Sheets Webhook
      const webhookUrl = (data && data.webhookUrl) || getEnvWebhook();
      if (webhookUrl && webhookUrl.startsWith('http')) {
        try {
          await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
              type: 'admin_booking_sync',
              action: 'delete',
              bookingId: data.bookingId,
              manifestStatus: 'Cancelled'
            })
          });
        } catch (_) {}
      }

      return new Response(JSON.stringify({ success: true, bookingId: data.bookingId, action: 'deleted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    // If updating an existing booking (or if bookingId already exists in CSV)
    const existingRowIndex = bookingId
      ? lines.findIndex((line, idx) => idx > 0 && (parseCsvLine(line)[0] || '').trim().toLowerCase() === bookingId.toLowerCase())
      : -1;

    if ((data.action === 'update' && data.bookingId) || existingRowIndex !== -1) {
      let updated = false;
      const newLines = lines.map((line, idx) => {
        if (idx === 0) return line;
        const row = parseCsvLine(line);
        if ((row[0] || '').trim().toLowerCase() === bookingId.toLowerCase()) {
          updated = true;
          const advVal = data.advancePaid !== undefined ? Number(data.advancePaid) : undefined;
          const kycVal = advVal !== undefined ? (advVal > 0 ? `Advance Paid: ₹${advVal}` : 'Advance Pending') : (data.kycStatus !== undefined ? data.kycStatus : row[6]);
          const updatedRow = [
            row[0], // Booking ID
            data.guestNamePhone !== undefined ? data.guestNamePhone : row[1],
            data.travelDateTime !== undefined ? data.travelDateTime : row[2],
            data.pickupAddress !== undefined ? data.pickupAddress : row[3],
            data.vehicleCategory !== undefined ? data.vehicleCategory : row[4],
            data.partySize !== undefined ? data.partySize : row[5],
            kycVal,
            data.darshanStatus !== undefined ? data.darshanStatus : row[7],
            data.assignedChauffeur !== undefined ? data.assignedChauffeur : row[8],
            data.manifestStatus !== undefined ? data.manifestStatus : row[9],
            data.terminalFare !== undefined ? data.terminalFare : row[10],
            data.chauffeurPayout !== undefined ? data.chauffeurPayout : row[11],
            data.companyMargin !== undefined ? data.companyMargin : row[12],
            data.financialClosure !== undefined ? data.financialClosure : row[13],
            data.reviewStatus !== undefined ? data.reviewStatus : (row[14] || 'Pending'),
            data.notes !== undefined ? data.notes : (row[15] || '')
          ];
          return updatedRow.map(escapeCsvCell).join(',');
        }
        return line;
      });

      if (updated) {
        fs.writeFileSync(csvPath, newLines.join('\n') + '\n', 'utf8');

        // Forward update to Google Sheets Webhook
        const webhookUrl = (data && data.webhookUrl) || getEnvWebhook();
        if (webhookUrl && webhookUrl.startsWith('http')) {
          try {
            fetch(webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain' },
              body: JSON.stringify({
                type: 'admin_booking_sync',
                action: 'update',
                ...data
              })
            }).catch(() => {});
          } catch (_) {}
        }

        return new Response(JSON.stringify({ success: true, bookingId: data.bookingId || bookingId, action: 'updated' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      }
    }

    // Creating new booking
    if (!data.guestNamePhone && !data.name && !data.phone && !data.pickupAddress && !data.pickup && action !== 'create') {
      return new Response(JSON.stringify({ success: false, error: 'No booking data provided', action, bookingId, url: targetUrl.toString() }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    const rowNum = lines.length;
    const finalBookingId = bookingId || `#KT-BK-${100 + rowNum}`;
    const guestNamePhone = data.guestNamePhone || `${data.name || 'Customer'} (+91 ${data.phone || ''})`;
    const travelDateTime = data.travelDateTime || `${data.pickupDate || 'Today'} @ ${data.pickupTime || '06:00 AM'}`;
    const pickupAddress = data.pickupAddress || data.pickup || 'Chennai';
    const vehicleCategory = data.vehicleCategory || data.vehicle || 'Sedan';
    const partySize = data.partySize || data.passengers || '4 Seats';
    const advPaid = parseInt(String(data.advancePaid ?? data.advance ?? '500').replace(/[^0-9]/g, ''), 10) || 0;
    const kycStatus = advPaid > 0 ? `Advance Paid: ₹${advPaid}` : (data.kycStatus || 'Advance Pending');
    const darshanStatus = data.darshanStatus || data.tripType || 'Round Trip';
    const assignedChauffeur = data.assignedChauffeur || 'Unassigned';
    const manifestStatus = data.manifestStatus || 'Need Driver';
    const terminalFare = parseInt(String(data.terminalFare ?? data.fare ?? '0').replace(/[^0-9]/g, ''), 10) || 0;
    const rawPayout = data.chauffeurPayout !== undefined && data.chauffeurPayout !== '' ? String(data.chauffeurPayout).replace(/[^0-9]/g, '') : '';
    const chauffeurPayout = rawPayout ? (parseInt(rawPayout, 10) || 0) : '';
    const companyMargin = chauffeurPayout !== '' ? (terminalFare - Number(chauffeurPayout)) : '';
    const financialClosure = data.financialClosure || 'Unreconciled';
    const reviewStatus = data.reviewStatus || 'Pending';
    const notes = data.notes || '';

    const newRow = [
      finalBookingId,
      guestNamePhone,
      travelDateTime,
      pickupAddress,
      vehicleCategory,
      partySize,
      kycStatus,
      darshanStatus,
      assignedChauffeur,
      manifestStatus,
      terminalFare,
      chauffeurPayout,
      companyMargin,
      financialClosure,
      reviewStatus,
      notes
    ].map(escapeCsvCell).join(',');

    fs.appendFileSync(csvPath, newRow + '\n', 'utf8');

    // Cloud Webhook Backup to Google Sheets & Google Calendar
    const webhookUrl = (data && data.webhookUrl) || getEnvWebhook();
    if (webhookUrl && webhookUrl.startsWith('http')) {
      try {
        fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({
            type: 'admin_booking_sync',
            bookingId: finalBookingId,
            date: new Date().toLocaleString('en-IN'),
            name: body.guestName || guestNamePhone,
            phone: body.guestPhone || guestNamePhone,
            tripType: body.tripType || darshanStatus || 'Outstation',
            pickup: pickupAddress,
            drop: body.dropAddress || body.destination || pickupAddress,
            vehicle: vehicleCategory,
            passengers: partySize,
            estimate: terminalFare,
            advancePaid: advPaid,
            travelDate: travelDateTime,
            notes
          })
        }).catch(() => {});
      } catch (_) {}
    }

    return new Response(JSON.stringify({ success: true, bookingId: finalBookingId, action: 'created' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
};
