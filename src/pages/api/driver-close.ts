import type { APIRoute } from 'astro';
import { onRequestGet, onRequestPost } from '../../../functions/api/driver-close.js';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  return onRequestGet({ request, env: process.env });
};

export const POST: APIRoute = async ({ request }) => {
  return onRequestPost({ request, env: process.env });
};
