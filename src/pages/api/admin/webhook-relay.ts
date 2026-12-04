import type { APIRoute } from 'astro';
import { onRequestPost } from '../../../../functions/api/admin/webhook-relay.js';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  return onRequestPost({ request });
};
