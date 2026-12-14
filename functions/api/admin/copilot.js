// Cloudflare Pages Function: /api/admin/copilot
// 24/7 Operations Co-Pilot & Dispatch Partner for Kalidass Travels
// Uses shared Master Tariff + communication-tone.md prompt & Gemini 4 Neon (with Flash fallbacks)
import { getFormattedDateCode, formatWhatsAppRefId } from '../../../src/utils/sequenceGenerator.js';
import {
  extractTripIntent,
  computeLiveGoogleQuote,
  formatCleanWhatsAppQuote,
} from '../../../src/lib/pricingCore.js';
import {
  COPILOT_CANDIDATE_MODELS,
  buildCopilotSystemPrompt,
  extractGeminiReplyText,
  mentionsMultipleVehicles,
} from '../../../src/lib/copilotSystemPrompt.js';

function cleanText(text) {
  if (!text) return '';
  let clean = String(text);
  clean = clean.replace(/^#{1,6}\s*(?:\*)?([^*\n]+)(?:\*)?/gm, '$1');
  clean = clean.replace(/^#{1,6}\s+/gm, '');
  clean = clean.replace(/\*{3,}/g, '');
  clean = clean.replace(/^\s*([•\-\*]?\s*)\*([^*:\n]+)\*:\s*/gm, '$1$2: ');
  clean = clean.replace(/^\s*\*([0-9]+\.[^*\n]+)\*\s*$/gm, '$1');
  clean = clean.replace(/\*\*([^*]+)\*\*/g, '*$1*');
  clean = clean.replace(/^\s*[\-\*]\s+/gm, '• ');
  clean = clean.replace(/\[(?:[^\]]*?(?:WhatsApp|quote|booking|route)[^\]]*?)\]\((?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com)[^\)]*\)/gi, '');
  clean = clean.replace(/^[•\s\-\*📲👉]*.*?(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com)[^\r\n]*(?:\r?\n|$)/gmi, '');
  clean = clean.replace(/\(https?:\/\/(?:wa\.me|api\.whatsapp\.com)[^)]*\)/gi, '');
  clean = clean.replace(/^[•\s\-\*📲👉]*(?:Send route on WhatsApp[^\r\n]*|WhatsApp us for[^\r\n]*|Confirm (?:this tour|booking) on WhatsApp[^\r\n]*|Book on WhatsApp[^\r\n]*)(?:\r?\n|$)/gmi, '');
  clean = clean.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, title, rawUrl) => {
    const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!url || url.startsWith('/')) return title;
    return `${title} (${url})`;
  });
  clean = clean.replace(/```[a-z]*\n([\s\S]*?)```/g, '$1');
  clean = clean.replace(/`([^`]+)`/g, '$1');
  clean = clean.replace(/^[━─\-_=]{3,}$/gm, '--------------------------------');
  clean = clean.replace(/\n{3,}/g, '\n\n');
  return clean.split('\n').map((l) => l.trimEnd()).join('\n').trim();
}

export async function onRequestPost({ request, env }) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch (_) {
      try {
        const text = await request.text();
        body = JSON.parse(text);
      } catch (e) {}
    }

    const promptText = (body.message || '').trim();
    const history = Array.isArray(body.history) ? body.history : [];

    // Consolidate attachments: files, images, or legacy single image
    const allAttachments = [];
    if (Array.isArray(body.files)) allAttachments.push(...body.files);
    if (Array.isArray(body.images)) allAttachments.push(...body.images);
    if (body.image && body.image.data) allAttachments.push(body.image);

    if (!promptText && allAttachments.length === 0) {
      return new Response(JSON.stringify({ error: 'Message or at least one photo/PDF is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    const apiKey = (env && env.GEMINI_API_KEY) || (typeof process !== 'undefined' && process.env && process.env.GEMINI_API_KEY);

    // 0. Fast Deterministic Google Routes Core (ONLY for single-vehicle text-only quote requests with no attachments)
    if (promptText && allAttachments.length === 0 && !mentionsMultipleVehicles(promptText)) {
      try {
        const dateCode = getFormattedDateCode();
        const defaultQuoteRef = formatWhatsAppRefId(`Q-${dateCode}-1`);
        const intent = await extractTripIntent(promptText, history.slice(-6), apiKey);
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
            env,
          });
          const reply = formatCleanWhatsAppQuote(quote, {
            travelDates: intent.travelDates || '',
            pickupTime: intent.pickupTime || '',
            quoteRef: defaultQuoteRef,
          });
          return new Response(JSON.stringify({
            success: true,
            reply,
            source: 'google_routes_pricing_core',
            model: 'google_routes_pricing_core',
            quotes: [quote],
            grounding: null,
          }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
          });
        }
      } catch (_) {}
    }

    if (apiKey) {
      const systemPrompt = buildCopilotSystemPrompt();
      const contents = [];
      const priorHistory = history.slice(-10);

      // Avoid duplicating current user turn if client appended it to history
      if (
        priorHistory.length > 0 &&
        priorHistory[priorHistory.length - 1]?.role === 'user' &&
        priorHistory[priorHistory.length - 1]?.content?.trim() === promptText
      ) {
        priorHistory.pop();
      }

      for (const h of priorHistory) {
        if (h.role && h.content) {
          const mappedRole = h.role === 'user' ? 'user' : 'model';
          const prev = contents[contents.length - 1];
          if (prev && prev.role === mappedRole) {
            prev.parts.push({ text: h.content });
          } else {
            contents.push({
              role: mappedRole,
              parts: [{ text: h.content }],
            });
          }
        }
      }

      const userParts = [];
      for (const att of allAttachments) {
        if (att && att.data) {
          const cleanBase64 = att.data.replace(/^data:[^;]+;base64,/, '');
          const mimeType = att.mimeType || (att.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
          userParts.push({
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          });
        }
      }

      const effectivePrompt = promptText || (allAttachments.length > 0
        ? `Read the attached screenshot(s)/document(s) carefully. If it is a new customer quote inquiry, output ONLY the clean copy-ready *KALIDASS TRAVELS* WhatsApp quote using our exact Master Tariff (include separate options if multiple vehicles are requested). If it is a customer follow-up question, output ONLY a crisp 2–4 line copy-ready WhatsApp reply answering every question directly.`
        : '');

      userParts.push({ text: effectivePrompt });

      const lastTurn = contents[contents.length - 1];
      if (lastTurn && lastTurn.role === 'user') {
        lastTurn.parts.push(...userParts);
      } else {
        contents.push({
          role: 'user',
          parts: userParts,
        });
      }

      for (const model of COPILOT_CANDIDATE_MODELS) {
        // 1. Try with live Google Search Grounding
        try {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
          const res = await fetch(geminiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              tools: [{ googleSearch: {} }],
              generationConfig: { temperature: 0.15, maxOutputTokens: 4000 },
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const candidateText = extractGeminiReplyText(data);
            if (candidateText) {
              const meta = data.candidates?.[0]?.groundingMetadata;
              const grounding = meta ? {
                webQueries: meta.webSearchQueries || [],
                sources: meta.groundingChunks?.map((c) => c.web?.title).filter(Boolean) || [],
              } : null;

              return new Response(JSON.stringify({
                success: true,
                reply: cleanText(candidateText),
                source: 'gemini',
                model,
                grounding,
              }), {
                status: 200,
                headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
              });
            }
          }
        } catch (_) {}

        // 2. Retry without tools if search grounding is rejected
        try {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
          const res = await fetch(geminiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: { temperature: 0.15, maxOutputTokens: 4000 },
            }),
          });

          if (res.ok) {
            const data = await res.json();
            const candidateText = extractGeminiReplyText(data);
            if (candidateText) {
              return new Response(JSON.stringify({
                success: true,
                reply: cleanText(candidateText),
                source: 'gemini',
                model,
              }), {
                status: 200,
                headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
              });
            }
          }
        } catch (_) {}
      }
    }

    // Fallback when API key is missing or all upstream calls fail
    const fallback = `• Car: AC Sedan (Dzire / Etios 4+1)\n• Rate: ₹14/km outstation (min 250 km/day) + ₹500 bata\n• Local 8hr/80km: ₹2,600\n• Dispatch Helpline: +91 89395 39211`;
    return new Response(JSON.stringify({
      success: true,
      reply: cleanText(fallback),
      source: 'local_fallback',
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
