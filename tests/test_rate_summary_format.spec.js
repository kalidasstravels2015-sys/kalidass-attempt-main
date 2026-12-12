import { test, expect } from '@playwright/test';

test.describe('BookingEngine Rate Summary daily minimum format', () => {
  test('shows Min 250 km/day on vehicle card, clean 1-line Base Fare in receipt, and Sample A in WhatsApp quote', async ({ page }) => {
    await page.goto('/services/outstation-cabs/', { waitUntil: 'networkidle' });

    const pickupInput = page.locator('#pickup-input');
    if (await pickupInput.isVisible()) {
      await pickupInput.fill('Sholinganallur, Chennai');
    }

    const dropInput = page.locator('#drop-input');
    await expect(dropInput).toBeVisible();
    await dropInput.fill('Yelagiri Hills');
    await dropInput.blur();

    const pickupDate = page.locator('#pickup-datetime-input');
    const returnDate = page.locator('#return-datetime-input');
    await pickupDate.fill('2026-12-16T07:00');
    await returnDate.fill('2026-12-18T19:00');

    const calcBtn = page.getByRole('button', { name: /View Instant Fare/i }).first();
    await calcBtn.click();

    const resultCard = page.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible();

    // Verify vehicle cards show combined capacity + daily km rule
    const sedanCard = resultCard.locator('button:has-text("Sedan")').first();
    await expect(sedanCard).toContainText('4 Seats • 2 Bags');
    await expect(sedanCard).toContainText('Min 250 km/day');

    const tempoCard = resultCard.locator('button:has-text("Tempo")').first();
    await expect(tempoCard).toContainText('12 Seats • 10 Bags');
    await expect(tempoCard).toContainText('Min 300 km/day');

    // Switch to Ertiga
    const ertigaBtn = resultCard.locator('button:has-text("Ertiga")').first();
    await ertigaBtn.click();
    await expect(ertigaBtn).toContainText('6 Seats • 3 Bags');
    await expect(ertigaBtn).toContainText('Min 250 km/day');

    // Check clean 1-line Base Fare in on-screen Bill Receipt (no stacked 2-line clutter)
    await expect(resultCard).toContainText('Base Fare (750 km × ₹17/km)');
    await expect(resultCard).not.toContainText('250 km/day × 3 days = 750 km included');
    await expect(resultCard).toContainText('If total usage exceeds 750 km');
    await expect(resultCard).toContainText('Extra km: ₹17/km');

    // Check WhatsApp CTA payload still keeps Sample A's 2-line explanation
    const waLink = resultCard.locator('a[data-direct-whatsapp="true"]').first();
    const href = await waLink.getAttribute('href');
    expect(href).toBeTruthy();

    const waText = new URL(href).searchParams.get('text') || '';
    expect(waText).toContain('*Rate Summary*');
    expect(waText).toContain('• 250 km/day × 3 days = 750 km included');
    expect(waText).toContain('• Base Fare: 750 km × ₹17/km = ₹12,750');
    expect(waText).toContain('If total usage exceeds 750 km:');
    expect(waText).toContain('• Extra km: ₹17/km');
  });

  test('shows min (Est. trip: ...) in WhatsApp quote when route distance exceeds daily minimum', async ({ page }) => {
    await page.goto('/services/outstation-cabs/', { waitUntil: 'networkidle' });

    const dropInput = page.locator('#drop-input');
    await expect(dropInput).toBeVisible();
    await dropInput.fill('Rameswaram');
    await dropInput.blur();

    const pickupDate = page.locator('#pickup-datetime-input');
    const returnDate = page.locator('#return-datetime-input');
    await pickupDate.fill('2026-12-16T07:00');
    await returnDate.fill('2026-12-18T19:00');

    const calcBtn = page.getByRole('button', { name: /View Instant Fare/i }).first();
    await calcBtn.click();

    const resultCard = page.locator('#fare-result-summary-card');
    await expect(resultCard).toBeVisible();

    const waLink = resultCard.locator('a[data-direct-whatsapp="true"]').first();
    const href = await waLink.getAttribute('href');
    const waText = new URL(href).searchParams.get('text') || '';

    expect(waText).toMatch(/• 250 km\/day × 3 days = 750 km min \(Est\. trip: [\d,]+ km\)/);
    expect(waText).toMatch(/• Base Fare: [\d,]+ km × ₹\d+\/km = ₹[\d,]+/);
    expect(waText).not.toContain('• Minimum ');
  });
});
