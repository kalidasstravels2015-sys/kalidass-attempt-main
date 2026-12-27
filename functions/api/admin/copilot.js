// Cloudflare Pages Function: /api/admin/copilot
// 24/7 Agentic Tool-Calling Operations Co-Pilot & Dispatch Partner for Kalidass Travels
// Powered by copilotAgentEngine.js -> pricingCore.js (Google Routes v2 IN_FASTAG, 4-state NHAI Tolls, Parivahan Permits, Supabase Dispatch & Live Search)

import { runCopilotAgent } from '../../../src/lib/copilotAgentEngine.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequestPost({ request, env }) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch (_) {
      try {
        const text = await request.text();
        body = JSON.parse(text);
      } catch (_e) {}
    }

    const promptText = String(body.message || '').trim();
    const history = Array.isArray(body.history) ? body.history : [];
    const lastAudit = body.lastAudit && typeof body.lastAudit === 'object' ? body.lastAudit : null;

    // Consolidate attachments: files, images, or legacy single image
    const allAttachments = [];
    if (Array.isArray(body.files)) allAttachments.push(...body.files);
    if (Array.isArray(body.images)) allAttachments.push(...body.images);
    if (body.image && body.image.data) allAttachments.push(body.image);

    if (!promptText && allAttachments.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Message or at least one photo/PDF is required' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
        }
      );
    }

    const result = await runCopilotAgent({
      message: promptText,
      history,
      attachments: allAttachments,
      lastAudit,
      env,
    });

    if (!result.ok) {
      return new Response(JSON.stringify({ error: result.error || 'Copilot error' }), {
        status: result.status || 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        reply: result.reply,
        source: result.source,
        model: result.model,
        modelLabel: result.modelLabel,
        toolsUsed: result.toolsUsed || [],
        bookingMeta: result.bookingMeta || null,
        quotes: result.quotes || [],
        validation: result.validation || null,
        audit: result.audit || null,
        grounding: result.grounding || null,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          ...CORS_HEADERS,
        },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || 'Server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}
