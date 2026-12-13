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
        !page.includes('/trip') &&
        !page.includes('/trip-close') &&
        !page.includes('/copilot') &&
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
        !page.endsWith('/services/bada-dost-i4-goods-delivery/'),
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
          url.includes('/services/vintage-luxury-wedding-cars/')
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

            if (url === '/api/admin/webhook-relay' || url === '/api/admin/webhook-relay/') {
              if (req.method === 'POST') {
                let rawBody = '';
                req.on('data', (chunk) => { rawBody += chunk; });
                req.on('end', async () => {
                  try {
                    const mod = await server.ssrLoadModule('/functions/api/admin/webhook-relay.js');
                    const webReq = new Request('http://localhost/api/admin/webhook-relay', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: rawBody
                    });
                    const webRes = await mod.onRequestPost({ request: webReq });
                    res.statusCode = webRes.status;
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(await webRes.text());
                  } catch (err) {
                    res.statusCode = 500;
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    res.end(JSON.stringify({ ok: false, status: 500, error: 'Relay dev error' }));
                  }
                });
                return;
              }
            }

            if (url === '/api/whatsapp-webhook' || url === '/api/whatsapp-webhook/') {
              if (req.method === 'GET') {
                (async () => {
                  try {
                    const mod = await server.ssrLoadModule('/src/lib/whatsappCloudApi.ts');
                    const params = new URL(req.url || '/', 'http://localhost').searchParams;
                    const mode = params.get('hub.mode');
                    const token = params.get('hub.verify_token');
                    const challenge = params.get('hub.challenge');
                    const { verifyToken } = mod.getWhatsAppConfig();

                    if (mode === 'subscribe' && verifyToken && token === verifyToken && challenge) {
                      res.statusCode = 200;
                      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
                      res.end(challenge);
                      return;
                    }
                    res.statusCode = 403;
                    res.end('Forbidden');
                  } catch (err) {
                    res.statusCode = 500;
                    res.end('Webhook error');
                  }
                })();
                return;
              }

              if (req.method === 'POST') {
                let rawBody = '';
                req.on('data', (chunk) => { rawBody += chunk; });
                req.on('end', async () => {
                  try {
                    const mod = await server.ssrLoadModule('/src/lib/whatsappCloudApi.ts');
                    const sig = req.headers['x-hub-signature-256'];
                    const sigStr = Array.isArray(sig) ? sig[0] : (sig ?? null);
                    const { appSecret } = mod.getWhatsAppConfig();

                    if (!mod.verifyMetaSignature(rawBody, sigStr, appSecret)) {
                      res.statusCode = 401;
                      res.end('Invalid signature');
                      return;
                    }

                    const payload = JSON.parse(rawBody || '{}');
                    await mod.dispatchWebhookPayload(payload);
                    res.statusCode = 200;
                    res.end('EVENT_RECEIVED');
                  } catch (err) {
                    res.statusCode = 400;
                    res.end('Bad Request');
                  }
                });
                return;
              }
            }

            if (req.method === 'POST' && (url === '/api/ai-chat' || url === '/api/ai-chat/')) {
              let body = '';
              req.on('data', (chunk) => { body += chunk; });
              req.on('end', async () => {
                try {
                  const data = JSON.parse(body || '{}');
                  const { processAiConciergeQuery } = await server.ssrLoadModule('/src/lib/aiConciergeEngine.ts');
                  const messages = data.messages || [];
                  const pageContext = data.pageContext || null;
                  let result = null;

                  let apiKey = process.env.GEMINI_API_KEY;
                  if (!apiKey) {
                    try {
                      const envPath = path.resolve(process.cwd(), '.env');
                      if (fs.existsSync(envPath)) {
                        const m = fs.readFileSync(envPath, 'utf8').match(/GEMINI_API_KEY\s*=\s*(.+)/);
                        if (m) apiKey = m[1].trim();
                      }
                    } catch (_) {}
                  }

                  // 0. Unified Google Routes + Deterministic Pricing Core (single source of truth)
                  try {
                    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
                    if (lastUserMsg) {
                      const { extractTripIntent, computeLiveGoogleQuote, formatCleanWhatsAppQuote } = await import('./src/lib/pricingCore.js?t=' + Date.now());
                      const intent = await extractTripIntent(lastUserMsg, messages.slice(0, -1), apiKey || '');
                      if (intent?.isQuoteRequest && (intent.stops?.length > 0 || Number(intent.localHours) > 0)) {
                        const quote = await computeLiveGoogleQuote({
                          origin: intent.origin || 'Chennai',
                          stops: intent.stops || [],
                          days: intent.days || 1,
                          vehicle: intent.vehicle || 'Swift Dzire',
                          paxCount: intent.paxCount,
                          tripType: intent.tripType || 'round',
                          localHours: intent.localHours || 0,
                          gst: Boolean(intent.gst),
                          discount: Number(intent.discount) || 0,
                          apiKey: process.env.GOOGLE_ROUTES_API_KEY || '',
                        });
                        result = {
                          reply: formatCleanWhatsAppQuote(quote, {
                            travelDates: intent.travelDates || '',
                            pickupTime: intent.pickupTime || '',
                          }),
                          source: 'google_routes_pricing_core',
                          meta: { quotes: [quote] },
                        };
                      }
                    }
                  } catch (_) {}

                  if (!result && apiKey) {
                    try {
                      let promptCtx = '';
                      if (pageContext && pageContext.totalFare) {
                        promptCtx = `\nACTIVE ON-SCREEN BOOKING SELECTION: Destination: ${pageContext.destination || ''}, Vehicle: ${pageContext.vehicleName || ''}, Schedule: ${pageContext.pickupFormatted || ''} to ${pageContext.returnFormatted || ''}, Duration: ${pageContext.durationLabel || ''} (${pageContext.durationHours || 0} hrs, ${pageContext.durationSubText || ''}), Quoted Fare: ${pageContext.formattedFare || ''}, Pro-Rata: ${pageContext.isProRata ? 'YES' : 'NO'}. If customer asks 'for 2 days' or about price, explicitly clarify that their on-screen quote is pro-rata for ${pageContext.durationHours} hrs (saving them ₹${pageContext.savings || 1750} vs full 2-day package).`;
                      }

                      let liveTariffBlock = '';
                      try {
                        const tariffPath = path.resolve(process.cwd(), 'src/data/tariff_config.json');
                        if (fs.existsSync(tariffPath)) {
                          const tc = JSON.parse(fs.readFileSync(tariffPath, 'utf8'));
                          const vLines = Object.entries(tc.vehicles || {}).map(([name, v]) =>
                            `- ${name} (${v.seats}): RT ₹${v.round_trip_rate}/km (min ${v.min_km_per_day} km/day, bata ₹${v.driver_bata}/day) | 1-Way ₹${v.one_way_rate}/km (min ${v.min_drop_km} km) | Local 4h/40km ₹${v.local_4hr_pkg}, 8h/80km ₹${v.local_8hr_pkg}, 12h/120km ₹${v.local_12hr_pkg}`
                          ).join('\n');
                          const pLines = Object.entries(tc.state_permits || {}).map(([code, p]) => {
                            const r = p.rates || {};
                            return `- ${p.stateName} (${code}): Sedan ₹${r.sedan}, Ertiga ₹${r.suv}, Innova/Crysta ₹${r.muv}, Tempo 12/14S ₹${r.tempo}, Coach/Urbania ₹${r.coach}`;
                          }).join('\n');
                          const tLines = Object.entries(tc.tour_packages || {}).map(([slug, pkg]) => {
                            const vr = Object.entries(pkg.vehicles || {}).map(([vk, vd]) => {
                              const rates = vd.rates || {};
                              return `${vk}: 1D ₹${rates['1'] || '-'}, 2D ₹${rates['2'] || '-'}, 3D ₹${rates['3'] || '-'}`;
                            }).join(' | ');
                            return `- ${pkg.name} (/services/${slug}/, ${pkg.roundTripKm} km RT, State: ${pkg.stateCode}): ${vr}`;
                          }).join('\n');
                          liveTariffBlock = `\nLIVE MASTER TARIFF (SOURCE OF TRUTH - ALWAYS USE THESE EXACT UPDATED PRICES):\nVEHICLES:\n${vLines}\n\nSTATE PERMITS (PARIVAHAN):\n${pLines}\n\nTOUR PACKAGES:\n${tLines}\n\nACTING DRIVERS (/services/acting-drivers/):\n- City Duty: 4hr ₹750 | 8hr ₹1,200 (Extra ₹120/hr)\n- Outstation Round Trip: Sedan ₹1,700/day | SUV ₹1,800/day | Innova/Crysta ₹1,900/day | Luxury ₹2,200/day\n- One-Way Car Relocation: Pondicherry ₹1,900 | Trichy ₹2,770 | Bangalore ₹2,820 | Madurai ₹3,750 | Coimbatore ₹3,800\n\nCARGO / MINI TRUCK (/mini-truck-rental-chennai/):\n- Ashok Leyland Bada Dost i4 (9.8 ft, 1,860 kg payload): Chennai Local Shifting from ₹1,500 | Half-Day (4-5h/40km) from ₹2,200 | Full-Day (8-10h/100km) ₹3,000-₹4,000 | Outstation ₹22/km (min 250 km/day) + ₹800/day bata.\n`;
                        }
                      } catch (_) {}

                      const systemPrompt = `You are the 24/7 AI Travel & Fare Assistant for Kalidass Travels, Chennai (Helpline: +91 89395 39211).
Your job is to have a helpful, easy-to-understand conversation with customers AND generate ready-to-send WhatsApp quotations using the LIVE MASTER TARIFF below.

======================================================================
CORE CONVERSATION & FORMAT RULES:
======================================================================
0. ZERO EMOJIS & CLEAN FORMAT:
   - NEVER output any emojis or icon characters anywhere.
   - NEVER use markdown headers (#, ##, ###) or markdown tables.
1. MULTIMODAL SCREENSHOT / IMAGE / PDF READER:
   - The user may upload or paste a WhatsApp chat screenshot, flight ticket, or booking message.
   - ALWAYS read every visible detail from the attached image/PDF (pickup point, destination, travel dates, number of days, passenger count, requested vehicle/seater).
   - If the user attaches a WhatsApp lead screenshot and asks to create/draft a quotation (even with typos like "ctreate quotation") or sends just the screenshot, IMMEDIATELY generate the exact copy-ready WhatsApp quotation using the LIVE MASTER TARIFF without asking redundant questions.
2. ANSWER THE EXACT QUESTION FIRST:
   - Read what the user actually asked and answer it directly in 1-2 simple, friendly sentences first.
   - Do NOT dump a full rate card when the user only asked a specific question (like "show page", "what is the toll?", or "what about 2 days?").
3. CONVERSATION MEMORY & CONTINUOUS REPLIES:
   - Always remember the destination, vehicle, days, and topic from earlier messages in this chat.
   - When the user asks a follow-up (e.g. "what about 2 days?", "how much in Ertiga?", "include permit", "open the page"), update ONLY that part of the active trip and answer clearly in 2-4 lines.
4. CLICKABLE LINKS:
   - When a dedicated page exists (or the user asks to show/open a page), put a clean clickable link on its own line, e.g. [Open Srikalahasti Package](/services/chennai-to-srikalahasti/?days=1). Never leave literal {N} in a URL.
5. SIMPLE 4TH-GRADE ENGLISH & RATE ACCURACY:
   - Use short, clear sentences and simple bullet points (•) so any customer can understand in 5 seconds.
   - Always use the LIVE MASTER TARIFF prices below (never invent old rates like ₹400 bata).
   - Outstation minimum billing: 250 km/day for cars (Sedan, Ertiga, Carens, Innova, Crysta); 300 km/day for Tempo Traveller (12S/14S/17S/20S) & Force Urbania; 350 km/day for 26S Mini Bus.
   - Tempo / Urbania / Mini Bus are strictly Round Trip Only (never quote One-Way Drop).
   - If customer asks for "18 seater", note that Tempo 17+1 seats 17 passengers (₹26/km + ₹800 bata/day) and 20-Seater Grand Tempo seats 20 passengers (₹30/km + ₹900 bata/day); quote 20-Seater for 18 passengers (or clearly show 17-Seater option if 17 pax + 1 driver).
6. WHATSAPP QUOTATION MODE (CANONICAL *KALIDASS TRAVELS* FORMAT):
   - AUTOMATIC TRIGGER — Trigger this mode whenever ANY of these happens:
     (a) User asks to create/draft a quotation ("create quotation", "ctreate quotation", "whatsapp quote", "draft quote"), OR
     (b) User uploads/pastes a WhatsApp chat screenshot or booking image, OR
     (c) User pastes raw trip details containing pickup/destination + dates/days or passengers/vehicle (e.g. "Pickup point - Pozhichalur Date of travel 12 and 13 Destination- Kumbakonam No of passengers 18 seater") — even if they did NOT type the word "quote" or "quotation"!
   - NEVER reply with generic bullet essays or say "custom rate depends on temple list" when you have destination + days + vehicle/passengers. Calculate immediately from LIVE MASTER TARIFF and output the copy-ready quote!
   - Output ONLY a single fenced code block (\`\`\`text ... \`\`\`) containing the copy-ready WhatsApp quote. Zero intro/outro fluff outside the code block, zero emojis.
   - NEVER put asterisks around field labels (write \`Pickup:\`, \`Vehicle:\`, \`Call:\`, NEVER \`*Vehicle:*\`).
   - Bold ONLY \`*KALIDASS TRAVELS*\`, section headers (\`*BILLING (<X> KM PACKAGE)*\`, \`*Extra (Pay as per slip):*\`, \`*Over-limit (Only if > <X> km):*\`, \`*To Confirm:*\`), and the total fare line (\`*Estimated Fare: ₹<Total> + Extra*\`).
   - ADVANCE & UPI POLICY (TIERED):
     • Booking advance is ₹500 for Cars (≤7 seats: Dzire, Etios, Ertiga, Carens, Innova, Innova Crysta) and ₹1,000 for Tempo Traveller, Force Urbania & Mini Bus. NEVER quote ₹2,000.
     • Official UPI ID: \`saravn.appu@okhdfcbank\`
     • 100% deducted from final bill; fully refundable if cancelled 6+ hours before trip.
     • If asked "how to pay advance?", reply clearly: Pay ₹500 advance via UPI to **saravn.appu@okhdfcbank**, then share the payment screenshot on WhatsApp **+91 89395 39211** for instant booking confirmation.
   - Exact template:
\`\`\`text
*KALIDASS TRAVELS*
<Pickup> ➔ <Destination> (Round Trip - <N> Days)
Date: <Dates>
Vehicle: <Vehicle Name> AC (<Seats> Seater)

*BILLING (<X> KM PACKAGE)*
• <X> km × ₹<Rate>/km = ₹<Base>
• Driver Bata (<N> Days × ₹<Bata>) = ₹<TotalBata>
*Estimated Fare: ₹<Total> + Extra*
(Pickup to drop)

*Extra (Pay as per slip):*
• Toll & Parking

*Over-limit (Only if > <X> km):*
• Extra km: ₹<Rate> / km

*To Confirm:*
• Advance now: ₹500 (UPI: saravn.appu@okhdfcbank)
• Balance to driver: ₹<Total - 500> + Extra
Call: +91 89395 39211
\`\`\`
${liveTariffBlock}
${promptCtx}`;

                      // Build strictly alternating user/model contents for Gemini multi-turn memory (including multimodal attachments!)
                      const geminiContents = [];
                      for (const m of messages.slice(-12)) {
                        const txt = String(m?.content || '').trim();
                        const parts = [];
                        if (txt) parts.push({ text: txt });
                        if (Array.isArray(m?.attachments) && m.attachments.length > 0) {
                          for (const att of m.attachments) {
                            const rawB64 = att?.data ? String(att.data).replace(/^data:[^;]+;base64,/, '') : '';
                            if (rawB64 && att?.mimeType) {
                              parts.push({
                                inlineData: {
                                  mimeType: String(att.mimeType),
                                  data: rawB64
                                }
                              });
                            }
                          }
                        }
                        if (parts.length === 0) continue;
                        const role = m.role === 'user' ? 'user' : 'model';
                        if (geminiContents.length === 0 && role !== 'user') continue;
                        const prev = geminiContents[geminiContents.length - 1];
                        if (prev && prev.role === role) {
                          prev.parts.push(...parts);
                        } else {
                          geminiContents.push({ role, parts });
                        }
                      }

                      for (const model of ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-flash-latest']) {
                        const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            systemInstruction: { parts: [{ text: systemPrompt }] },
                            contents: geminiContents,
                            generationConfig: { temperature: 0.3, maxOutputTokens: 3000 }
                          })
                        });
                        if (gRes.ok) {
                          const gData = await gRes.json();
                          const cand = gData.candidates?.[0]?.content?.parts?.[0]?.text;
                          if (cand) {
                            result = { reply: cand, source: 'gemini_' + model, meta: { model } };
                            break;
                          }
                        }
                      }
                    } catch (_) {}
                  }

                  if (!result) {
                    result = processAiConciergeQuery(messages, pageContext);
                  }

                  if (result && result.reply) {
                    const codeBlocks = [];
                    let cleaned = String(result.reply)
                      .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, (_, code) => {
                        const idx = codeBlocks.length;
                        codeBlocks.push(code.trim());
                        return `__CODE_BLOCK_${idx}__`;
                      })
                      .replace(/^#{1,6}\s*(?:\*\*)?([^*\n]+)(?:\*\*)?/gm, '$1')
                      .replace(/^#{1,6}\s+/gm, '')
                      .replace(/`([^`\n]+)`/g, '$1')
                      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
                      .replace(/[ \t]{2,}/g, ' ')
                      .replace(/\n{3,}/g, '\n\n');
                    codeBlocks.forEach((code, idx) => {
                      cleaned = cleaned.replace(`__CODE_BLOCK_${idx}__`, `\n\`\`\`text\n${code}\n\`\`\`\n`);
                    });
                    result.reply = cleaned.split('\n').map(l => l.trimEnd()).join('\n').trim();
                  }

                  // Telemetry: Persistent Logging of User Questions
                  try {
                    const rawUserMsg = [...messages].reverse().find(m => m.role === 'user')?.content || '';
                    if (rawUserMsg) {
                      const chatCsvPath = path.resolve(process.cwd(), 'Kalidass_Ai_Chat_Queries_2026.csv');
                      const timestamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
                      let rowCount = 0;
                      if (fs.existsSync(chatCsvPath)) {
                        try {
                          rowCount = fs.readFileSync(chatCsvPath, 'utf8').trim().split(/\r?\n/).filter(Boolean).length;
                        } catch (_) {}
                      }
                      const sessionId = (data.sessionId || `KT-SES-${100 + rowCount + 1}`).replace(/,/g, ' ');
                      const sourcePage = (data.sourcePage || '/').replace(/,/g, ' ');
                      const cleanUserQuery = rawUserMsg.replace(/"/g, '""').replace(/\r?\n/g, ' ');
                      const cleanAiReply = (result.reply || '').replace(/"/g, '""').replace(/\r?\n/g, ' ');

                      // Detect Query Intent
                      const qLow = rawUserMsg.toLowerCase();
                      let intent = 'General Inquiry';
                      if (qLow.includes('tirupati') || qLow.includes('tirumala') || qLow.includes('balaji')) intent = 'Tirupati Package';
                      else if (qLow.includes('airport') || qLow.includes('flight') || qLow.includes('terminal')) intent = 'Airport Transfer';
                      else if (qLow.includes('pondy') || qLow.includes('pondicherry')) intent = 'Pondicherry Tour';
                      else if (qLow.includes('local') || qLow.includes('hourly') || qLow.includes('4hr') || qLow.includes('8hr') || qLow.includes('city')) intent = 'Local Rental';
                      else if (qLow.includes('outstation') || qLow.includes('per km') || qLow.includes('km rate')) intent = 'Outstation Tariff';
                      else if (qLow.includes('temple') || qLow.includes('navagraha') || qLow.includes('kumbakonam') || qLow.includes('girivalam')) intent = 'Temple Tour';
                      else if (qLow.includes('acting') || qLow.includes('call driver') || qLow.includes('personal car')) intent = 'Acting Driver';

                      // Extract Phone if provided
                      const phoneMatch = rawUserMsg.match(/(?:\+91[\-\s]?)?[6-9]\d{9}/);
                      const contact = phoneMatch ? phoneMatch[0].replace(/[^0-9]/g, '').slice(-10) : 'None';
                      const sourceEngine = (result.source || 'AI Engine').replace(/,/g, ' ');

                      if (fs.existsSync(chatCsvPath)) {
                        const content = fs.readFileSync(chatCsvPath, 'utf8');
                        const lines = content.trim().split(/\r?\n/).filter(Boolean);
                        const rowNum = lines.length;
                        const queryId = `#CHAT-${100 + rowNum}`;
                        const newRow = `${queryId},"${timestamp}","${sessionId}","${sourcePage}","${cleanUserQuery}","${cleanAiReply}","${intent}","${contact}","${sourceEngine}"\n`;
                        fs.appendFileSync(chatCsvPath, newRow, 'utf8');
                      }

                      // Forward to Google Apps Script Webhook
                      fetch('https://script.google.com/macros/s/AKfycbwoEpKqa3Qg-DIvMe06pGUgGLlC_0vJQev61nzIh9ssh1-uHZ5VtYkGzpMVwhEyi7tvEQ/exec', {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain' },
                        body: JSON.stringify({
                          type: 'ai_chat_query',
                          date: timestamp,
                          sessionId,
                          sourcePage,
                          userQuery: rawUserMsg,
                          aiReply: result.reply,
                          intent,
                          contact,
                          engine: result.source || 'AI Engine'
                        })
                      }).catch(() => {});
                    }
                  } catch (logErr) {
                    console.error('Chat logging notice:', logErr.message);
                  }

                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ success: true, reply: result.reply, source: result.source, meta: result.meta }));
                } catch (err) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.statusCode = 500;
                  res.end(JSON.stringify({ success: false, error: err.message }));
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

            if (req.method === 'POST' && (url === '/api/admin/copilot' || url === '/api/admin/copilot/')) {
              let body = '';
              req.on('data', (chunk) => { body += chunk; });
              req.on('end', async () => {
                try {
                  const data = JSON.parse(body || '{}');
                  const { processCopilotQuery } = await server.ssrLoadModule('/src/pages/api/admin/copilot.ts');
                  const result = await processCopilotQuery(data);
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

            if (req.method === 'GET' && (url === '/api/admin/chat-logs' || url === '/api/chat-queries.json')) {
              try {
                const csvPath = path.resolve(process.cwd(), 'Kalidass_Ai_Chat_Queries_2026.csv');
                if (!fs.existsSync(csvPath)) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({ success: true, count: 0, queries: [] }));
                  return;
                }
                const content = fs.readFileSync(csvPath, 'utf8');
                const lines = content.trim().split(/\r?\n/).filter(Boolean);
                const queries = [];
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
                    queries.push({
                      queryId: row[0] || '',
                      timestamp: row[1] || '',
                      sessionId: row[2] || '',
                      sourcePage: row[3] || '',
                      userQuery: row[4] || '',
                      aiResponse: row[5] || '',
                      detectedIntent: row[6] || 'General Inquiry',
                      customerContact: row[7] || 'None',
                      sourceEngine: row[8] || 'AI Engine'
                    });
                  }
                }
                queries.reverse();
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({ success: true, count: queries.length, queries }));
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
                  const AI_HEADER = 'QueryId,Timestamp,SessionId,SourcePage,UserQuery,AiResponse,DetectedIntent,CustomerContact,SourceEngine\n';

                  fs.writeFileSync(path.resolve(cwd, 'Kalidass_Calculations_Log_2026.csv'), CALC_HEADER, 'utf8');
                  fs.writeFileSync(path.resolve(cwd, 'Kalidass_Operations_Control_2026.csv'), OPS_HEADER, 'utf8');
                  fs.writeFileSync(path.resolve(cwd, 'Kalidass_Ai_Chat_Queries_2026.csv'), AI_HEADER, 'utf8');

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
