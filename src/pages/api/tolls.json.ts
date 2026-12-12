import type { APIRoute } from 'astro';
import {
  getAllTollCorridors,
  getAllStatePermitSchedules,
  getNhaiDatasetMeta,
} from '../../lib/tollCorridors.js';

export const prerender = true;

export const GET: APIRoute = async () => {
  const meta = getNhaiDatasetMeta();
  const corridors = getAllTollCorridors();
  const statePermits = getAllStatePermitSchedules();

  return new Response(
    JSON.stringify(
      {
        provider: 'Kalidass Travels (Chennai)',
        website: 'https://kalidasstravels.in',
        updatedAt: meta.updatedAt,
        source: meta.source,
        currency: 'INR',
        totalPlazas: meta.totalPlazas,
        totalCorridors: corridors.length,
        interactiveAnyRouteEndpoint: 'https://kalidasstravels.in/api/route-distance',
        interactiveQuoteEndpoint: 'https://kalidasstravels.in/api/quote-summary.json',
        corridors,
        statePermits,
      },
      null,
      2
    ),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      },
    }
  );
};
