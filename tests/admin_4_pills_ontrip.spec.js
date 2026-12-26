import { test, expect } from '@playwright/test';

const SCRATCH_DIR = 'C:/Users/spoll/.gemini/antigravity/brain/16970dfc-b937-48c1-9fe4-42d75c246f90/scratch';

function buildSeedScript({ theme = 'light' } = {}) {
  return (opts) => {
    localStorage.setItem('kt_admin_theme', opts.theme);
    localStorage.setItem('kt_admin_pin_verified_until', String(Date.now() + 86400000));

    // Compute today & yesterday in IST (UTC+05:30)
    const now = new Date();
    const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const todayIso = `${istNow.getUTCFullYear()}-${pad(istNow.getUTCMonth() + 1)}-${pad(istNow.getUTCDate())}`;
    const tomorrowDate = new Date(istNow.getTime() + 86400000);
    const tomorrowIso = `${tomorrowDate.getUTCFullYear()}-${pad(tomorrowDate.getUTCMonth() + 1)}-${pad(tomorrowDate.getUTCDate())}`;
    const yesterdayDate = new Date(istNow.getTime() - 86400000);
    const yesterdayIso = `${yesterdayDate.getUTCFullYear()}-${pad(yesterdayDate.getUTCMonth() + 1)}-${pad(yesterdayDate.getUTCDate())}`;
    const createdBefore = `${yesterdayIso}T10:00:00+05:30`;

    // Guaranteed past pickup (1 hour ago IST) and future pickup (tomorrow 10:00 AM IST)
    const oneHourAgoIst = new Date(istNow.getTime() - 60 * 60 * 1000);
    const pastDateIso = `${oneHourAgoIst.getUTCFullYear()}-${pad(oneHourAgoIst.getUTCMonth() + 1)}-${pad(oneHourAgoIst.getUTCDate())}`;
    const pastTime24 = `${pad(oneHourAgoIst.getUTCHours())}:${pad(oneHourAgoIst.getUTCMinutes())}`;

    localStorage.setItem('kt_admin_offline_trips_backup_v2', JSON.stringify([
      {
        id: 'KT/26DEC/01',
        customerName: 'Priya Subramanian',
        phone: '9840098765',
        vehicle: 'Innova Crysta',
        route: 'Medavakkam → Tirupati',
        pickupDate: tomorrowIso,
        pickupTime: '06:00 AM',
        agreedRate: 7500,
        advance: 0,
        manifestStatus: 'Quotation',
        createdAt: createdBefore,
        updatedAt: createdBefore
      },
      {
        id: 'KT/26DEC/02',
        customerName: 'Suresh Menon',
        phone: '9840011122',
        vehicle: 'Swift Dzire',
        route: 'Chennai Airport → Vellore',
        pickupDate: tomorrowIso,
        pickupTime: '08:00 AM',
        agreedRate: 4200,
        advance: 500,
        manifestStatus: 'Confirmed',
        createdAt: createdBefore,
        updatedAt: createdBefore
      },
      {
        id: 'KT/26DEC/03',
        customerName: 'Dr. Pranoy Mathews',
        phone: '9840033344',
        vehicle: 'Swift Dzire',
        route: 'Local Package (5 Hr / 50 km)',
        pickupDate: tomorrowIso,
        pickupTime: '10:00 AM',
        agreedRate: 2600,
        advance: 500,
        driverName: 'Vinoth',
        driverPhone: '9840055566',
        vehicleNumber: 'TN 09 DF 9308',
        manifestStatus: 'Confirmed',
        createdAt: createdBefore,
        updatedAt: createdBefore
      },
      {
        id: 'KT/26DEC/04',
        customerName: 'Mr Vincent Manoj',
        phone: '9840077788',
        vehicle: 'Innova Crysta',
        route: 'Madurai → Vellore → Porur, Chennai',
        pickupDate: pastDateIso,
        pickupTime: pastTime24,
        agreedRate: 24888,
        advance: 500,
        driverName: 'Manikandan',
        driverPhone: '9840099900',
        vehicleNumber: 'TN 09 DQ 7988',
        manifestStatus: 'Confirmed', // MUST auto-move to On Trip!
        createdAt: createdBefore,
        updatedAt: createdBefore
      },
      {
        id: 'KT/26DEC/05',
        customerName: 'Arun Prasad',
        phone: '9840044455',
        vehicle: 'Swift Dzire',
        route: 'Vadapalani → Tiruttani → Mahabalipuram',
        pickupDate: todayIso,
        pickupTime: '06:00 AM',
        agreedRate: 4294,
        advance: 500,
        driverName: 'Hari Ko',
        driverPhone: '9597705482',
        vehicleNumber: 'TN 14 AM 6796',
        manifestStatus: 'On Trip',
        createdAt: createdBefore,
        updatedAt: createdBefore
      },
      {
        id: 'KT/25DEC/09',
        customerName: 'Lakshmi Narayanan',
        phone: '9840066677',
        vehicle: 'Maruti Ertiga',
        route: 'Adyar → Pondicherry',
        pickupDate: yesterdayIso,
        pickupTime: '07:00 AM',
        agreedRate: 5400,
        advance: 500,
        driverName: 'Loganathan',
        driverPhone: '9840012121',
        vehicleNumber: 'TN 06 Q 9389',
        manifestStatus: 'Completed',
        createdAt: createdBefore,
        updatedAt: createdBefore
      }
    ]));
  };
}

test.describe('Admin 4-Pill / 4-Column Operations Board with Auto On Trip', () => {
  test('Mobile 390px & 360px — 4 pills fit cleanly, past-pickup trip auto-moves to On Trip, and Start trip moves card live', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.route('**/api/admin/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, trips: [], drivers: [] }) })
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(buildSeedScript(), { theme: 'light' });
    await page.goto('/admin/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // 1. Exactly 4 tabs in the mobile segmented bar
    const tablist = page.getByRole('tablist', { name: 'Trip stages' });
    await expect(tablist).toBeVisible();
    const tabs = tablist.getByRole('tab');
    await expect(tabs).toHaveCount(4);

    // Verify exact counts after auto-move: Action (2), Assigned (1), On Trip (2), Closed (1)
    await expect(tabs.nth(0)).toContainText('Action');
    await expect(tabs.nth(0)).toContainText('2');
    await expect(tabs.nth(1)).toContainText('Assigned');
    await expect(tabs.nth(1)).toContainText('1');
    await expect(tabs.nth(2)).toContainText('On Trip');
    await expect(tabs.nth(2)).toContainText('2');
    await expect(tabs.nth(3)).toContainText('Closed');
    await expect(tabs.nth(3)).toContainText('1');

    // Verify all 4 pills fit cleanly on one row with zero horizontal overflow at 390px
    const metrics390 = await tablist.evaluate((el) => {
      const children = Array.from(el.querySelectorAll('[role="tab"]'));
      return {
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        heights: children.map((c) => Math.round(c.getBoundingClientRect().height)),
        tops: children.map((c) => Math.round(c.getBoundingClientRect().top))
      };
    });
    expect(metrics390.scrollWidth).toBeLessThanOrEqual(metrics390.clientWidth + 1);
    expect(new Set(metrics390.tops).size).toBe(1);
    for (const h of metrics390.heights) {
      expect(h).toBeGreaterThanOrEqual(48);
      expect(h).toBeLessThanOrEqual(56);
    }

    // 2. Tap On Trip pill -> verify BOTH auto-moved Mr Vincent Manoj & Arun Prasad appear here
    await expect(page.getByRole('status')).toContainText('Auto-moved #KT/26DEC/04 (Mr Vincent Manoj) to On Trip!');
    await tabs.nth(2).click();
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Mr Vincent Manoj', level: 4 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Arun Prasad', level: 4 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dr. Pranoy Mathews', level: 4 })).toBeHidden();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SCRATCH_DIR}/mobile-390-ontrip-light.png` });

    // Confirm localStorage persisted the auto-moved status
    const storedVincent = await page.evaluate(() => {
      const list = JSON.parse(localStorage.getItem('kt_admin_offline_trips_backup_v2') || '[]');
      return list.find((t) => t.id === 'KT/26DEC/04');
    });
    expect(storedVincent.manifestStatus).toBe('On Trip');
    expect(storedVincent.closeToken).toBeTruthy();

    // 3. Tap Assigned pill -> verify only Dr. Pranoy Mathews is there, then click Start trip
    await tabs.nth(1).click();
    await expect(page.getByRole('heading', { name: 'Dr. Pranoy Mathews', level: 4 })).toBeVisible();
    await page.screenshot({ path: `${SCRATCH_DIR}/mobile-390-assigned-light.png` });

    await page.getByRole('button', { name: 'Start trip' }).click();
    await expect(tabs.nth(1)).toContainText('0');
    await expect(tabs.nth(2)).toContainText('3');

    // Switch to On Trip via keyboard ArrowRight
    await tabs.nth(1).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Dr. Pranoy Mathews', level: 4 })).toBeVisible();

    // 4. Verify narrow 360px phone layout fits cleanly without wrapping
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(200);
    const metrics360 = await tablist.evaluate((el) => {
      const children = Array.from(el.querySelectorAll('[role="tab"]'));
      return {
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        tops: children.map((c) => Math.round(c.getBoundingClientRect().top))
      };
    });
    expect(new Set(metrics360.tops).size).toBe(1);
    expect(metrics360.scrollWidth).toBeLessThanOrEqual(metrics360.clientWidth + 2);
    await page.screenshot({ path: `${SCRATCH_DIR}/mobile-360-ontrip-light.png` });

    expect(errors).toEqual([]);
  });

  test('Desktop 1440px & Dark Mode — all 4 columns sit side-by-side cleanly', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.route('**/api/admin/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, trips: [], drivers: [] }) })
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(buildSeedScript(), { theme: 'light' });
    await page.goto('/admin/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const colHeaders = [
      page.getByRole('heading', { name: 'Needs action' }),
      page.getByRole('heading', { name: 'Assigned' }),
      page.getByRole('heading', { name: 'On trip' }),
      page.getByRole('heading', { name: 'Closed' })
    ];

    const yPositions = [];
    for (const h of colHeaders) {
      await expect(h).toBeVisible();
      const box = await h.boundingBox();
      yPositions.push(Math.round(box.y));
    }
    // All 4 column headings share the exact same top row on desktop
    expect(new Set(yPositions).size).toBe(1);
    await page.screenshot({ path: `${SCRATCH_DIR}/desktop-1440-4cols-light.png` });

    // Switch to Dark Mode via the real theme button (Light -> Dark) and verify data-theme="dark"
    await page.locator('button[aria-label^="Switch theme"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SCRATCH_DIR}/desktop-1440-4cols-dark.png` });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.getByRole('tab', { name: /On Trip/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SCRATCH_DIR}/mobile-390-ontrip-dark.png` });

    expect(errors).toEqual([]);
  });
});
