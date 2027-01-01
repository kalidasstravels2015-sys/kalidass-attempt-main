import type { APIRoute } from 'astro';
import { onRequestGet } from '../../../functions/api/booking-tracker.js';

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  return onRequestGet({ request, env: process.env });
};
