import { test, expect } from '@playwright/test';

test.describe('BookingEngine Auto-Select Minimum Return Date & User Psychology Prompt', () => {
  test('Rameswaram auto-selects minimum 48h return date, shows helpful prompt, and calculates fare in 1 click', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    const pickupInput = engine.locator('#pickup-datetime-input');
    const returnInput = engine.locator('#return-datetime-input');
    const dropInput = engine.locator('#drop-input');
    const promptBanner = engine.locator('[data-testid="return-date-prompt"]');

    // Lock pickup to a known future date/time at 06:00 AM
    await engine.locator('#pickup-input').fill('Chennai');
    await pickupInput.fill('2026-12-26T06:00');
    await dropInput.fill('Rameswaram');

    // Return date must immediately auto-select 2026-12-28T06:00 (48h = 2 Days), NOT 27 Dec 21:00
    await expect(returnInput).toHaveValue('2026-12-28T06:00');
    await expect(engine.locator('label[for="return-datetime-input"]')).toContainText('2 Days');

    // Calm inline prompt appears right under dates explaining why
    await expect(promptBanner).toBeVisible();
    await expect(promptBanner).toContainText('Return auto-selected: 28 Dec, 06:00 AM');
    await expect(promptBanner).toContainText('1,118 km');
    await expect(promptBanner).toContainText('48 hrs');

    // No scary blocking validation alert
    await expect(engine.locator('#booking-validation-alert')).toHaveCount(0);

    // Dismiss button works cleanly
    await promptBanner.getByRole('button', { name: 'Dismiss return date note' }).click();
    await expect(promptBanner).toHaveCount(0);

    // Clicking View Instant Fare & Book works on the first click with zero blocking
    await engine.locator('#view-fare-btn').click();
    await expect(page.locator('#fare-result-summary-card')).toBeVisible({ timeout: 15000 });
    expect(pageErrors).toEqual([]);
  });

  test('Manually picking an earlier return date auto-selects minimum and explains adjustment', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    const pickupInput = engine.locator('#pickup-datetime-input');
    const returnInput = engine.locator('#return-datetime-input');
    const dropInput = engine.locator('#drop-input');
    const promptBanner = engine.locator('[data-testid="return-date-prompt"]');

    await pickupInput.fill('2026-12-26T06:00');
    await dropInput.fill('Rameswaram');
    await expect(returnInput).toHaveValue('2026-12-28T06:00');

    // User manually attempts an earlier return (27 Dec, 09:00 PM)
    await returnInput.fill('2026-12-27T21:00');

    // Immediately snaps back to earliest valid return and shows reassuring explanation
    await expect(returnInput).toHaveValue('2026-12-28T06:00');
    await expect(promptBanner).toBeVisible();
    await expect(promptBanner).toContainText('Adjusted to earliest return: 28 Dec, 06:00 AM');
  });

  test('Multi-stop Rameswaram + Pondicherry never blocks on View Instant Fare', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    await engine.locator('#pickup-input').fill('Chennai');
    await engine.locator('#pickup-datetime-input').fill('2026-12-26T06:00');
    await engine.locator('#drop-input').fill('Rameswaram');
    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    const stop2Input = engine.locator('input[id^="extra-stop-"]').first();
    await stop2Input.fill('Pondicherry');

    // Wait briefly for route resolution / auto-sync
    await page.waitForTimeout(800);

    const returnVal = await engine.locator('#return-datetime-input').inputValue();
    expect(returnVal >= '2026-12-28T06:00').toBe(true);
    await expect(engine.locator('[data-testid="return-date-prompt"]')).toBeVisible();
    await expect(engine.locator('#booking-validation-alert')).toHaveCount(0);

    await engine.locator('#view-fare-btn').click();
    await expect(page.locator('#fare-result-summary-card')).toBeVisible({ timeout: 15000 });
  });

  test('Switching from Rameswaram back to Pondicherry restores 1-day smart default when return was not manually edited', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    await engine.locator('#pickup-input').fill('Chennai');
    await engine.locator('#pickup-datetime-input').fill('2026-12-26T06:00');
    await engine.locator('#drop-input').fill('Rameswaram');
    await expect(engine.locator('#return-datetime-input')).toHaveValue('2026-12-28T06:00');

    // Switch destination to Pondicherry via Popular chip
    await engine.locator('[data-testid="popular-chips-row"]').getByRole('button', { name: 'Pondicherry' }).click();
    await expect(engine.locator('#return-datetime-input')).toHaveValue('2026-12-26T21:00');
    await expect(engine.locator('label[for="return-datetime-input"]')).toContainText('1 Day');
    await expect(engine.locator('[data-testid="return-date-prompt"]')).toHaveCount(0);
  });

  test('Vadapalani stop never falsely matches Palani: Vadapalani -> Thiruttani -> Mahabalipuram stays 1 Day', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    const pickupInput = engine.locator('#pickup-datetime-input');
    const returnInput = engine.locator('#return-datetime-input');
    const dropInput = engine.locator('#drop-input');

    await engine.locator('#pickup-input').fill('Keelkattalai, Chennai');
    await pickupInput.fill('2026-12-26T05:00');
    await dropInput.fill('Vadapalani, Chennai');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(0).fill('Thiruttani');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(1).fill('Mahabalipuram');

    // Wait briefly for route resolution / auto-sync
    await page.waitForTimeout(800);

    // Must allow same-day 1 Day return (26 Dec 09:00 PM) and NOT clamp to 27 Dec 05:00 PM (Palani 36h)
    await returnInput.fill('2026-12-26T21:00');
    await expect(returnInput).toHaveValue('2026-12-26T21:00');
    await expect(engine.locator('label[for="return-datetime-input"]')).toContainText('1 Day');
    await expect(engine.locator('[data-testid="return-date-prompt"]')).toHaveCount(0);
    await expect(engine.locator('#booking-validation-alert')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test('4-stop temple circuit (Srikalahasti -> Tirupati -> Thiruttani -> Kanchipuram) auto-adjusts impossible 15h return to earliest feasible time with driving + stops math', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const engine = page.locator('#fare-calculator[data-hydrated="true"]');
    await engine.waitFor({ state: 'visible', timeout: 10000 });

    const pickupInput = engine.locator('#pickup-datetime-input');
    const returnInput = engine.locator('#return-datetime-input');
    const promptBanner = engine.locator('[data-testid="return-date-prompt"]');

    await engine.locator('#pickup-input').fill('Chennai International Airport, Meenambakkam');
    await pickupInput.fill('2026-12-28T06:00');
    await engine.locator('#drop-input').fill('Srikalahasti');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(0).fill('Tirupati');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(1).fill('Thiruttani');

    await engine.locator('[data-testid="add-stop-ghost-row"]').click();
    await engine.locator('input[id^="extra-stop-"]').nth(2).fill('Kanchipuram');

    // Wait for multi-stop Google Routes resolution + auto-sync past 28 Dec 09:00 PM
    await expect(async () => {
      const val = await returnInput.inputValue();
      expect(val > '2026-12-28T21:00').toBe(true);
    }).toPass({ timeout: 12000 });

    await expect(promptBanner).toBeVisible();
    await expect(promptBanner).toContainText('driving +');
    await expect(promptBanner).toContainText('4 stops');
    await expect(engine.locator('#booking-validation-alert')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });
});
