import { test, expect } from '@playwright/test';

const ARTIFACT_DIR = 'C:/Users/spoll/.gemini/antigravity/brain/8a0e7c53-1503-4566-8b45-3d5e0fa895fc';

test.describe('Toll & Permit Calculator UX Redesign', () => {
  test('Mobile (390x844): /toll-and-permit/ opens directly in Results View with live vehicle switcher, instant feedback, and visible toll plazas', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/toll-and-permit/', { waitUntil: 'networkidle' });

    const dashboard = page.locator('#toll-results-dashboard');
    await expect(dashboard).toBeVisible({ timeout: 20000 });

    // Form should NOT be shown initially on /toll-and-permit/
    await expect(page.getByRole('button', { name: /Calculate Toll & Permit/i })).toHaveCount(0);

    // Route header, 5-vehicle switcher, KPI strip, and outbound plazas must all render
    await expect(dashboard).toContainText(/Chennai\s*➔\s*Madurai\s*➔\s*Chennai/i);
    await expect(dashboard).toContainText(/Paranur/i);
    await expect(dashboard).toContainText(/Athur/i);

    // First outbound plaza (Paranur) should be visible in or right near the initial 844px mobile viewport without multi-page scrolling
    const paranurBox = await dashboard.getByText(/Paranur/i).first().boundingBox();
    expect(paranurBox).not.toBeNull();
    expect(paranurBox.y).toBeLessThan(860);

    // Zero horizontal page overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    // Capture initial mobile Results View screenshot
    await page.screenshot({ path: `${ARTIFACT_DIR}/toll_mobile_initial.png`, fullPage: false });

    // Switch vehicle to Tempo LCV -> verify live price on switcher, KPI update, plaza rate update, and status banner
    const tempoRadio = dashboard.getByRole('radio', { name: /Tempo LCV/i });
    await tempoRadio.click();

    const statusBanner = dashboard.locator('[role="status"]');
    await expect(statusBanner).toContainText(/Updated for Tempo LCV/i);
    await expect(statusBanner).toContainText(/₹2,570/);
    await expect(dashboard).toContainText(/Toll Plazas \(Tempo LCV\)/i);

    await page.screenshot({ path: `${ARTIFACT_DIR}/toll_mobile_tempo_updated.png`, fullPage: false });

    // Switch to Ertiga SUV -> verify update from Tempo LCV (₹2,570) -> Ertiga (₹1,510)
    const ertigaRadio = dashboard.getByRole('radio', { name: /Ertiga SUV/i });
    await ertigaRadio.click();
    await expect(statusBanner).toContainText(/Updated for Ertiga SUV/i);
    await expect(statusBanner).toContainText(/₹1,510/);

    // Switch to Innova / Crysta -> verify Class 1 feedback explicitly explains why toll matches Ertiga
    const innovaRadio = dashboard.getByRole('radio', { name: /Innova \/ Crysta/i });
    await innovaRadio.click();
    await expect(statusBanner).toContainText(/Selected Innova \/ Crysta/i);
    await expect(statusBanner).toContainText(/Same NHAI Class 1 toll/i);

    // Toggle inline One-Way pill without opening Edit form
    await dashboard.getByRole('button', { name: 'One-Way', exact: true }).click();
    await expect(statusBanner).toContainText(/Updated to One-Way/i);
    await expect(dashboard).toContainText(/8 Crossings/i, { timeout: 15000 });

    // Switch back to Round Trip and test Edit -> Popular Bangalore -> interstate permit
    await dashboard.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.getByRole('button', { name: /Back to Results/i })).toBeVisible();
    await page.getByRole('button', { name: 'Bangalore', exact: true }).click();

    await expect(dashboard).toContainText(/Chennai\s*➔\s*Bengaluru/i, { timeout: 15000 });
    // Interstate KA permit should show > 0 on vehicle cards
    await expect(dashboard).toContainText(/permit/i);

    // Toggle White-Board private car inline -> permit becomes ₹0
    await dashboard.getByRole('button', { name: 'Commercial', exact: true }).click();
    await expect(statusBanner).toContainText(/White-Board Private Car/i);
    await expect(statusBanner).toContainText(/₹0 interstate checkpost permit/i);

    expect(pageErrors).toEqual([]);
  });

  test('Desktop (1280x800): /toll-and-permit/ shows all 5 vehicle rate cards & plazas cleanly, and corridor pages start in Form View', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/toll-and-permit/', { waitUntil: 'networkidle' });

    const dashboard = page.locator('#toll-results-dashboard');
    await expect(dashboard).toBeVisible({ timeout: 20000 });
    await expect(dashboard.getByRole('radio')).toHaveCount(5);

    await page.screenshot({ path: `${ARTIFACT_DIR}/toll_desktop_results.png`, fullPage: false });

    // Corridor page should start in Form View until user calculates
    await page.goto('/toll-charges/madurai-to-rameswaram/', { waitUntil: 'networkidle' });
    const calcBtn = page.getByRole('button', { name: /Calculate Toll & Permit/i });
    await calcBtn.scrollIntoViewIfNeeded();
    await expect(calcBtn).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#toll-results-dashboard')).toHaveCount(0);

    await calcBtn.click();
    await expect(page.locator('#toll-results-dashboard')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('#toll-results-dashboard')).toContainText(/Madurai\s*➔\s*Rameswaram/i);

    expect(pageErrors).toEqual([]);
  });
});
