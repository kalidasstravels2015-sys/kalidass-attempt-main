// Cloudflare Pages Middleware
// Routes booking.kalidasstravels.in (and bookings.kalidasstravels.in) directly to /booking/
// while preserving query params (?id=...&m=...) and passing through static assets & /api/* routes.

const TRACKER_HOSTS = new Set([
  'booking.kalidasstravels.in',
  'bookings.kalidasstravels.in'
]);

const STATIC_PREFIXES = [
  '/api/',
  '/_astro/',
  '/images/',
  '/fonts/',
  '/icons/',
  '/favicon',
  '/robots.txt',
  '/site.webmanifest'
];

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();

  if (!TRACKER_HOSTS.has(host)) {
    return next();
  }

  const pathname = url.pathname || '/';

  // Always let API calls and static assets pass through normally
  if (
    STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    /\.(?:js|css|png|jpe?g|webp|svg|ico|woff2?|json|pdf|txt|xml|webmanifest)$/i.test(pathname)
  ) {
    return next();
  }

  // Rewrite root, /bookings, /track, or /KT-... directly to the static /booking/ tracker page
  const assetUrl = new URL('/booking/', url.origin);
  if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), request));
    const headers = new Headers(res.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Cache-Control', 'public, max-age=300');
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers
    });
  }

  return next();
}
