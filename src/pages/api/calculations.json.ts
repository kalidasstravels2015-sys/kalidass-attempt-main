import type { APIRoute } from 'astro';
import fs from 'node:fs';
import path from 'node:path';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  try {
    const filterDate = url?.searchParams?.get('date') || '';
    const csvPath = path.resolve(process.cwd(), 'Kalidass_Calculations_Log_2026.csv');
    let calculations: any[] = [];

    if (fs.existsSync(csvPath)) {
      const content = fs.readFileSync(csvPath, 'utf8');
      const lines = content.trim().split(/\r?\n/).filter(Boolean);
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        const matches = line.match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
        if (matches) {
          const row = matches.map(m => {
            let s = m.replace(/^,/, '').trim();
            if (s.startsWith('"') && s.endsWith('"')) {
              s = s.slice(1, -1).replace(/""/g, '"');
            }
            return s;
          });

          let metaObj: any = {};
          try {
            if (row[11] && row[11] !== 'None') metaObj = JSON.parse(row[11]);
          } catch (_) {}

          let isoDate = metaObj.isoDate || '';
          if (!isoDate && row[1]) {
            const parsed = new Date(row[1]);
            if (!Number.isNaN(parsed.getTime())) {
              isoDate = parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
            }
          }

          calculations.push({
            quoteId: row[0] || '',
            timestamp: row[1] || '',
            isoDate,
            sourcePage: row[2] || '',
            calculatorEngine: row[3] || '',
            tripType: row[4] || '',
            pickup: row[5] || '',
            drop: row[6] || '',
            vehicle: row[7] || '',
            distanceKm: row[8] || '',
            estimatedFare: parseInt(row[9] || '0', 10) || 0,
            status: row[10] || 'Browsed',
            phone: metaObj.phone || '',
            metadata: row[11] || '',
            meta: metaObj
          });
        }
      }
    }

    // Production fallback: read from Google Sheets Webhook if local CSV is empty
    if (calculations.length === 0) {
      const webhookUrl = process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL || '';
      if (webhookUrl && webhookUrl.startsWith('http')) {
        try {
          const sep = webhookUrl.includes('?') ? '&' : '?';
          const res = await fetch(`${webhookUrl}${sep}action=get_calculations`, { redirect: 'follow' });
          if (res.ok) {
            const data = await res.json();
            if (data && Array.isArray(data.calculations)) {
              calculations = data.calculations;
            }
          }
        } catch (_) {}
      }
    }

    // Return in reverse chronological order (newest first)
    calculations.reverse();
    if (filterDate) {
      calculations = calculations.filter(c => c.isoDate === filterDate);
    }

    return new Response(JSON.stringify({ success: true, count: calculations.length, calculations }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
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
