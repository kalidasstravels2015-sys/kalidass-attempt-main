/**
 * End-to-End Verification Suite for Agentic Tool-Calling Admin Co-Pilot
 * Verifies:
 *  1. Karthik Kumar 7-day itinerary fixes (full date range "1–7 February 2027", 3-day PY permit ₹2,400, "Permit (PY, 3d)").
 *  2. Live Google Routes API + NHAI 4-state toll breakdown via compute_route_and_tolls & calculate_verified_quote.
 *  3. Parivahan CheckPost permit & Tempo/Coach RC warning via check_state_permit.
 *  4. Gemini multi-round Function Calling loop (thoughtSignature preservation + MAX_TOKENS auto-continuation + [1.1 stripping).
 *  5. Cloudflare Pages Function onRequestPost contract (audit, modelLabel, toolsUsed, bookingMeta).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import tariffConfig from '../src/data/tariffConfig.generated.js';
import { runCopilotAgent, __testTools } from '../src/lib/copilotAgentEngine.js';
import { cleanCopilotReplyText } from '../src/lib/copilotSystemPrompt.js';
import { generateValidatedQuote } from '../src/lib/pricingCore.js';
import { onRequestPost as cfCopilotPost } from '../functions/api/admin/copilot.js';

let routesKey = process.env.GOOGLE_ROUTES_API_KEY || '';
if (!routesKey) {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const m = fs.readFileSync(envPath, 'utf8').match(/^GOOGLE_ROUTES_API_KEY\s*=\s*(.+)$/m);
      if (m) routesKey = m[1].replace(/["']/g, '').trim();
    }
  } catch (_) {}
}

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

const KARTHIK_ITINERARY = `TAMIL NADU TOUR ITINERARY 1–7 February 2027
1 February: Chennai – Kanchipuram – Vellore
2–4 February: Vellore & nearby places
5 February: Vellore – Puducherry
6 February: Puducherry & nearby places
7 February: Puducherry – Chennai
Duration: 7 Days 6Nights. Car required Ertiga or similar for 4 seniors. Thank you Mr Karthik Kumar`;

console.log('\nRunning Agentic Admin Co-Pilot Verification Suite...\n');

await runTest('cleanCopilotReplyText strips [1.1], truncated [1.1, and *Field:* labels while keeping WhatsApp bold', async () => {
  const raw = '*TOLL RECHECK*\n• Leg 1: Nemili ₹50 + Chennasamudram ₹45 = ₹95 [1.1\n*Vehicle:* Maruti Ertiga [1, 2]\n*Total Fare: ₹37,490*';
  const cleaned = cleanCopilotReplyText(raw);
  assert.doesNotMatch(cleaned, /\[1\.1/);
  assert.doesNotMatch(cleaned, /\[1,\s*2\]/);
  assert.doesNotMatch(cleaned, /\*Vehicle:\*/);
  assert.match(cleaned, /Vehicle: Maruti Ertiga/);
  assert.match(cleaned, /\*Total Fare: ₹37,490\*/);
});

await runTest('check_state_permit bills PY 3 days = ₹2,400 for Ertiga and flags Tempo RC check on AP', async () => {
  const ctx = { tariff: tariffConfig, audit: { warnings: [] } };
  const pyRes = __testTools.executeCheckStatePermit({ states: ['PY'], vehicle: 'Maruti Ertiga', days: 7, pyDays: 3 }, ctx);
  assert.equal(pyRes.ok, true);
  assert.equal(pyRes.totalPermit, 2400);
  assert.equal(pyRes.items[0].taxMode, 'DAYS');
  assert.equal(pyRes.items[0].billedDaysOrSlabs, 3);
  assert.equal(pyRes.items[0].unitRate, 800);

  const apTempoRes = __testTools.executeCheckStatePermit({ states: ['AP'], vehicle: '14-Seater Tempo', days: 1 }, ctx);
  assert.equal(apTempoRes.ok, true);
  assert.equal(apTempoRes.totalPermit, 3100);
  assert.equal(apTempoRes.items[0].needsRcCheck, true);
  assert.match(apTempoRes.items[0].rcCheckWarning, /parivahan\.gov\.in\/checkpostv4/i);
});

if (routesKey) {
  await runTest('Live fallback generateValidatedQuote fixes Karthik Kumar date (1–7 February 2027), PY 3d permit (₹2,400), and total (₹37,490)', async () => {
    const res = await generateValidatedQuote({
      message: KARTHIK_ITINERARY,
      googleRoutesApiKey: routesKey,
      quoteRef: 'KT/27DEC/01',
    });
    assert.equal(res.handled, true);
    assert.equal(res.validation?.passed, true);
    assert.equal(res.intent.travelDates, '1–7 February 2027');
    assert.equal(res.intent.pyDays, 3);
    assert.equal(res.quote.permitTotal, 2400);
    assert.equal(res.quote.allInEstimatedTotal, 37490);
    assert.match(res.reply, /Date: 1–7 February 2027/);
    assert.match(res.reply, /Permit \(PY, 3d\): ₹2,400 \(approx\)/);
    assert.doesNotMatch(res.reply, /Puducherry \(UT\)/);
    assert.match(res.reply, /\*Total Fare: ₹37,490\*/);
    assert.match(res.reply, /Balance: \*₹36,990 \+ Parking\*/);
  });

  await runTest('Live compute_route_and_tolls returns 4 legs, 7 plazas, ₹440 toll, and ECR corridor note', async () => {
    const ctx = {
      tariff: tariffConfig,
      googleRoutesApiKey: routesKey,
      env: { GOOGLE_ROUTES_API_KEY: routesKey },
      routeCache: new Map(),
      audit: { warnings: [] },
    };
    const res = await __testTools.executeComputeRouteAndTolls(
      { origin: 'Chennai', stops: ['Kanchipuram', 'Vellore', 'Puducherry'], tripType: 'round', vehicle: 'Maruti Ertiga', days: 7 },
      ctx
    );
    assert.equal(res.ok, true);
    assert.equal(res.legs.length, 4);
    assert.equal(res.tollSummary.exactToll, 440);
    assert.equal(res.tollSummary.totalCrossings, 7);
    assert.match(res.corridorNote, /ECR/);
  });

  await runTest('Agentic Gemini Function-Calling loop preserves thoughtSignature, executes REAL Google Routes tool, and auto-continues on MAX_TOKENS', async () => {
    const originalFetch = globalThis.fetch;
    let geminiCallCount = 0;
    let capturedRound2Body = null;

    globalThis.fetch = async (url, init) => {
      const urlStr = String(url);
      if (urlStr.includes('generativelanguage.googleapis.com')) {
        geminiCallCount++;
        const reqBody = JSON.parse(init.body);
        // Verify generous maxOutputTokens (16384)
        assert.equal(reqBody.generationConfig.maxOutputTokens, 16384);

        if (geminiCallCount === 1) {
          // Turn 1: Model thinks and calls calculate_verified_quote with thoughtSignature
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: {
                    role: 'model',
                    parts: [
                      { text: 'Analyzing 7-day itinerary with 3 days in Puducherry...', thought: true },
                      {
                        thoughtSignature: 'TEST_SIG_ABC123',
                        functionCall: {
                          name: 'calculate_verified_quote',
                          args: {
                            origin: 'Chennai',
                            stops: ['Kanchipuram', 'Vellore', 'Puducherry'],
                            days: 7,
                            pyDays: 3,
                            vehicles: ['Maruti Ertiga'],
                            paxCount: 4,
                            tripType: 'round',
                            travelDates: '1–7 Feb 2027',
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        if (geminiCallCount === 2) {
          capturedRound2Body = reqBody;
          // Simulate MAX_TOKENS mid-sentence truncation to verify auto-continuation
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  finishReason: 'MAX_TOKENS',
                  content: {
                    role: 'model',
                    parts: [
                      {
                        text: '*TOLL & PERMIT AUDIT (ERTIGA)*\n• Leg 1–2 (NH-48): Sriperumbudur ₹50 + Chennasamudram ₹45 = ₹95 [1.1',
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Turn 3: Continuation finishes cleanly
        return new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  role: 'model',
                  parts: [
                    {
                      text: '• Leg 3–4 (NH-32): Morattandi ₹70 × 2 + Athur ₹75 + Paranur ₹75 + Vanagaram ₹55 = ₹345\n• Total Highway Tolls: ₹440 (7 plazas)\n• Puducherry Permit: 3 days (5–7 Feb) × ₹800 = ₹2,400\n• Updated Total: ₹37,490 + Parking',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      // Pass Google Routes API calls straight through to real fetch!
      return originalFetch(url, init);
    };

    try {
      const cfReq = new Request('https://kalidasstravels.in/api/admin/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: KARTHIK_ITINERARY, history: [] }),
      });
      const cfRes = await cfCopilotPost({
        request: cfReq,
        env: { GEMINI_API_KEY: 'MOCK_KEY', GOOGLE_ROUTES_API_KEY: routesKey },
      });
      assert.equal(cfRes.status, 200);
      const data = await cfRes.json();

      assert.equal(data.success, true);
      assert.equal(data.source, 'gemini_agent');
      assert.equal(data.model, 'gemini-4-neon');
      assert.equal(data.modelLabel, 'Gemini 4 Neon');
      assert.deepEqual(data.toolsUsed, ['calculate_verified_quote']);
      assert.equal(geminiCallCount, 3, 'Expected tool call + truncated reply + auto-continuation');

      // Verify thoughtSignature was echoed verbatim on Round 2
      const modelTurn = capturedRound2Body.contents.find((c) => c.role === 'model');
      const fcPart = modelTurn?.parts?.find((p) => p.functionCall);
      assert.equal(fcPart?.thoughtSignature, 'TEST_SIG_ABC123', 'thoughtSignature MUST be preserved across tool calls');

      // Verify tool response passed real Google Routes numbers back to Gemini
      const toolRespTurn = capturedRound2Body.contents[capturedRound2Body.contents.length - 1];
      const toolResp = toolRespTurn?.parts?.[0]?.functionResponse?.response;
      assert.equal(toolResp?.ok, true);
      assert.equal(toolResp?.quotes?.[0]?.totalFare, 37490);
      assert.equal(toolResp?.permits?.totalPermit, 2400);

      // Verify final reply was merged & cleaned of [1.1
      assert.doesNotMatch(data.reply, /\[1\.1/);
      assert.match(data.reply, /Updated Total: ₹37,490/);

      // Verify structured audit payload for Mobile UI
      assert.equal(data.audit.route.actualKm, 461);
      assert.equal(data.audit.route.billedKm, 1750);
      assert.equal(data.audit.route.legs.length, 4);
      assert.equal(data.audit.tolls.exactToll, 440);
      assert.equal(data.audit.permits.totalPermit, 2400);
      assert.equal(data.bookingMeta.option1Fare, 37490);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
}

console.log(`\nALL ${passed} AGENTIC ADMIN CO-PILOT CHECKS PASSED!\n`);
