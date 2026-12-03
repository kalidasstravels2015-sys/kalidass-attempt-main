// Cloudflare Pages Function: /api/calculations
// Delegates to /api/calculations.json handler so both routes share identical Supabase + buffer logic.

export { onRequestGet, onRequestOptions } from './calculations.json.js';
