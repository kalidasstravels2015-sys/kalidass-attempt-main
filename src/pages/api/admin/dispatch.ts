import type { APIRoute } from 'astro';
import { onRequestGet, onRequestPost } from '../../../../functions/api/admin/dispatch.js';

export const prerender = false;

export const GET: APIRoute = async () => {
  return onRequestGet({ env: process.env });
};

export const POST: APIRoute = async ({ request }) => {
  return onRequestPost({ request, env: process.env });
};
