import { test, expect } from '../../src/fixtures/test';
import { storageStateOf } from '../../src/data/personas';

test.use({ storageState: storageStateOf('analyst') });

/** Network faults are injected with route interception, so the UI's error paths are tested without breaking the server. */
test.describe('Resilience @regression', () => {
  test('a failed data request shows an error with Retry, and Retry recovers', async ({ page, reportPage }) => {
    let failures = 1;
    await page.route('**/api/reports/*/rows?*', async (route) => {
      if (failures-- > 0) return route.fulfill({ status: 500, json: { error: 'Database timeout' } });
      return route.continue();
    });

    await page.goto('/#/reports/sales-orders');
    await expect(reportPage.errorBanner).toBeVisible();
    await expect(reportPage.errorBanner).toContainText('Could not load data: Database timeout');
    await expect(reportPage.table.rows).toHaveCount(0);

    await reportPage.table.waitForLoad(() => reportPage.retry.click());
    await expect(reportPage.errorBanner).toBeHidden();
    await expect(reportPage.table.rows).toHaveCount(25);
  });

  test('a slow response does not leave stale rows from the previous query', async ({ page, reportPage }) => {
    await reportPage.open();
    await page.route('**/api/reports/*/rows?*', async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    await reportPage.filterStatus('Invoiced');
    expect(new Set(await reportPage.table.columnValues('status'))).toEqual(new Set(['Invoiced']));
  });

  test('an expired session sends the user back to sign-in instead of showing a broken page', async ({
    page,
    reportPage,
  }) => {
    await reportPage.open();
    await page.route('**/api/reports/*/rows?*', (route) =>
      route.fulfill({ status: 401, json: { error: 'Not authenticated' } }),
    );
    await reportPage.statusFilter.selectOption('Open');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
