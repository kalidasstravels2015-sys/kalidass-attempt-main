import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_POPULAR_DESTINATIONS,
  extractCanonicalDestinations,
  rankPopularDestinations
} from '../src/utils/popularDestinations.js';

test('extractCanonicalDestinations normalizes messy routes and filters local/airport noise', () => {
  assert.deepEqual(extractCanonicalDestinations('Yelagiri Hills, Tamil Nadu, India'), ['Yelagiri']);
  assert.deepEqual(extractCanonicalDestinations('Chennai → Yelagiri → Yercaud'), ['Yelagiri', 'Yercaud']);
  assert.deepEqual(extractCanonicalDestinations('Tirupati Balaji Temple'), ['Tirupati']);
  assert.deepEqual(extractCanonicalDestinations('Pondy'), ['Pondicherry']);
  assert.deepEqual(extractCanonicalDestinations('Chennai Airport Terminal 2'), []);
  assert.deepEqual(extractCanonicalDestinations('Local Sightseeing (Chennai City)'), []);
  assert.deepEqual(extractCanonicalDestinations('12, Anna Nagar 2nd Avenue, Chennai'), []);
});

test('cold start with no trips or calculations falls back to DEFAULT_POPULAR_DESTINATIONS', () => {
  const res = rankPopularDestinations({ trips: [], calculations: [] });
  assert.deepEqual(res.destinations, DEFAULT_POPULAR_DESTINATIONS);
});

test('recent Yelagiri and Yercaud orders rise to the top via time-decay weighting', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  const daysAgo = (d) => new Date(now - d * 86400000).toISOString();

  const trips = [
    // Recent surge in Yelagiri & Yercaud bookings
    { id: 'KT-1', manifest_status: 'Confirmed', created_at: daysAgo(1), data: { dropLocation: 'Yelagiri Hills, TN' } },
    { id: 'KT-2', manifest_status: 'Completed', created_at: daysAgo(2), data: { dropLocation: 'Yelagiri' } },
    { id: 'KT-3', manifest_status: 'Confirmed', created_at: daysAgo(1), data: { route: 'Chennai → Yercaud' } },
    { id: 'KT-4', manifest_status: 'Confirmed', created_at: daysAgo(3), data: { dropLocation: 'Yercaud Hills' } },
    // Older booking (28 days ago = 25% decay weight)
    { id: 'KT-5', manifest_status: 'Completed', created_at: daysAgo(28), data: { dropLocation: 'Kumbakonam' } },
    // Should be ignored: cancelled, internal record, local package
    { id: 'KT-6', manifest_status: 'Cancelled', created_at: daysAgo(0), data: { dropLocation: 'Ooty' } },
    { id: '__KT_OFFICE_QR__', manifest_status: 'Confirmed', created_at: daysAgo(0), data: { dropLocation: 'Ooty' } },
    { id: 'KT-7', manifest_status: 'Confirmed', created_at: daysAgo(0), data: { tripCategory: 'Local Package', dropLocation: 'Chennai' } }
  ];

  const calculations = [
    // Recent fare checks for Kodaikanal
    { source_page: '/', trip_type: 'Round Trip', drop_location: 'Kodaikanal', estimated_fare: 12000, created_at: daysAgo(1) },
    { source_page: '/', trip_type: 'Round Trip', drop_location: 'Kodaikanal', estimated_fare: 14500, created_at: daysAgo(2) },
    // Duplicate rapid-fire click on same day & fare -> deduplicated to 1
    { source_page: '/', trip_type: 'Round Trip', drop_location: 'Kodaikanal', estimated_fare: 14500, created_at: daysAgo(2) },
    // Admin test search -> must be ignored
    { source_page: '/admin/', trip_type: 'Round Trip', drop_location: 'Madurai', estimated_fare: 9000, created_at: daysAgo(0) }
  ];

  const res = rankPopularDestinations({ trips, calculations, now });

  assert.equal(res.destinations.length, 6);
  // Yelagiri and Yercaud should lead the row
  assert.equal(res.destinations[0], 'Yelagiri');
  assert.equal(res.destinations[1], 'Yercaud');
  // Kodaikanal & Kumbakonam should be included
  assert.ok(res.destinations.includes('Kodaikanal'));
  assert.ok(res.destinations.includes('Kumbakonam'));
  // Evergreen anchors Tirupati & Pondicherry remain present
  assert.ok(res.destinations.includes('Tirupati'));
  assert.ok(res.destinations.includes('Pondicherry'));
  // Ignored noise should not appear
  assert.ok(!res.destinations.includes('Ooty'));
  assert.ok(!res.destinations.includes('Madurai'));
});
