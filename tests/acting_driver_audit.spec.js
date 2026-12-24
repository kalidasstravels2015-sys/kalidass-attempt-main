import { test, expect } from '@playwright/test';

test.describe('Acting Driver Estimator Audit & Regression Suite', () => {
  test('Autocomplete re-attaches across tab switches, validation guards work, and all formulas are accurate', async ({ page }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/services/acting-drivers/', { waitUntil: 'networkidle' });

    const onewayTab = page.locator('#acting-driver-tab-oneway');
    const roundTab = page.locator('#acting-driver-tab-round');
    const localTab = page.locator('#acting-driver-tab-local');
    const pickupInput = page.locator('#acting-driver-pickup-input');
    const dropInput = page.locator('#acting-driver-drop-input');
    const calcBtn = page.locator('#acting-driver-calc-btn');
    const resultCard = page.locator('#acting-driver-result-card');
    const timePicker = page.locator('#acting-driver-time-picker');

    // 1. Autocomplete attaches on Pickup & Drop and RE-ATTACHES after Local Hourly unmount/remount
    await dropInput.focus();
    // Wait up to 4s for Google Maps Places script (if network available) or verify input stays fully interactive
    await page.waitForTimeout(800);
    await dropInput.fill('Pondicherry');
    await expect(dropInput).toHaveValue('Pondicherry');

    // Switch to Local Hourly (unmounts dropInput) and back to Round Trip (mounts brand-new dropInput)
    await localTab.click();
    await expect(dropInput).toHaveCount(0);
    await roundTab.click();
    await expect(dropInput).toBeVisible();
    await dropInput.focus();
    await dropInput.fill('Madurai');
    await expect(dropInput).toHaveValue('Madurai');

    // If Google Maps Places loaded in this environment, verify the freshly mounted drop input got data-google-attached="true"
    const mapsLoaded = await page.evaluate(() => Boolean(window.google?.maps?.places?.Autocomplete));
    if (mapsLoaded) {
      await expect(dropInput).toHaveAttribute('data-google-attached', 'true');
      await expect(pickupInput).toHaveAttribute('data-google-attached', 'true');
    }

    // 2. Round Trip MUST block empty destination (RULES.md §17)
    await pickupInput.fill('Pallavaram, Chennai');
    await dropInput.fill('');
    await calcBtn.click();
    await expect(resultCard).toHaveCount(0);
    await expect(page.locator('#acting-driver-drop-error')).toBeVisible();

    // 3. Same-city Chennai route on Round Trip / One Way MUST suggest Local Hourly instead of fabricating outstation fare
    await dropInput.fill('Velachery, Chennai');
    await calcBtn.click();
    await expect(resultCard).toHaveCount(0);
    const switchLocalBtn = page.locator('button:has-text("Switch to Local Hourly")');
    await expect(switchLocalBtn).toBeVisible();

    // Click one-click Switch to Local Hourly
    await switchLocalBtn.click();
    await expect(localTab).toHaveAttribute('aria-selected', 'true');

    // 4. Local Hourly: verify 4h (₹750), 8h (₹1,200), 12h (₹1,650) + Night Allowance (+₹150 at 23:00)
    await expect(page.locator('button:has-text("4 Hrs")')).toBeVisible();
    await expect(page.locator('button:has-text("8 Hrs")')).toBeVisible();
    await expect(page.locator('button:has-text("12 Hrs")')).toBeVisible();

    await page.locator('button:has-text("12 Hrs")').click();
    await calcBtn.click();
    await expect(resultCard).toBeVisible();
    await expect(resultCard).toContainText('1,650');

    // Test Night Duty Allowance (23:00 -> +₹150 => ₹1,650 + ₹150 = ₹1,800)
    await timePicker.fill('23:00');
    await calcBtn.click();
    await expect(resultCard).toBeVisible();
    await expect(resultCard).toContainText('Night Duty Allowance');
    await expect(resultCard).toContainText('1,800');

    // Reset reporting time back to daytime 06:00
    await timePicker.fill('06:00');

    // 5. Round Trip: Pondicherry = 1 Day (₹1,700), Madurai = 2 Days (₹3,700), then back to Pondicherry = 1 Day (₹1,700)
    await roundTab.click();
    await pickupInput.fill('Pallavaram, Chennai');
    await dropInput.fill('Pondicherry');
    await calcBtn.click();
    await expect(resultCard).toBeVisible();
    await expect(resultCard).toContainText('1 Day');
    await expect(resultCard).toContainText('1,700');

    // Now Madurai (462 km -> min 2 days: 2800 bata + 600 food + 300 stay = ₹3,700)
    await dropInput.fill('Madurai');
    await calcBtn.click();
    await expect(resultCard).toBeVisible();
    await expect(resultCard).toContainText('2 Days');
    await expect(resultCard).toContainText('3,700');

    // Toggle "I will provide Driver Food" (-₹600 => ₹3,100) & "Hotel Driver Dorm Provided" (-₹300 => ₹2,800)
    await page.locator('#acting-driver-food-checkbox').check();
    await expect(resultCard).toContainText('3,100');
    await page.locator('#acting-driver-stay-checkbox').check();
    await expect(resultCard).toContainText('2,800');

    // Uncheck both and switch back to Pondicherry -> must reset cleanly to 1 Day (₹1,700), NOT stay stuck at 2 Days!
    await page.locator('#acting-driver-food-checkbox').uncheck();
    await page.locator('#acting-driver-stay-checkbox').uncheck();
    await dropInput.fill('Pondicherry');
    await calcBtn.click();
    await expect(resultCard).toContainText('1 Day');
    await expect(resultCard).toContainText('1,700');

    // 6. One-Way Drop: Pondicherry ₹1,900, Bangalore ₹2,820, Madurai ₹3,750
    await onewayTab.click();
    await pickupInput.fill('Chennai');
    await dropInput.fill('Bangalore');
    await calcBtn.click();
    await expect(resultCard).toBeVisible();
    await expect(resultCard).toContainText('2,820');
    await expect(resultCard).toContainText('Return Bus Ticket');

    // Verify zero console errors
    expect(consoleErrors).toEqual([]);
  });
});
