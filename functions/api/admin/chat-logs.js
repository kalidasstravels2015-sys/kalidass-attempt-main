// Cloudflare Pages Function: /api/admin/chat-logs
import { supabaseRequest } from '../_supabase.js';

export async function onRequestGet({ env }) {
  const res = await supabaseRequest(env, 'rd_ai_chat_queries?select=*&order=created_at.desc&limit=200');
  const queries = res.ok && Array.isArray(res.data)
    ? res.data.map(row => ({
        id: row.id,
        sessionId: row.session_id || '',
        sourcePage: row.source_page || '/',
        userQuery: row.user_query || '',
        aiReply: row.ai_reply || '',
        intent: row.intent || 'General Inquiry',
        contact: row.contact || 'None',
        engine: row.engine || '',
        createdAt: row.created_at || ''
      }))
    : [];

  return new Response(JSON.stringify({ success: true, count: queries.length, queries }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store, max-age=0'
    }
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
