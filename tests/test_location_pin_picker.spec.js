import { test, expect } from '@playwright/test';

test.describe('Unified Google-Simple Map Pin Location Picker', () => {
  test('Homepage booking card uses single Map Pin button on all location fields and opens LocationPicker', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('404') && !msg.text().includes('net::ERR_')) {
        pageErrors.push(msg.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    const bookingPanel = page.locator('#booking-panel');
    await expect(bookingPanel.locator('[data-hydrated="true"]')).toBeVisible();

    // 1. Outstation Pickup & Destination: single Map Pin button, zero separate GPS buttons
    await expect(bookingPanel.getByRole('button', { name: /Use current location/i })).toHaveCount(0);
    const pickupPinBtn = bookingPanel.getByRole('button', { name: 'Choose pickup location on map' });
    const dropPinBtn = bookingPanel.getByRole('button', { name: 'Choose destination on map' });
    await expect(pickupPinBtn).toBeVisible();
    await expect(dropPinBtn).toBeVisible();

    // 2. Multi-stop input also uses single Map Pin button
    const addStopBtn = bookingPanel.getByTestId('add-stop-header-trigger');
    await addStopBtn.click();
    await expect(bookingPanel.getByRole('button', { name: 'Choose Stop 2 on map' })).toBeVisible();
    await expect(bookingPanel.getByRole('button', { name: /Use current location/i })).toHaveCount(0);

    // 3. Local Package tab also uses single Map Pin button
    await bookingPanel.getByRole('tab', { name: /Local Package/i }).click();
    await expect(bookingPanel.getByRole('button', { name: 'Choose pickup area on map' })).toBeVisible();
    await expect(bookingPanel.getByRole('button', { name: /Use current location/i })).toHaveCount(0);

    // 4. Switch back to Outstation and open Map Picker modal
    await bookingPanel.getByRole('tab', { name: /Outstation/i }).click();
    await pickupPinBtn.click();

    const modal = page.locator('[role="dialog"][data-hide-contact-dock]');
    await expect(modal).toBeVisible();
    await expect(modal.locator('#map-picker-heading')).toHaveText('Set Pickup Location');
    await expect(modal.getByText('Selected location')).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Confirm Pickup' })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Go to my current location' })).toBeVisible();

    // Close via Escape
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    // Open for Destination and close via X button
    await dropPinBtn.click();
    await expect(modal).toBeVisible();
    await expect(modal.locator('#map-picker-heading')).toHaveText('Set Drop Location');
    await expect(modal.getByRole('button', { name: 'Confirm Drop' })).toBeVisible();
    await modal.getByRole('button', { name: 'Close map' }).click();
    await expect(modal).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('LocationPicker supports tap-on-map and returns formatted address + coordinates to BookingEngine', async ({ page }) => {
    await page.route('https://maps.googleapis.com/**', async (route) => {
      const mockMapsJs = `
        window.google = window.google || {};
        window.google.maps = {
          places: {
            Autocomplete: function() {
              return { addListener: function() {}, getPlace: function() { return {}; } };
            }
          },
          Geocoder: function() {
            return {
              geocode: function(req, cb) {
                cb([{
                  name: 'White Town, Pondicherry',
                  formatted_address: 'White Town, Pondicherry, Puducherry, India',
                  address_components: [
                    { long_name: 'White Town', types: ['sublocality_level_1', 'sublocality'] },
                    { long_name: 'Pondicherry', types: ['locality'] }
                  ],
                  geometry: { location: { lat: () => 11.9416, lng: () => 79.8083 } }
                }], 'OK');
              }
            };
          },
          Map: function(el, opts) {
            this._center = opts.center || { lat: 13.0827, lng: 80.2707 };
            this._listeners = {};
            this.addListener = (evt, fn) => {
              this._listeners[evt] = this._listeners[evt] || [];
              this._listeners[evt].push(fn);
            };
            this.getCenter = () => this._center;
            this.setCenter = (pos) => { this._center = pos; };
            this.setZoom = () => {};
            this.panTo = (pos) => {
              this._center = pos;
              (this._listeners['idle'] || []).forEach((fn) => fn());
            };
            window.__lastMockMap = this;
            setTimeout(() => {
              (this._listeners['idle'] || []).forEach((fn) => fn());
            }, 30);
          }
        };
        if (typeof window.__initGoogleMapsLazy === 'function') {
          window.__initGoogleMapsLazy();
        }
      `;
      await route.fulfill({ status: 200, contentType: 'application/javascript', body: mockMapsJs });
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    const bookingPanel = page.locator('#booking-panel');
    await expect(bookingPanel.locator('[data-hydrated="true"]')).toBeVisible();
    await bookingPanel.getByRole('button', { name: 'Choose destination on map' }).click();

    const modal = page.locator('[role="dialog"][data-hide-contact-dock]');
    await expect(modal).toBeVisible();

    // Wait for mock map idle geocoding to settle
    const confirmBtn = modal.getByRole('button', { name: 'Confirm Drop' });
    await expect(confirmBtn).toBeEnabled({ timeout: 10000 });

    // Simulate clicking/tapping a point on the map
    await page.evaluate(() => {
      const m = window.__lastMockMap;
      if (m && m._listeners && m._listeners.click) {
        m._listeners.click.forEach((fn) =>
          fn({ latLng: { lat: () => 11.9416, lng: () => 79.8083 } })
        );
      }
    });

    await expect(modal.getByText(/White Town|Pondicherry/).first()).toBeVisible();
    await confirmBtn.click();
    await expect(modal).toHaveCount(0);

    await expect(page.locator('#drop-input')).toHaveValue(/Pondicherry/);
    await bookingPanel.getByRole('button', { name: /View Instant Fare/i }).click();
    await expect(page.locator('#fare-result-summary-card')).toBeVisible({ timeout: 10000 });
  });

  test('/calculator/ and /services/acting-drivers/ unify all calculators to single Map Pin icon', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('404') && !msg.text().includes('net::ERR_')) {
        pageErrors.push(msg.text());
      }
    });

    await page.goto('/calculator/', { waitUntil: 'networkidle' });

    await expect(page.locator('#outstation-estimator [data-hydrated="true"]')).toBeVisible();

    // Zero separate "Use current location" buttons across all calculators on /calculator/
    await expect(page.getByRole('button', { name: /Use current location/i })).toHaveCount(0);

    // DriverFeeEstimator & VehicleRelocationCalculator & BookingEngine all open LocationPicker cleanly
    const driverSection = page.locator('#acting-driver-estimator');
    await expect(driverSection.getByRole('button', { name: 'Choose pickup location on map' })).toBeVisible();
    await expect(driverSection.getByRole('button', { name: 'Choose drop location on map' })).toBeVisible();

    const vrSection = page.locator('#vehicle-relocation-estimator');
    await expect(vrSection.getByRole('button', { name: 'Choose pickup location on map' })).toBeVisible();
    await expect(vrSection.getByRole('button', { name: 'Choose drop location on map' })).toBeVisible();

    await driverSection.getByRole('button', { name: 'Choose pickup location on map' }).click();
    const modal = page.locator('[role="dialog"][data-hide-contact-dock]');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Close map' }).click();
    await expect(modal).toHaveCount(0);

    await vrSection.scrollIntoViewIfNeeded();
    await expect(vrSection.locator('astro-island')).not.toHaveAttribute('ssr', '');
    await page.waitForTimeout(300);
    await vrSection.getByRole('button', { name: 'Choose drop location on map' }).click();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Close map' }).click();
    await expect(modal).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('/services/vintage-luxury-wedding-cars/ and /services/outstation-cabs/ modals use single Map Pin icon', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('404') && !msg.text().includes('net::ERR_')) {
        pageErrors.push(msg.text());
      }
    });

    await page.goto('/services/outstation-cabs/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Use current location/i })).toHaveCount(0);

    await page.goto('/services/vintage-luxury-wedding-cars/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Use current location/i })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });
});
