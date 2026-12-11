import { loadGoogleMaps } from '../lib/googleMapsLoader';
import { formatPickedPlaceName } from './placeFormatter';

/**
 * Reverse-geocode coordinates via OpenStreetMap Nominatim as a resilient fallback
 * when Google Maps Geocoder is unavailable or returns a non-OK status.
 */
async function reverseGeocodeNominatim(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=16&addressdetails=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return '';
    const data = await res.json();
    const a = data?.address || {};
    const primary =
      a.suburb ||
      a.neighbourhood ||
      a.quarter ||
      a.village ||
      a.town ||
      a.city_district ||
      a.road ||
      '';
    const city = a.city || a.town || a.state_district || a.county || '';
    const state = a.state || '';
    const parts = [primary, city, state]
      .map((p) => (p || '').trim())
      .filter((p, idx, arr) => p && arr.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === idx);
    if (parts.length > 0) return parts.join(', ');
    if (typeof data?.display_name === 'string' && data.display_name.trim()) {
      return data.display_name
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(', ');
    }
  } catch (_) {}
  return '';
}

/**
 * Reverse-geocode coordinates via Google Maps Geocoder (loads Maps API if needed).
 */
async function reverseGeocodeGoogle(lat, lng) {
  try {
    if (!window.google?.maps?.Geocoder) {
      await loadGoogleMaps().catch(() => {});
    }
    if (!window.google?.maps?.Geocoder) return '';

    return await new Promise((resolve) => {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        if (status === 'OK' && Array.isArray(results) && results.length > 0) {
          const formatted = formatPickedPlaceName(results[0]) || results[0].formatted_address || '';
          resolve(formatted.trim());
        } else {
          resolve('');
        }
      });
    });
  } catch (_) {
    return '';
  }
}

/**
 * Resolve the user's current GPS position into a clean human-readable address + coordinates.
 * @returns {Promise<{ address: string, coords: { lat: number, lng: number } }>}
 */
export async function resolveCurrentLocation() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Location access is not supported by your browser. Please type your area.');
  }

  // Kick off Google Maps loading in parallel with the browser GPS fix
  if (typeof window !== 'undefined' && !window.google?.maps?.Geocoder) {
    loadGoogleMaps().catch(() => {});
  }

  const position = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        if (err?.code === 1) {
          reject(new Error('Location permission denied. Please allow location access or type your area.'));
        } else if (err?.code === 2) {
          reject(new Error('Unable to detect your location right now. Please check GPS or type your area.'));
        } else if (err?.code === 3) {
          reject(new Error('Location request timed out. Please try again or type your area.'));
        } else {
          reject(new Error('Unable to fetch current location. Please type your area.'));
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });

  const lat = Number(position.coords.latitude);
  const lng = Number(position.coords.longitude);
  const coords = { lat, lng };

  let address = await reverseGeocodeGoogle(lat, lng);
  if (!address) {
    address = await reverseGeocodeNominatim(lat, lng);
  }
  if (!address) {
    address = `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }

  return { address, coords };
}
