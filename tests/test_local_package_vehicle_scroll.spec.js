import { test, expect } from '@playwright/test';

test.describe('Local Package vehicle and hourly package horizontal scrolling', () => {
  test('can scroll and switch vehicles on desktop and mobile', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const bookingEngine = page.locator('[data-hydrated="true"]').first();
    await expect(bookingEngine).toBeVisible();

    const localTab = bookingEngine.getByRole('tab', { name: /Local Package/i });
    await localTab.click();
    await expect(localTab).toHaveAttribute('aria-selected', 'true');

    const vehicleGroup = bookingEngine.getByRole('radiogroup', { name: /Select vehicle for/i });
    await expect(vehicleGroup).toBeVisible();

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
      // Hourly package pills should also scroll horizontally on narrow viewports
      const pkgGroup = bookingEngine.getByRole('radiogroup', { name: /Select City Hourly Package/i });
      const pkgMetrics = await pkgGroup.evaluate((el) => ({
        clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth,
      }));
      expect(pkgMetrics.scrollWidth).toBeGreaterThan(pkgMetrics.clientWidth);

      // Scroll the vehicle selector to the end and verify scrollLeft actually moves
      await vehicleGroup.evaluate((el) => {
        el.scrollTo({ left: el.scrollWidth, behavior: 'instant' });
      });
      const scrolledLeft = await vehicleGroup.evaluate((el) => el.scrollLeft);
      expect(scrolledLeft).toBeGreaterThan(50);
    } else {
      // Desktop: scroll right chevron button should be inside the card and scroll the container
      const scrollRightBtn = bookingEngine.getByRole('button', { name: 'Scroll vehicles right' });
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

    // Select a rightmost vehicle (e.g. Tempo Traveller / Crysta) to verify clicking & swapping works
    const vehicles = vehicleGroup.getByRole('radio');
    const count = await vehicles.count();
    expect(count).toBeGreaterThan(3);

    const lastVehicle = vehicles.nth(count - 1);
    await lastVehicle.scrollIntoViewIfNeeded();
    await lastVehicle.click();
    await expect(lastVehicle).toHaveAttribute('aria-checked', 'true');

    // Swap back to first vehicle (Sedan)
    const firstVehicle = vehicles.first();
    await firstVehicle.scrollIntoViewIfNeeded();
    await firstVehicle.click();
    await expect(firstVehicle).toHaveAttribute('aria-checked', 'true');
    await expect(lastVehicle).toHaveAttribute('aria-checked', 'false');
  });
});
