import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import compress from '@playform/compress';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Trigger Vite dependency re-optimization (v4)
export default defineConfig({
  site: 'https://kalidasstravels.in',
  trailingSlash: 'always',
  compressHTML: true,
  prefetch: {
    prefetchAll: false,
    defaultStrategy: 'hover',
  },
  server: {
    host: true,
    port: 4321,
  },
  redirects: {
    '/outstation': '/services/outstation-cabs/',
    '/services/outstation': '/services/outstation-cabs/',
    '/services/popular-destinations': '/services/outstation-cabs/',
    '/services/weekend-packages': '/services/outstation-cabs/',
    '/services/tours/weekend-packages': '/services/outstation-cabs/',
    '/services/tours': '/services/tours/temple-tours/',
    '/services/temple-tours': '/services/tours/temple-tours/',
    '/services/chennai-airport-taxi-transfers': '/services/chennai-airport-taxi/',
    '/services/airport-transfer': '/services/chennai-airport-taxi/',
    '/services/chennai-to-tirupati-one-day-package': '/services/tirupati-package/',
    '/services/chennai-to-pondicherry-taxi': '/services/pondicherry-one-day-trip/',
    '/services/chennai-to-mahabalipuram-taxi': '/services/mahabalipuram-ecr-temple-route/',
    '/smart-travel-solution': '/',
    '/driver-cards': '/drivers/',
    '/ta': '/',
    '/careers': '/',
    '/cargo': '/mini-truck-rental-chennai/',
    '/services/bada-dost-i4-goods-delivery': '/mini-truck-rental-chennai/',
    '/hycross': '/services/innova-hycross-rental-chennai/',
    '/innova-hycross': '/services/innova-hycross-rental-chennai/',
    '/innova-hycross-rental-chennai': '/services/innova-hycross-rental-chennai/',
  },
  integrations: [
    tailwind(),
    react(),
    sitemap({
      filter: (page) =>
        !page.includes('/driver-cards/') &&
        !page.includes('/careers') &&
        !page.includes('/404') &&
        !page.includes('/og/') &&
        !page.includes('/admin') &&
        !page.includes('/ops') &&
        !page.includes('/booking') &&
        !page.includes('/trip') &&
        !page.includes('/trip-close') &&
        !page.includes('/trip-assign') &&
        !page.includes('/attach-cab') &&
        !page.includes('/driver-join') &&
        !page.endsWith('/services/popular-destinations/') &&
        !page.endsWith('/services/temple-tours/') &&
        !page.endsWith('/services/weekend-packages/') &&
        !page.endsWith('/services/tours/weekend-packages/') &&
        !page.endsWith('/services/tours/') &&
        !page.endsWith('/services/chennai-airport-taxi-transfers/') &&
        !page.endsWith('/services/chennai-to-tirupati-one-day-package/') &&
        !page.endsWith('/services/chennai-to-pondicherry-taxi/') &&
        !page.endsWith('/services/chennai-to-mahabalipuram-taxi/') &&
        !page.endsWith('/cargo/') &&
        !page.endsWith('/services/bada-dost-i4-goods-delivery/') &&
        page !== 'https://kalidasstravels.in/hycross/' &&
        page !== 'https://kalidasstravels.in/innova-hycross/' &&
        page !== 'https://kalidasstravels.in/innova-hycross-rental-chennai/',
      serialize(item) {
        const url = item.url;
        item.lastmod = new Date();
        if (url === 'https://kalidasstravels.in/') {
          item.changefreq = 'daily';
          item.priority = 1.0;
        } else if (
          url.includes('/services/chennai-airport-taxi/') ||
          url.includes('/services/outstation-cabs/') ||
          url.includes('/services/tempo-traveller-rental-chennai/') ||
          url.includes('/services/innova-hycross-rental-chennai/') ||
          url.includes('/services/tirupati-package/') ||
          url.includes('/services/kanchipuram-temple-trip/') ||
          url.includes('/services/one-day-chennai-city-tour/') ||
          url.includes('/calculator/') ||
          url.includes('/mini-truck-rental-chennai/') ||
          url.includes('/tariff/') ||
          url.includes('/toll-and-permit/')
        ) {
          item.changefreq = 'daily';
          item.priority = 0.9;
        } else if (
          url.includes('/routes/') ||
          url.includes('/toll-charges/') ||
          url.includes('/services/tours/') ||
          url.includes('/services/navagraha-tour/') ||
          url.includes('/services/thiruvannamalai-girivalam-trip/') ||
          url.includes('/services/sabarimala-trip/') ||
          url.includes('/services/rameswaram-2-days/') ||
          url.includes('/services/tiruchendur-temple-tour/') ||
          url.includes('/services/madurai-meenakshi-temple-tour/') ||
          url.includes('/services/chennai-to-madurai-taxi/') ||
          url.includes('/services/chennai-to-bangalore-taxi/') ||
          url.includes('/services/pondicherry-one-day-trip/') ||
          url.includes('/services/acting-drivers/') ||
          url.includes('/services/corporate/') ||
          url.includes('/services/vintage-luxury-wedding-cars/') ||
          url.includes('/about/')
        ) {
          item.changefreq = 'weekly';
          item.priority = 0.85;
        } else if (
          url.includes('/services/') ||
          url.includes('/fleet/') ||
          url.includes('/calculator/') ||
          url.includes('/sitemap/')
        ) {
          item.changefreq = 'weekly';
          item.priority = 0.8;
        } else if (url.includes('/drivers/')) {
          item.changefreq = 'monthly';
          item.priority = 0.7;
        } else {
          item.changefreq = 'monthly';
          item.priority = 0.5;
        }
        return item;
      },
    }),
    {
      name: 'sitemap-sync',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const destDir = fileURLToPath(dir);
          const sitemapIndex = path.join(destDir, 'sitemap-index.xml');
          const sitemapTarget = path.join(destDir, 'sitemap.xml');
          if (fs.existsSync(sitemapIndex)) {
            fs.copyFileSync(sitemapIndex, sitemapTarget);
          }
        },
      },
    },
    compress({
      CSS: true,
      HTML: false,
      JavaScript: true,
    }),
  ],
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    optimizeDeps: {
      include: ['react', 'react-dom', 'lucide-react', '@astrojs/react/client.js']
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('lucide-react')) {
              return 'lucide-icons';
            }
          },
        },
      },
    },
    plugins: [
      {
        name: 'utf8-headers',
        configureServer(server) {
          // Ensure .env secrets (GOOGLE_ROUTES_API_KEY, GEMINI_API_KEY, etc.) are loaded in dev server process.env
          try {
            const envPath = path.resolve(process.cwd(), '.env');
            if (fs.existsSync(envPath)) {
              for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
                const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
                if (m && !process.env[m[1]]) {
                  process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
                }
              }
            }
          } catch (_) {}

          server.middlewares.use((req, res, next) => {
            const url = req.url?.split('?')[0] || '';

            if (url === '/api/route-distance' || url === '/api/route-distance/') {
              const handleRouteDistance = async (rawBody = '') => {
                try {
                  const mod = await server.ssrLoadModule('/functions/api/route-distance.js');
                  const fullUrl = `http://localhost${req.url || '/api/route-distance'}`;
                  const webReq = new Request(fullUrl, {
                    method: req.method,
                    headers: { 'Content-Type': 'application/json' },
                    ...(req.method === 'POST' ? { body: rawBody } : {}),
                  });
                  const webRes =
                    req.method === 'POST'
                      ? await mod.onRequestPost({ request: webReq, env: process.env, waitUntil: () => {} })
                      : await mod.onRequestGet({ request: webReq, env: process.env, waitUntil: () => {} });
                  res.statusCode = webRes.status;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(await webRes.text());
                } catch (err) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ error: err?.message || 'Google Routes dev error' }));
                }
              };
              if (req.method === 'POST') {
                let rawBody = '';
                req.on('data', (chunk) => { rawBody += chunk; });
                req.on('end', () => handleRouteDistance(rawBody));
                return;
              }
              if (req.method === 'GET') {
                handleRouteDistance();
                return;
              }
            }

            if (url === '/api/broker-assign' || url === '/api/broker-assign/') {
              const handleBrokerAssign = async (rawBody = '') => {
                try {
                  const mod = await server.ssrLoadModule('/functions/api/broker-assign.js');
                  const fullUrl = `http://localhost${req.url || '/api/broker-assign'}`;
                  const webReq = new Request(fullUrl, {
                    method: req.method,
                    headers: { 'Content-Type': 'application/json' },
                    ...(req.method === 'POST' ? { body: rawBody } : {})
                  });
                  const webRes =
                    req.method === 'POST'
                      ? await mod.onRequestPost({ request: webReq, env: process.env })
                      : await mod.onRequestGet({ request: webReq, env: process.env });
                  res.statusCode = webRes.status;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(await webRes.text());
                } catch (err) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ ok: false, error: err?.message || 'Broker assign dev error' }));
                }
              };
              if (req.method === 'POST') {
                let rawBody = '';
                req.on('data', (chunk) => { rawBody += chunk; });
                req.on('end', () => handleBrokerAssign(rawBody));
                return;
              }
              if (req.method === 'GET') {
                handleBrokerAssign();
                return;
              }
            }

            if (url === '/api/parse-fastag-pdf' || url === '/api/parse-fastag-pdf/') {
              let rawBody = '';
              req.on('data', (chunk) => { rawBody += chunk; });
              req.on('end', async () => {
                try {
                  const mod = await server.ssrLoadModule('/functions/api/parse-fastag-pdf.js');
                  const webReq = new Request(`http://localhost${req.url || '/api/parse-fastag-pdf'}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: rawBody,
                  });
                  const webRes = await mod.onRequestPost({ request: webReq, env: process.env });
                  res.statusCode = webRes.status;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(await webRes.text());
                } catch (err) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ ok: false, error: err?.message || 'FASTag parse dev error' }));
                }
              });
              return;
            }

            if (url === '/api/driver-close' || url === '/api/driver-close/') {
              const handleDriverClose = async (rawBody = '') => {
                try {
                  const mod = await server.ssrLoadModule('/functions/api/driver-close.js');
                  const fullUrl = `http://localhost${req.url || '/api/driver-close'}`;
                  const webReq = new Request(fullUrl, {
                    method: req.method,
                    headers: { 'Content-Type': 'application/json' },
                    ...(req.method === 'POST' ? { body: rawBody } : {})
                  });
                  const webRes =
                    req.method === 'POST'
                      ? await mod.onRequestPost({ request: webReq, env: process.env })
                      : await mod.onRequestGet({ request: webReq, env: process.env });
                  res.statusCode = webRes.status;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(await webRes.text());
                } catch (err) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ ok: false, error: err?.message || 'Driver close dev error' }));
                }
              };
              if (req.method === 'POST') {
                let rawBody = '';
                req.on('data', (chunk) => { rawBody += chunk; });
                req.on('end', () => handleDriverClose(rawBody));
                return;
              }
              if (req.method === 'GET') {
                handleDriverClose();
                return;
              }
            }

            if (url === '/api/admin/dispatch' || url === '/api/admin/dispatch/') {
              const handleDispatchApi = async (rawBody = '') => {
                try {
                  const mod = await server.ssrLoadModule('/functions/api/admin/dispatch.js');
                  const fullUrl = `http://localhost${req.url || '/api/admin/dispatch'}`;
                  const webReq = new Request(fullUrl, {
                    method: req.method,
                    headers: { 'Content-Type': 'application/json' },
                    ...(req.method === 'POST' ? { body: rawBody } : {})
                  });
                  const webRes =
                    req.method === 'POST'
                      ? await mod.onRequestPost({ request: webReq, env: process.env })
                      : await mod.onRequestGet({ request: webReq, env: process.env });
                  res.statusCode = webRes.status;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(await webRes.text());
                } catch (err) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ ok: false, error: err?.message || 'Dispatch dev error' }));
                }
              };
              if (req.method === 'POST') {
                let rawBody = '';
                req.on('data', (chunk) => { rawBody += chunk; });
                req.on('end', () => handleDispatchApi(rawBody));
                return;
              }
              if (req.method === 'GET') {
                handleDispatchApi();
                return;
              }
            }

            if (
              req.method === 'POST' &&
              (url === '/api/antigravity/customer' ||
                url === '/api/antigravity/customer/' ||
                url === '/api/antigravity/admin' ||
                url === '/api/antigravity/admin/')
            ) {
              let rawBody = '';
              req.on('data', (chunk) => { rawBody += chunk; });
              req.on('end', async () => {
                const targetBase = (process.env.ANTIGRAVITY_AGENT_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
                const cleanPath = url.replace(/\/+$/, '');
                try {
                  const upstream = await fetch(`${targetBase}${cleanPath}`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(req.headers['x-admin-pin'] ? { 'X-Admin-Pin': String(req.headers['x-admin-pin']) } : {}),
                    },
                    body: rawBody,
                  });
                  const text = await upstream.text();
                  res.statusCode = upstream.status;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(text);
                } catch (err) {
                  res.statusCode = 503;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({
                    ok: false,
                    error: `Antigravity Python server is not reachable at ${targetBase}. Start it with: python antigravity-agent/server.py (or set ANTIGRAVITY_AGENT_URL in .env).`
                  }));
                }
              });
              return;
            }

            if (req.method === 'POST' && (url === '/api/quote-assistant' || url === '/api/quote-assistant/')) {
              let body = '';
              req.on('data', (chunk) => { body += chunk; });
              req.on('end', async () => {
                try {
                  const data = JSON.parse(body || '{}');
                  const { processQuoteAssistant } = await server.ssrLoadModule('/src/lib/quoteAssistantEngine.ts');
                  const result = await processQuoteAssistant(data);
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify(result));
                } catch (err) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.statusCode = 500;
                  res.end(JSON.stringify({ success: false, error: err.message }));
                }
              });
              return;
            }

            if (req.method === 'POST' && url === '/api/record-booking') {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ success: true, skipped: true, reason: 'Website lead auto-sync disabled; use Admin -> New Booking.' }));
              return;
            }

            if (url === '/api/admin/bookings' || url === '/api/admin/bookings/') {
              const fullParsedUrl = new URL(req.url, 'http://localhost');
              const actionQuery = (req.headers['x-action'] || fullParsedUrl.searchParams.get('action') || '').trim().toLowerCase();
              const bookingIdQuery = (req.headers['x-booking-id'] || fullParsedUrl.searchParams.get('bookingId') || fullParsedUrl.searchParams.get('id') || fullParsedUrl.searchParams.get('ref') || '').trim();
              const customWebhook = fullParsedUrl.searchParams.get('webhook') || process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL || '';

              const csvPath = path.resolve(process.cwd(), 'Kalidass_Operations_Control_2026.csv');
              const slipsPath = path.resolve(process.cwd(), 'Kalidass_Duty_Slips_2026.json');

              const handleDeleteBooking = async (targetBookingId) => {
                if (!targetBookingId) return;
                const targetLower = targetBookingId.toLowerCase();

                // 1. Remove from local CSV
                if (fs.existsSync(csvPath)) {
                  try {
                    const content = fs.readFileSync(csvPath, 'utf8');
                    const lines = content.trim().split(/\r?\n/).filter(Boolean);
                    if (lines.length > 0) {
                      const header = lines[0];
                      const remaining = [header];
                      for (let i = 1; i < lines.length; i++) {
                        const m = lines[i].match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
                        const row0 = m ? m[0].replace(/^,/, '').replace(/^"|"$/g, '').trim().toLowerCase() : '';
                        if (row0 !== targetLower) {
                          remaining.push(lines[i]);
                        }
                      }
                      fs.writeFileSync(csvPath, remaining.join('\n') + '\n', 'utf8');
                    }
                  } catch (_) {}
                }

                // 2. Remove duty slip
                if (fs.existsSync(slipsPath)) {
                  try {
                    const parsed = JSON.parse(fs.readFileSync(slipsPath, 'utf8') || '[]');
                    if (Array.isArray(parsed)) {
                      const rem = parsed.filter(s => (s?.bookingId || '').trim().toLowerCase() !== targetLower);
                      fs.writeFileSync(slipsPath, JSON.stringify(rem, null, 2), 'utf8');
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
                        bookingId: targetBookingId,
                        manifestStatus: 'Cancelled'
                      })
                    });
                  } catch (_) {}
                }
              };

              if (req.method === 'GET') {
                if (actionQuery === 'delete' || actionQuery === 'cancel') {
                  handleDeleteBooking(bookingIdQuery).then(() => {
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true, bookingId: bookingIdQuery, action: 'deleted' }));
                  }).catch(err => {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: err.message }));
                  });
                  return;
                }

                (async () => {
                  try {
                    let remoteBookings = [];
                    if (customWebhook && customWebhook.startsWith('http')) {
                      try {
                        const rRes = await fetch(customWebhook, { method: 'GET', redirect: 'follow', headers: { 'Accept': 'application/json' } });
                        if (rRes.ok) {
                          const rJson = await rRes.json();
                          if (rJson && rJson.success && Array.isArray(rJson.bookings)) {
                            remoteBookings = rJson.bookings.filter(b => b && b.manifestStatus !== 'Cancelled');
                          }
                        }
                      } catch (_) {}
                    }

                    const bookings = [...remoteBookings];
                    if (fs.existsSync(csvPath)) {
                      const content = fs.readFileSync(csvPath, 'utf8');
                      const lines = content.trim().split(/\r?\n/).filter(Boolean);
                      for (let i = 1; i < lines.length; i++) {
                        const matches = lines[i].match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
                        if (matches) {
                          const row = matches.map(m => {
                            let s = m.replace(/^,/, '').trim();
                            if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).replace(/""/g, '"');
                            return s;
                          });
                          const bId = row[0] || '';
                          const mStatus = row[9] || 'Pending';
                          if (mStatus === 'Cancelled') continue;
                          if (!bookings.some(b => (b.bookingId || '').toLowerCase() === bId.toLowerCase())) {
                            bookings.push({
                              bookingId: bId,
                              guestNamePhone: row[1] || '',
                              travelDateTime: row[2] || '',
                              pickupAddress: row[3] || '',
                              vehicleCategory: row[4] || 'Sedan',
                              partySize: row[5] || '4 Seats',
                              kycStatus: row[6] || 'Pending',
                              darshanStatus: row[7] || 'Unassigned',
                              assignedChauffeur: row[8] || 'Unassigned',
                              manifestStatus: mStatus,
                              terminalFare: parseInt(row[10] || '0', 10) || 0,
                              chauffeurPayout: parseInt(row[11] || '0', 10) || 0,
                              companyMargin: parseInt(row[12] || '0', 10) || 0,
                              financialClosure: row[13] || 'Unreconciled',
                              reviewStatus: row[14] || 'Pending',
                              dutySlip: null
                            });
                          }
                        }
                      }
                    }

                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true, count: bookings.length, bookings }));
                  } catch (err) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: err.message }));
                  }
                })();
                return;
              }

              if (req.method === 'POST') {
                let body = '';
                req.on('data', c => { body += c; });
                req.on('end', async () => {
                  try {
                    const data = JSON.parse(body || '{}');
                    if (data.action === 'delete' || data.action === 'cancel' || data.manifestStatus === 'Cancelled') {
                      await handleDeleteBooking(data.bookingId || bookingIdQuery);
                      res.setHeader('Content-Type', 'application/json; charset=utf-8');
                      res.end(JSON.stringify({ success: true, bookingId: data.bookingId || bookingIdQuery, action: 'deleted' }));
                      return;
                    }

                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true, bookingId: data.bookingId }));
                  } catch (err) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: err.message }));
                  }
                });
                return;
              }
            }

            if (url === '/api/admin/leads' || url === '/api/admin/leads/') {
              const fullParsedUrl = new URL(req.url, 'http://localhost');
              const actionQuery = (req.headers['x-action'] || fullParsedUrl.searchParams.get('action') || '').trim().toLowerCase();
              const quoteIdQuery = (req.headers['x-quote-id'] || fullParsedUrl.searchParams.get('quoteId') || fullParsedUrl.searchParams.get('id') || fullParsedUrl.searchParams.get('ref') || '').trim();
              const customWebhook = fullParsedUrl.searchParams.get('webhook') || process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL || '';

              const csvPath = path.resolve(process.cwd(), 'Kalidass_Calculations_Log_2026.csv');

              const handleDeleteLead = async (targetQuoteId) => {
                if (!targetQuoteId) return;
                const targetLower = targetQuoteId.toLowerCase();

                // 1. Remove matching row from Kalidass_Calculations_Log_2026.csv
                if (fs.existsSync(csvPath)) {
                  try {
                    const content = fs.readFileSync(csvPath, 'utf8');
                    const lines = content.trim().split(/\r?\n/).filter(Boolean);
                    if (lines.length > 0) {
                      const header = lines[0];
                      const remaining = [header];
                      for (let i = 1; i < lines.length; i++) {
                        const m = lines[i].match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
                        const row0 = m ? m[0].replace(/^,/, '').replace(/^"|"$/g, '').trim().toLowerCase() : '';
                        if (row0 !== targetLower) {
                          remaining.push(lines[i]);
                        }
                      }
                      fs.writeFileSync(csvPath, remaining.join('\n') + '\n', 'utf8');
                    }
                  } catch (_) {}
                }

                // 2. Forward delete to Google Sheets Webhook
                if (customWebhook && customWebhook.startsWith('http')) {
                  try {
                    await fetch(customWebhook, {
                      method: 'POST',
                      headers: { 'Content-Type': 'text/plain' },
                      body: JSON.stringify({
                        type: 'admin_lead_sync',
                        action: 'delete',
                        quoteId: targetQuoteId,
                        status: 'Cancelled'
                      })
                    });
                  } catch (_) {}
                }
              };

              if (req.method === 'GET') {
                if (actionQuery === 'delete' || actionQuery === 'cancel') {
                  handleDeleteLead(quoteIdQuery).then(() => {
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true, quoteId: quoteIdQuery, action: 'deleted' }));
                  }).catch(err => {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: err.message }));
                  });
                  return;
                }

                (async () => {
                  try {
                    let remoteLeads = [];
                    let remoteQuotes = [];
                    if (customWebhook && customWebhook.startsWith('http')) {
                      try {
                        const rRes = await fetch(customWebhook, { method: 'GET', redirect: 'follow', headers: { 'Accept': 'application/json' } });
                        if (rRes.ok) {
                          const rJson = await rRes.json();
                          if (rJson && rJson.success) {
                            if (Array.isArray(rJson.leads)) {
                              remoteLeads = rJson.leads.filter(l => l && l.status !== 'Cancelled' && l.status !== 'Deleted');
                            }
                            if (Array.isArray(rJson.calculatorQuotes)) {
                              remoteQuotes = rJson.calculatorQuotes.filter(q => q && q.status !== 'Cancelled' && q.status !== 'Deleted');
                            }
                          }
                        }
                      } catch (_) {}
                    }

                    const actionableLeads = [...remoteLeads];
                    const browsedLeads = [...remoteQuotes];

                    if (fs.existsSync(csvPath)) {
                      const content = fs.readFileSync(csvPath, 'utf8');
                      const lines = content.trim().split(/\r?\n/).filter(Boolean);
                      for (let i = lines.length - 1; i >= 1; i--) {
                        const matches = lines[i].match(/(?:^|,)(?:"([^"]*(?:""[^"]*)*)"|([^,]*))/g);
                        if (matches) {
                          const row = matches.map(m => {
                            let s = m.replace(/^,/, '').trim();
                            if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).replace(/""/g, '"');
                            return s;
                          });
                          const qId = row[0] || '';
                          const status = row[10] || 'Browsed';
                          if (status === 'Cancelled' || status === 'Deleted') continue;

                          const item = {
                            quoteId: qId,
                            timestamp: row[1] || '',
                            sourcePage: row[2] || '',
                            calculatorEngine: row[3] || '',
                            tripType: row[4] || '',
                            pickup: row[5] || '',
                            drop: row[6] || '',
                            vehicle: row[7] || '',
                            distanceKm: row[8] || '',
                            estimatedFare: parseInt(row[9] || '0', 10) || 0,
                            status: status,
                            metadata: row[11] || ''
                          };

                          if (item.estimatedFare <= 0 || (item.drop || '').toLowerCase().includes('whatsapp chat')) continue;

                          const exists = actionableLeads.some(l => (l.quoteId || '').toLowerCase() === qId.toLowerCase());
                          if (!exists) {
                            const hasPhone = /[6-9]\d{9}/.test(`${item.sourcePage} ${item.pickup} ${item.drop} ${item.metadata}`);
                            const isConfirmedContact = hasPhone || (item.quoteId.startsWith('#CALL') && hasPhone) || (item.quoteId.startsWith('#ENQ') && hasPhone) || (item.quoteId.startsWith('#WA') && hasPhone);
                            if (isConfirmedContact) {
                              actionableLeads.push(item);
                            } else {
                              browsedLeads.push(item);
                            }
                          }
                        }
                      }
                    }

                    const leads = actionableLeads;
                    const allCalculations = [...actionableLeads, ...browsedLeads];

                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({
                      success: true,
                      count: leads.length,
                      leads,
                      calculatorQuotes: allCalculations
                    }));
                  } catch (err) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: err.message }));
                  }
                })();
                return;
              }

              if (req.method === 'POST') {
                let body = '';
                req.on('data', c => { body += c; });
                req.on('end', async () => {
                  try {
                    const data = JSON.parse(body || '{}');
                    if (data.action === 'delete' || data.action === 'cancel' || data.status === 'Cancelled' || data.status === 'Deleted') {
                      await handleDeleteLead(data.quoteId || quoteIdQuery);
                      res.setHeader('Content-Type', 'application/json; charset=utf-8');
                      res.end(JSON.stringify({ success: true, quoteId: data.quoteId || quoteIdQuery, action: 'deleted' }));
                      return;
                    }

                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true }));
                  } catch (err) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: err.message }));
                  }
                });
                return;
              }
            }

            if (url === '/api/admin/sheet-config') {
              if (req.method === 'GET') {
                const currentUrl = process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL || '';
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ success: true, webhookUrl: currentUrl }));
                return;
              }
              if (req.method === 'POST') {
                let body = '';
                req.on('data', (c) => { body += c; });
                req.on('end', () => {
                  try {
                    const data = JSON.parse(body || '{}');
                    const clean = (data.webhookUrl || '').trim();
                    process.env.GOOGLE_SHEET_WEBHOOK_URL = clean;
                    process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL = clean;
                    const envPath = path.resolve(process.cwd(), '.env');
                    if (fs.existsSync(envPath)) {
                      let envContent = fs.readFileSync(envPath, 'utf8');
                      if (envContent.includes('GOOGLE_SHEET_WEBHOOK_URL=')) {
                        envContent = envContent.replace(/GOOGLE_SHEET_WEBHOOK_URL=.*(\r?\n|$)/, `GOOGLE_SHEET_WEBHOOK_URL=${clean}\n`);
                      } else {
                        envContent += `\nGOOGLE_SHEET_WEBHOOK_URL=${clean}\n`;
                      }
                      if (envContent.includes('PUBLIC_GOOGLE_SHEET_WEBHOOK_URL=')) {
                        envContent = envContent.replace(/PUBLIC_GOOGLE_SHEET_WEBHOOK_URL=.*(\r?\n|$)/, `PUBLIC_GOOGLE_SHEET_WEBHOOK_URL=${clean}\n`);
                      } else {
                        envContent += `PUBLIC_GOOGLE_SHEET_WEBHOOK_URL=${clean}\n`;
                      }
                      fs.writeFileSync(envPath, envContent, 'utf8');
                    }
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true, webhookUrl: clean }));
                  } catch (e) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: e.message }));
                  }
                });
                return;
              }
            }

            if (req.method === 'POST' && url === '/api/record-calculation') {
              let body = '';
              req.on('data', (chunk) => { body += chunk; });
              req.on('end', () => {
                try {
                  const data = JSON.parse(body || '{}');
                  const csvPath = path.resolve(process.cwd(), 'Kalidass_Calculations_Log_2026.csv');
                  let quoteId = data.quoteId;
                  const timestamp = data.timestamp || new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
                  const sourcePage = (data.sourcePage || '/').replace(/,/g, ' ');
                  const calculatorEngine = (data.calculatorEngine || 'Fare Calculator').replace(/,/g, ' ');
                  const tripType = (data.tripType || 'Standard').replace(/,/g, ' ');
                  const pickup = (data.pickup || 'Chennai').replace(/,/g, ' ').replace(/"/g, '""');
                  const drop = (data.drop || 'N/A').replace(/,/g, ' ').replace(/"/g, '""');
                  const vehicle = (data.vehicle || 'Standard').replace(/,/g, ' ');
                  const distanceKm = data.distanceKm || (data.distance ? String(data.distance) : 'N/A');
                  const fareNum = parseInt(String(data.estimatedFare || data.estimate || '0').replace(/[^0-9]/g, ''), 10) || 0;
                  const status = data.status || 'Browsed';
                  const metadata = (data.meta ? JSON.stringify(data.meta).replace(/,/g, ';').replace(/"/g, '') : 'None');
                  const CALC_HEADER = 'Quote ID,Timestamp,Source Page,Calculator Engine,Trip Type,Pickup Location,Drop Location,Vehicle,Distance (km),Calculated Fare (INR),Status,Metadata\n';

                  if (!fs.existsSync(csvPath)) {
                    try {
                      fs.writeFileSync(csvPath, CALC_HEADER, 'utf8');
                    } catch (_) {}
                  }

                  if (fs.existsSync(csvPath)) {
                    const content = fs.readFileSync(csvPath, 'utf8');
                    const lines = content.trim().split(/\r?\n/).filter(Boolean);
                    const rowNum = lines.length;
                    const isEnquiry = data.type === 'enquiry' || data.leadType === 'enquiry';
                    const defaultPrefix = isEnquiry ? '#ENQ-' : '#QT-';
                    let candidateId = quoteId || (data.meta && data.meta.quoteRefId);
                    let validSeq = false;
                    if (candidateId) {
                      const match = String(candidateId).match(/(?:QT|ENQ|KT|CALC|CALL|WA)-?(\d+)/i);
                      const n = match ? parseInt(match[1], 10) : 0;
                      if (n >= 101 && n <= (100 + rowNum + 50)) {
                        validSeq = true;
                      }
                    }
                    if (!candidateId || !validSeq) {
                      quoteId = `${defaultPrefix}${100 + rowNum}`;
                    } else {
                      quoteId = String(candidateId);
                    }

                    const newRow = `${quoteId},"${timestamp}","${sourcePage}","${calculatorEngine}","${tripType}","${pickup}","${drop}","${vehicle}",${distanceKm},${fareNum},"${status}","${metadata}"\n`;
                    fs.appendFileSync(csvPath, newRow, 'utf8');
                  }

                  // Backup Forward to Google Apps Script Webhook
                  const webhookUrl = data.webhookUrl || process.env.GOOGLE_SHEET_WEBHOOK_URL || process.env.PUBLIC_GOOGLE_SHEET_WEBHOOK_URL;
                  if (webhookUrl && webhookUrl.startsWith('http')) {
                    try {
                      fetch(webhookUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain' },
                        body: JSON.stringify({
                          type: 'calculator_activity',
                          quoteId,
                          date: timestamp,
                          sourcePage,
                          calculatorEngine,
                          tripType,
                          pickup,
                          drop,
                          vehicle,
                          distance: distanceKm,
                          estimate: fareNum,
                          status: status || 'Rate Locked'
                        })
                      }).catch(() => {});
                    } catch (_) {}
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ success: true, quoteId }));
                } catch (err) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: err.message }));
                }
              });
              return;
            }

            if (req.method === 'GET' && (url === '/api/calculations' || url === '/api/calculations.json')) {
              try {
                const csvPath = path.resolve(process.cwd(), 'Kalidass_Calculations_Log_2026.csv');
                if (!fs.existsSync(csvPath)) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ success: true, count: 0, calculations: [] }));
                  return;
                }
                const content = fs.readFileSync(csvPath, 'utf8');
                const lines = content.trim().split(/\r?\n/).filter(Boolean);
                const calculations = [];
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
                    calculations.push({
                      quoteId: row[0] || '',
                      timestamp: row[1] || '',
                      sourcePage: row[2] || '',
                      calculatorEngine: row[3] || '',
                      tripType: row[4] || '',
                      pickup: row[5] || '',
                      drop: row[6] || '',
                      vehicle: row[7] || '',
                      distanceKm: row[8] || '',
                      estimatedFare: parseInt(row[9] || '0', 10) || 0,
                      status: row[10] || 'Browsed',
                      metadata: row[11] || ''
                    });
                  }
                }
                calculations.reverse();
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ success: true, count: calculations.length, calculations }));
              } catch (err) {
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
              }
              return;
            }

            if (url.startsWith('/api/admin/reset-data')) {
              let body = '';
              req.on('data', (chunk) => { body += chunk; });
              req.on('end', () => {
                try {
                  let parsed = {};
                  try { parsed = JSON.parse(body || '{}'); } catch (_) {}
                  const queryPin = new URL(req.url, 'http://localhost').searchParams.get('pin');
                  const pin = String(parsed.pin || queryPin || '').trim();

                  if (pin !== '2015') {
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.statusCode = 401;
                    res.end(JSON.stringify({ success: false, error: 'Unauthorized: Invalid Admin PIN' }));
                    return;
                  }

                  const cwd = process.cwd();
                  const CALC_HEADER = 'Quote ID,Timestamp,Source Page,Calculator Engine,Trip Type,Pickup Location,Drop Location,Vehicle,Distance (km),Calculated Fare (INR),Status,Metadata\n';
                  const OPS_HEADER = 'Booking ID,Guest Name & Phone,Travel Date & Pickup Time,Pickup Address,Vehicle Category,Pilgrim Party Size,KYC Status,Darshan Ticket Status,Assigned Chauffeur & Plate,Chauffeur Manifest,Terminal Fare (Guest),Chauffeur Payout,Company Margin,Financial Closure,Review Status\n';

                  fs.writeFileSync(path.resolve(cwd, 'Kalidass_Calculations_Log_2026.csv'), CALC_HEADER, 'utf8');
                  fs.writeFileSync(path.resolve(cwd, 'Kalidass_Operations_Control_2026.csv'), OPS_HEADER, 'utf8');

                  const slipsPath = path.resolve(cwd, 'Kalidass_Duty_Slips_2026.json');
                  if (fs.existsSync(slipsPath)) {
                    try { fs.unlinkSync(slipsPath); } catch (_) {}
                  }

                  const settlePath = path.resolve(cwd, 'Kalidass_Driver_Settlements_2026.json');
                  if (fs.existsSync(settlePath)) {
                    try { fs.unlinkSync(settlePath); } catch (_) {}
                  }

                  const drvLeadsPath = path.resolve(cwd, 'public', 'uploads', 'driver-leads.json');
                  if (fs.existsSync(drvLeadsPath)) {
                    try { fs.unlinkSync(drvLeadsPath); } catch (_) {}
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({
                    success: true,
                    message: 'All admin data logs and operations files have been reset to a clean slate.'
                  }));
                } catch (err) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.statusCode = 500;
                  res.end(JSON.stringify({ success: false, error: err.message }));
                }
              });
              return;
            }

            if (url === '/api/record-driver-lead' || url === '/api/record-driver-lead/') {
              const leadsJsonPath = path.resolve(process.cwd(), 'public', 'uploads', 'driver-leads.json');
              const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'driver-docs');

              const readLeads = () => {
                try {
                  if (fs.existsSync(leadsJsonPath)) {
                    const parsed = JSON.parse(fs.readFileSync(leadsJsonPath, 'utf8'));
                    if (Array.isArray(parsed)) return parsed;
                  }
                } catch (_) {}
                return [];
              };

              const writeLeads = (list) => {
                try {
                  const dir = path.dirname(leadsJsonPath);
                  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                  fs.writeFileSync(leadsJsonPath, JSON.stringify(list, null, 2), 'utf8');
                } catch (_) {}
              };

              if (req.method === 'GET') {
                const leads = readLeads();
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ success: true, leads }));
                return;
              }

              if (req.method === 'PATCH') {
                let body = '';
                req.on('data', (c) => { body += c; });
                req.on('end', () => {
                  try {
                    const parsed = JSON.parse(body || '{}');
                    const leads = readLeads();
                    const updated = leads.map((item) =>
                      item.leadId === parsed.leadId
                        ? { ...item, status: parsed.status || 'Approved', updatedAt: new Date().toISOString() }
                        : item
                    );
                    writeLeads(updated);
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ success: true, leads: updated }));
                  } catch (e) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ success: false, error: e.message }));
                  }
                });
                return;
              }

              if (req.method === 'POST') {
                let body = '';
                req.on('data', (c) => { body += c; });
                req.on('end', () => {
                  try {
                    const data = JSON.parse(body || '{}');
                    const existingLeads = readLeads();
                    let maxExisting = 0;
                    for (const item of existingLeads) {
                      const m = String(item?.leadId || '').match(/KT-DRV-(\d+)/i);
                      if (m) {
                        const n = parseInt(m[1], 10);
                        if (!isNaN(n) && n >= 1 && n <= 9999 && n > maxExisting) {
                          maxExisting = n;
                        }
                      }
                    }
                    const nextNum = Math.max(1, maxExisting + 1, existingLeads.length + 1);
                    const leadId = `#KT-DRV-${nextNum}`;
                    const cleanLeadId = leadId.replace(/[^a-zA-Z0-9_-]/g, '');
                    const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

                    if (!fs.existsSync(uploadDir)) {
                      try { fs.mkdirSync(uploadDir, { recursive: true }); } catch (_) {}
                    }

                    let dlLocalUrl = '';
                    if (data.dlFile?.base64) {
                      try {
                        const cleanBase64 = data.dlFile.base64.replace(/^data:image\/[a-z]+;base64,/, '');
                        const dlFileName = `${cleanLeadId}-DL.jpg`;
                        fs.writeFileSync(path.join(uploadDir, dlFileName), Buffer.from(cleanBase64, 'base64'));
                        dlLocalUrl = `/uploads/driver-docs/${dlFileName}`;
                      } catch (_) {}
                    }

                    const rawVehicles = Array.isArray(data.vehicles) && data.vehicles.length > 0 ? data.vehicles : [];
                    const savedVehicles = rawVehicles.map((v, idx) => {
                      const vTag = `V${idx + 1}`;
                      let vRcUrl = '';
                      let vCarUrl = '';
                      if (v.rcFile?.base64) {
                        try {
                          const clean = v.rcFile.base64.replace(/^data:image\/[a-z]+;base64,/, '');
                          const fName = `${cleanLeadId}-${vTag}-RC.jpg`;
                          fs.writeFileSync(path.join(uploadDir, fName), Buffer.from(clean, 'base64'));
                          vRcUrl = `/uploads/driver-docs/${fName}`;
                        } catch (_) {}
                      }
                      if (v.carFile?.base64) {
                        try {
                          const clean = v.carFile.base64.replace(/^data:image\/[a-z]+;base64,/, '');
                          const fName = `${cleanLeadId}-${vTag}-CAR.jpg`;
                          fs.writeFileSync(path.join(uploadDir, fName), Buffer.from(clean, 'base64'));
                          vCarUrl = `/uploads/driver-docs/${fName}`;
                        } catch (_) {}
                      }
                      return {
                        vehicleIndex: idx + 1,
                        category: v.category || 'Sedan',
                        model: v.model || 'Swift Dzire',
                        plate: v.plate || 'Plate TBD',
                        boardType: v.boardType || 'Yellow Board',
                        carrier: v.carrier || 'With Carrier',
                        rcUrl: vRcUrl,
                        carUrl: vCarUrl
                      };
                    });

                    const newRecord = {
                      leadId,
                      timestamp,
                      status: 'Pending Verification',
                      name: data.name || 'Partner Driver',
                      phone: data.phone || '',
                      category: data.category || 'Attach Car',
                      partnerType: data.partnerType || (savedVehicles.length > 1 ? 'Fleet Partner' : 'Owner-Driver'),
                      zone: data.zone || 'South & OMR',
                      area: data.area || data.city || 'Medavakkam',
                      city: data.city || 'Medavakkam',
                      licenseType: data.licenseType || 'Commercial Badge',
                      experience: data.experience || '3 to 5 Years',
                      preferredDuty: data.preferredDuty || 'Outstation & Local Acting',
                      dlLocalUrl,
                      vehicles: savedVehicles
                    };

                    existingLeads.unshift(newRecord);
                    writeLeads(existingLeads.slice(0, 200));

                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({
                      success: true,
                      leadId,
                      dlLocalUrl,
                      vehicles: savedVehicles
                    }));
                  } catch (e) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ success: false, error: e.message }));
                  }
                });
                return;
              }
            }

            next();
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Frame-Options', 'DENY');
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
            res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
            res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(self "https://maps.googleapis.com")');
            res.setHeader(
              'Content-Security-Policy',
              "default-src 'self'; script-src 'self' 'unsafe-inline' https://*.googletagmanager.com https://*.google.com https://*.google.co.in https://*.googleadservices.com https://*.doubleclick.net https://maps.googleapis.com https://*.cloudflareinsights.com https://*.clarity.ms; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; img-src 'self' data: blob: https://maps.gstatic.com https://maps.googleapis.com https://images.unsplash.com https://*.google.com https://*.google.co.in https://*.google-analytics.com https://*.googletagmanager.com https://*.doubleclick.net https://*.googleadservices.com https://*.cloudinary.com https://*.clarity.ms https://*.bing.com https://www.tamilnadutourism.tn.gov.in; font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; connect-src 'self' https://*.google.com https://*.google.co.in https://*.google-analytics.com https://*.googletagmanager.com https://*.doubleclick.net https://*.googleadservices.com https://maps.googleapis.com https://*.cloudflareinsights.com https://script.google.com https://script.googleusercontent.com https://*.clarity.ms https://*.bing.com https://nominatim.openstreetmap.org; worker-src 'self' blob:; frame-src 'self' https://*.google.com https://*.google.co.in https://*.doubleclick.net https://*.googleadservices.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me https://api.whatsapp.com;"
            );
            if (req.url && req.url.match(/\.(webp|png|jpg|jpeg|svg|ico|woff2?|ttf|eot|css|js)(\?.*)?$/)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
            next();
          });
        },
      },
    ],
  },
});
