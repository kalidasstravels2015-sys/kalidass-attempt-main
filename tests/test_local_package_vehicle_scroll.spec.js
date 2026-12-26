import { test, expect } from '@playwright/test';

test.describe('Local Package 2-step zero-preselect flow & vehicle scrolling', () => {
  test('homepage Local Package starts unselected, validates, and displays priced vehicles on Step 2', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const bookingEngine = page.locator('[data-hydrated="true"]').first();
    await expect(bookingEngine).toBeVisible({ timeout: 10000 });

    const localTab = bookingEngine.getByRole('tab', { name: /Local Package/i });
    await localTab.click();
    await expect(localTab).toHaveAttribute('aria-selected', 'true');

    // Step 1: Zero pre-selected hourly packages, zero vehicle selector, zero premature receipt/WhatsApp CTA
    const pkgGroup = bookingEngine.getByRole('radiogroup', { name: /Select City Hourly Package/i });
    await expect(pkgGroup).toBeVisible();
    await expect(pkgGroup.locator('[role="radio"][aria-checked="true"]')).toHaveCount(0);
    await expect(bookingEngine.getByRole('radiogroup', { name: /Select vehicle for/i })).toHaveCount(0);
    await expect(bookingEngine.locator('#local-inline-rate-summary')).toHaveCount(0);
    await expect(bookingEngine.locator('[data-direct-whatsapp="true"]')).toHaveCount(0);

    const viewFaresBtn = bookingEngine.getByRole('button', { name: /View Cabs & Fares/i });
    await expect(viewFaresBtn).toBeVisible();

    // Validation 1: Clicking View Cabs & Fares without pickup shows alert
    await viewFaresBtn.click();
    await expect(bookingEngine.locator('#booking-validation-alert')).toContainText(/pickup area/i);

    // Enter pickup location, then submit without choosing an hourly package
    const pickupInput = bookingEngine.locator('#local-pickup-input');
    await pickupInput.fill('T. Nagar, Chennai');
    await viewFaresBtn.click();
    await expect(bookingEngine.locator('#booking-validation-alert')).toContainText(/hourly package/i);

    // Choose 8 Hours / 80 km package explicitly and advance to Step 2
    const pkg8hr = pkgGroup.getByRole('radio', { name: /8 Hours/i });
    await pkg8hr.click();
    await expect(pkg8hr).toHaveAttribute('aria-checked', 'true');
    await viewFaresBtn.click();

    // Step 2: Results card appears with priced vehicle cards and NO vehicle pre-selected
    const resultCard = bookingEngine.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible();

    const vehicleGroup = resultCard.getByRole('radiogroup', { name: /Select vehicle for/i });
    await expect(vehicleGroup).toBeVisible();
    await expect(vehicleGroup.locator('[role="radio"][aria-checked="true"]')).toHaveCount(0);
    await expect(resultCard.locator('#local-select-vehicle-prompt')).toBeVisible();
    await expect(resultCard.locator('[data-direct-whatsapp="true"]')).toHaveCount(0);

    // Every vehicle card shows its live fare directly on the card (8 Hr Sedan = ₹2,600, Ertiga = ₹3,400)
    await expect(vehicleGroup.getByRole('radio', { name: /Sedan/i })).toContainText('₹2,600');
    await expect(vehicleGroup.getByRole('radio', { name: /Ertiga/i })).toContainText('₹3,400');

    // Ensure the scroller stays within the booking card width and actually overflows horizontally
    const metrics = await vehicleGroup.evaluate((el) => {
      const card = el.closest('[data-hydrated="true"]');
      const elRect = el.getBoundingClientRect();
      const cardRect = card ? card.getBoundingClientRect() : null;
      return {
        clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth,
        elWidth: elRect.width,
        cardWidth: cardRect ? cardRect.width : null,
      };
    });

    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
    if (metrics.cardWidth) {
      expect(metrics.elWidth).toBeLessThanOrEqual(metrics.cardWidth);
    }

    if (isMobile) {
      await vehicleGroup.evaluate((el) => {
        el.scrollTo({ left: el.scrollWidth, behavior: 'instant' });
      });
      const scrolledLeft = await vehicleGroup.evaluate((el) => el.scrollLeft);
      expect(scrolledLeft).toBeGreaterThan(50);
    } else {
      const scrollRightBtn = resultCard.getByRole('button', { name: 'Scroll vehicles right' });
      await expect(scrollRightBtn).toBeVisible();

      const btnInCard = await scrollRightBtn.evaluate((btn) => {
        const card = btn.closest('[data-hydrated="true"]');
        const btnRect = btn.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        return btnRect.right <= cardRect.right + 1 && btnRect.left >= cardRect.left - 1;
      });
      expect(btnInCard).toBe(true);

      await scrollRightBtn.click();
      await expect.poll(() => vehicleGroup.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    }

    // Select a rightmost vehicle to verify clicking & fare reveal works
    const vehicles = vehicleGroup.getByRole('radio');
    const count = await vehicles.count();
    expect(count).toBeGreaterThan(3);

    const lastVehicle = vehicles.nth(count - 1);
    await lastVehicle.scrollIntoViewIfNeeded();
    await lastVehicle.click();
    await expect(lastVehicle).toHaveAttribute('aria-checked', 'true');
    await expect(resultCard.locator('#local-select-vehicle-prompt')).toHaveCount(0);
    await expect(resultCard.locator('[data-direct-whatsapp="true"]')).toBeVisible();

    // Swap back to first vehicle (Sedan) and switch duration pill to 4 Hr / 40 km
    const firstVehicle = vehicles.first();
    await firstVehicle.scrollIntoViewIfNeeded();
    await firstVehicle.click();
    await expect(firstVehicle).toHaveAttribute('aria-checked', 'true');
    await expect(lastVehicle).toHaveAttribute('aria-checked', 'false');
    await expect(resultCard.locator('[data-direct-whatsapp="true"]')).toContainText(/Confirm Sedan on WhatsApp/i);

    const durGroup = resultCard.getByRole('radiogroup', { name: /Package Duration/i });
    await durGroup.getByRole('radio', { name: /4 Hr \/ 40 km/i }).click();
    await expect(firstVehicle).toContainText('₹1,600');
  });

  test('/services/local-hourly-cabs/ uses the exact same 2-step zero-preselect flow', async ({ page }) => {
    await page.goto('/services/local-hourly-cabs/', { waitUntil: 'networkidle' });

    const bookingEngine = page.locator('#booking-section [data-hydrated="true"]').first();
    await expect(bookingEngine).toBeVisible({ timeout: 10000 });

    const pkgGroup = bookingEngine.getByRole('radiogroup', { name: /Select City Hourly Package/i });
    await expect(pkgGroup).toBeVisible();
    await expect(pkgGroup.locator('[role="radio"][aria-checked="true"]')).toHaveCount(0);
    await expect(bookingEngine.locator('[data-direct-whatsapp="true"]')).toHaveCount(0);

    await bookingEngine.locator('#local-pickup-input').fill('Adyar, Chennai');
    await pkgGroup.getByRole('radio', { name: /4 Hours/i }).click();
    await bookingEngine.getByRole('button', { name: /View Cabs & Fares/i }).click();

    const resultCard = bookingEngine.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible();
    const vehicleGroup = resultCard.getByRole('radiogroup', { name: /Select vehicle for/i });
    await expect(vehicleGroup.locator('[role="radio"][aria-checked="true"]')).toHaveCount(0);
    await expect(vehicleGroup.getByRole('radio', { name: /Innova/i }).first()).toContainText('₹2,300');

    await vehicleGroup.getByRole('radio', { name: /Ertiga/i }).click();
    await expect(resultCard.locator('[data-direct-whatsapp="true"]')).toContainText(/Confirm Ertiga on WhatsApp/i);
  });
});
