/**
 * Multimodal FASTag PDF / Toll Slip OCR Endpoint — Kalidass Travels
 *
 * Fallback for scanned FASTag PDFs, custom CID-font PDFs, and mobile app toll screenshots
 * when instant client-side stream extraction finds no text tokens.
 */

import { computeInclusiveCalendarDays } from '../../src/utils/fastagStatementParser.js';

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function onRequestPost({ request, env }) {
  try {
    const apiKey =
      (env && env.GEMINI_API_KEY) ||
      (typeof process !== 'undefined' && process.env ? process.env.GEMINI_API_KEY : '');
    if (!apiKey) {
      return json({ ok: false, error: 'GEMINI_API_KEY not configured for OCR fallback' }, 503);
    }

    const body = await request.json().catch(() => null);
    const base64Data = String(body?.base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
    const mimeType = String(body?.mimeType || 'application/pdf').trim();
    const tripStartDate = String(body?.tripStartDate || '').trim();
    const tripEndDate = String(body?.tripEndDate || '').trim();

    if (!base64Data) {
      return json({ ok: false, error: 'Missing file payload' }, 400);
    }

    const windowHint = tripStartDate
      ? `If this statement spans multiple trips outside ${tripStartDate} to ${tripEndDate || tripStartDate}, sum ONLY toll debits within ${tripStartDate} to ${tripEndDate || tripStartDate} (only if at least 1 toll falls in that window).`
      : 'Sum all Trip / Toll Plaza debit transactions (exclude BBPS/wallet recharge credits).';

    const prompt = `Extract exact FASTag toll statement details from this document/image as strict JSON.
${windowHint}
Return JSON with exact keys:
{
  "bank": "Axis Bank | ICICI Bank | IDFC FIRST Bank | HDFC Bank | FASTag",
  "vehicleNumber": "e.g. TN09DQ7988 or empty string",
  "totalToll": integer total rupee debit across toll plazas only (exclude recharges/credits),
  "plazaCount": integer count of toll plaza crossings,
  "fromDate": "YYYY-MM-DD of earliest toll crossing",
  "toDate": "YYYY-MM-DD of latest toll crossing"
}`;

    for (const model of ['gemini-2.5-flash', 'gemini-flash-latest']) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: base64Data } },
                ],
              },
            ],
            generationConfig: {
              temperature: 0,
              responseMimeType: 'application/json',
            },
          }),
        }
      );
      if (!res.ok) continue;
      const gData = await res.json();
      const rawJson = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawJson) continue;
      const parsed = JSON.parse(rawJson);
      const totalToll = Math.max(0, Math.round(Number(parsed.totalToll) || 0));
      const plazaCount = Math.max(0, Math.round(Number(parsed.plazaCount) || 0));
      const fromDate = String(parsed.fromDate || '').trim();
      const toDate = String(parsed.toDate || fromDate || '').trim();
      const actualDays = computeInclusiveCalendarDays(fromDate, toDate);
      if (totalToll > 0) {
        return json({
          ok: true,
          bank: String(parsed.bank || 'FASTag').trim(),
          vehicleNumber: String(parsed.vehicleNumber || '').replace(/\s+/g, '').toUpperCase(),
          totalToll,
          plazaCount,
          fromDate,
          toDate,
          actualDays,
          plazas: [],
        });
      }
    }

    return json({ ok: false, error: 'OCR could not extract toll transactions' }, 422);
  } catch (err) {
    return json({ ok: false, error: err?.message || 'FASTag OCR failed' }, 500);
  }
}
