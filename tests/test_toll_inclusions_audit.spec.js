import { test, expect } from '@playwright/test';

test.describe('The 1-Day Toll Invariant Regression & Content Integrity Audit', () => {
  test.beforeEach(async ({ page }) => {
    // Set standard mobile viewport
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('Services Directory (/services/) displays "Tolls Covered on 1-Day Tours" promise card', async ({ page }) => {
    await page.goto('/services/', { waitUntil: 'networkidle' });

    // Promise card heading should be updated
    const promiseHeading = page.locator('h3:has-text("Tolls Covered on 1-Day Tours")');
    await expect(promiseHeading).toBeVisible();

    // Verify old confusing text "All Tolls Covered" does NOT exist
    const oldPromiseHeading = page.locator('h3:has-text("All Tolls Covered")');
    await expect(oldPromiseHeading).toHaveCount(0);

    // Verify explanatory subtext
    const subtext = page.locator('text=1-day tour packages include highway FASTag tolls upfront');
    await expect(subtext.first()).toBeVisible();
  });

  test('Temple Tours Hub (/services/tours/temple-tours/) displays "Tolls Covered on 1-Day Tours"', async ({ page }) => {
    await page.goto('/services/tours/temple-tours/', { waitUntil: 'networkidle' });

    // Promise card heading
    const promiseHeading = page.locator('h3:has-text("Tolls Covered on 1-Day Tours")');
    await expect(promiseHeading).toBeVisible();

    // Verify old "All Tolls Included" promise heading is gone
    const oldPromiseHeading = page.locator('h3:has-text("All Tolls Included")');
    await expect(oldPromiseHeading).toHaveCount(0);
  });

  test('Tirupati (/services/tirupati-package/): 1-Day vehicle cards state Tolls, Bata & Permit Inc., parking at actuals', async ({ page }) => {
    await page.goto('/services/tirupati-package/', { waitUntil: 'networkidle' });

    const oneDayCardSubtext = page.locator('text=Tolls, Bata & Permit Inc.').first();
    await expect(oneDayCardSubtext).toBeVisible();

    const faqSummary = page.locator('summary:has-text("Are highway tolls and Andhra Pradesh border permit included")').first();
    await faqSummary.click();

    await expect(page.locator('#faq').locator('text=NH 716 highway tolls (₹185 for cars)').first()).toBeVisible();
    await expect(page.locator('text=All Highway Tolls & Permits Included')).toHaveCount(0);
  });

  test('Navagraha Tour (/services/navagraha-tour/): Multi-day shows Est. Tolls & Bata Inc., approx. tolls included', async ({ page }) => {
    await page.goto('/services/navagraha-tour/', { waitUntil: 'networkidle' });

    await expect(page.locator('text=2-Day (620 km • Est. Tolls & Bata Inc.)').first()).toBeVisible();

    const faqSummary = page.locator('summary:has-text("What is the total price for the 2-day Kumbakonam Navagraha package")').first();
    await faqSummary.click();

    await expect(page.locator('text=approx. FASTag tolls (~₹520 for cars)').first()).toBeVisible();
    await expect(page.locator('text=All FASTag Tolls Paid by Us')).toHaveCount(0);
    await expect(page.locator('text=toll diff.')).toHaveCount(0);
  });

  test('Sabarimala Tour (/services/sabarimala-trip/): 3-Day trip shows Est. Tolls & Bata Inc., parking extra', async ({ page }) => {
    await page.goto('/services/sabarimala-trip/', { waitUntil: 'networkidle' });

    await expect(page.locator('text=3-Day (1,344 km • Est. Tolls & Bata Inc.)').first()).toBeVisible();

    const faqSummary = page.locator('summary:has-text("Are Kerala interstate road permits and highway tolls included")').first();
    await faqSummary.click();

    await expect(page.locator('text=Kerala Interstate Tourist Road Permit').first()).toBeVisible();
    await expect(page.locator('text=Tolls Pre-Paid')).toHaveCount(0);
  });

  test('Rameswaram Tour (/services/rameswaram-2-days/): 2-Day trip shows Est. Tolls & Bata Inc.', async ({ page }) => {
    await page.goto('/services/rameswaram-2-days/', { waitUntil: 'networkidle' });

    await expect(page.locator('text=2-Day (1,118 km • Est. Tolls & Bata Inc.)').first()).toBeVisible();
    await expect(page.locator('text=All FASTag Tolls Paid by Us')).toHaveCount(0);
  });
});
