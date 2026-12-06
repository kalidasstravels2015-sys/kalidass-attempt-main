import { test, expect } from '@playwright/test';

const TINY_QR_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('1-Minute Customer Trip Close & Driver Self-Close Link', () => {
  test('Admin dispatch removes commission, separates customer vs office fuel advance, and closes customer in 1 minute', async ({
    page
  }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const sampleTrip = {
      id: 'KT/05DEC/01',
      customerName: 'Mr. Ram',
      phone: '9840099887',
      vehicle: 'Swift Dzire',
      vehicleNumber: 'TN 09 AB 1234',
      driverName: 'Hari Ko',
      driverPhone: '9840011223',
      pickupDate: '2026-12-06',
      pickupTime: '06:00 AM',
      pickupLocation: 'Velachery',
      dropLocation: 'Pondicherry',
      route: 'Velachery -> Pondicherry',
      agreedRate: 2185,
      advance: 500,
      balance: 1685,
      manifestStatus: 'On Trip',
      notes: ''
    };

    const savedPayloads = [];
    await page.route('**/api/admin/dispatch**', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            configured: true,
            trips: [sampleTrip],
            drivers: [
              {
                id: 'DRV-1',
                name: 'Hari Ko',
                phone: '9840011223',
                vehicle: 'Swift Dzire',
                category: 'Sedan',
                plate: 'TN 09 AB 1234'
              }
            ],
            settings: { officeQrUrl: TINY_QR_PNG }
          })
        });
      } else {
        const body = JSON.parse(req.postData() || '{}');
        savedPayloads.push(body);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true })
        });
      }
    });

    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto('/admin/');

    // Unlock admin desk with PIN 2015 (wait for hydration & click Unlock button)
    await page.waitForLoadState('networkidle');
    await page.locator('input[type="password"]').fill('2015');
    const unlockBtn = page.getByRole('button', { name: 'Unlock Dispatch' });
    if (await unlockBtn.isVisible().catch(() => false)) {
      await unlockBtn.click();
    }
    await expect(page.getByText('Kalidass Dispatch')).toBeVisible();

    // Card appears in 3. On Trip with zero Commission strings
    await expect(page.getByText('Mr. Ram')).toBeVisible();
    await expect(page.getByText(/Comm:|Commission/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Send Close Link/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Close Trip \(1 Min\)/i })).toBeVisible();

    // Open Assign / Change Driver modal -> verify Office Fuel Adv replaces Comm %
    await page.getByTitle('Change Driver').click();
    await expect(page.getByLabel(/Office Fuel Adv/i)).toBeVisible();
    await expect(page.getByText(/Comm %/i)).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel' }).click();

    // Open 1-Minute Close Customer Trip native <dialog>
    await page.getByRole('button', { name: /Close Trip \(1 Min\)/i }).click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Close Customer Trip' })).toBeVisible();
    await expect(dialog.getByText(/Comm %|Or Flat/i)).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Send Close Link \(WA\)/i })).toBeVisible();

    // Fill 3-box extras + Customer Paid Fuel + Office Fuel Advance
    await dialog.getByLabel(/Toll \(₹\)/i).fill('150');
    await dialog.getByLabel(/Parking \(₹\)/i).fill('100');
    await dialog.getByLabel(/Other \/ Km \(₹\)/i).fill('50');
    await dialog.getByLabel(/Customer Paid Driver/i).fill('500');

    // Customer Balance = 2185 + 300 - 500 (booking adv) - 500 (customer fuel) = 1,485
    await expect(dialog.getByText('₹1,485')).toBeVisible();

    // Adding Office Fuel Advance = 1000 MUST NOT change customer balance (stays ₹1,485),
    // while internal driver total cash becomes 1485 + 500 + 1000 = ₹2,985
    await dialog.getByLabel(/Office Fuel Advance Given to Driver/i).fill('1000');
    await expect(dialog.getByText('₹1,485')).toBeVisible();
    await expect(dialog.getByText(/Driver total cash: ₹2,985/i)).toBeVisible();

    // Submit closing
    await dialog.getByRole('button', { name: /Close Customer Trip/i }).click();
    await expect(dialog).toHaveCount(0);

    // Verify completed card state & offline driver toggle
    await expect(page.getByText('₹2,485')).toBeVisible();
    await expect(page.getByText('Total Cash w/ Driver:')).toBeVisible();
    await expect(page.getByText('₹2,985')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Driver Pending' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Bill & Review/i })).toBeVisible();

    await page.getByRole('button', { name: 'Driver Pending' }).click();
    await expect(page.getByRole('button', { name: /Driver Settled/i })).toBeVisible();

    expect(savedPayloads.length).toBeGreaterThan(0);
    expect(consoleErrors).toEqual([]);
  });

  test('Driver Self-Close Link calculates bill, shows Office QR dialog without raw UPI text, and locks on submit', async ({
    page
  }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    let serverTrip = {
      id: 'KT/05DEC/01',
      customerName: 'Mr. Ram',
      vehicle: 'Swift Dzire',
      vehicleNumber: 'TN 09 AB 1234',
      driverName: 'Hari Ko',
      pickupDate: '2026-12-06',
      pickupTime: '06:00 AM',
      pickupLocation: 'Velachery',
      dropLocation: 'Pondicherry',
      route: 'Velachery -> Pondicherry',
      agreedRate: 2185,
      advance: 500,
      tollCharges: 0,
      parkingCharges: 0,
      otherExtras: 0,
      extraCharges: 0,
      extraChargesNote: '',
      customerFuelAdvance: 0,
      paymentCollector: 'Driver',
      finalCollected: 0,
      manifestStatus: 'On Trip',
      closedBy: '',
      driverCloseLocked: false,
      driverSubmittedAt: '',
      completedAt: '',
      officeQrUrl: TINY_QR_PNG
    };

    let submittedBody = null;
    await page.route('**/api/driver-close**', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, trip: serverTrip })
        });
      } else {
        submittedBody = JSON.parse(req.postData() || '{}');
        serverTrip = {
          ...serverTrip,
          tollCharges: submittedBody.tollCharges,
          parkingCharges: submittedBody.parkingCharges,
          otherExtras: submittedBody.otherExtras,
          extraCharges:
            submittedBody.tollCharges + submittedBody.parkingCharges + submittedBody.otherExtras,
          customerFuelAdvance: submittedBody.customerFuelAdvance,
          extraChargesNote: submittedBody.extraChargesNote,
          paymentCollector: submittedBody.paymentCollector,
          manifestStatus: 'Completed',
          closedBy: 'driver',
          driverCloseLocked: true,
          driverSubmittedAt: new Date().toISOString()
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, trip: serverTrip })
        });
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/trip-close/?id=KT%2F05DEC%2F01&k=TESTTOKEN123');

    await expect(page.getByRole('heading', { name: 'Mr. Ram' })).toBeVisible();
    // Internal fields must never appear on driver link
    await expect(page.getByText(/Office Fuel|Commission/i)).toHaveCount(0);

    // Fill extras + customer mid-trip fuel
    await page.getByLabel(/Toll \(₹\)/i).fill('200');
    await page.getByLabel(/Parking \(₹\)/i).fill('100');
    await page.getByLabel(/Customer Paid Fuel \/ Cash/i).fill('500');
    await page.getByLabel(/Note \(Optional\)/i).fill('ECR toll + temple parking');

    // Live balance = 2185 + 300 - 500 - 500 = ₹1,485
    await expect(page.getByText('₹1,485').first()).toBeVisible();

    // Open Office QR native <dialog>
    await page.getByRole('button', { name: /Show Kalidass Office QR/i }).click();
    const qrDialog = page.locator('dialog[open]');
    await expect(qrDialog).toBeVisible();
    await expect(qrDialog.locator('img[alt*="QR"]')).toBeVisible();
    const qrText = await qrDialog.innerText();
    expect(qrText).not.toContain('@'); // Zero raw UPI IDs

    await qrDialog.getByRole('button', { name: /Customer Paid via Office QR/i }).click();
    await expect(qrDialog).toHaveCount(0);
    await expect(page.locator('#pay-office')).toBeChecked();

    // Submit & verify locked view
    await page.getByRole('button', { name: /Close Trip & Confirm Payment \(₹1,485\)/i }).click();

    expect(submittedBody).toMatchObject({
      id: 'KT/05DEC/01',
      k: 'TESTTOKEN123',
      tollCharges: 200,
      parkingCharges: 100,
      otherExtras: 0,
      customerFuelAdvance: 500,
      extraChargesNote: 'ECR toll + temple parking',
      paymentCollector: 'Office'
    });

    await expect(page.getByRole('heading', { name: /Trip Closed & Locked/i })).toBeVisible();
    await expect(page.getByText(/Balance Collected \(Office QR\)/i)).toBeVisible();
    await expect(page.locator('main input')).toHaveCount(0);

    // Reloading the link stays locked
    await page.reload();
    await expect(page.getByRole('heading', { name: /Trip Closed & Locked/i })).toBeVisible();
    await expect(page.locator('main input')).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });
});
