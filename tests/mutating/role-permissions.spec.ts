import { test, expect } from '../../src/fixtures/test';
import { ApiClient } from '../../src/api/ApiClient';
import { REPORT_ID, labelsOf } from '../../src/data/columns';
import { PERSONAS, storageStateOf } from '../../src/data/personas';

/**
 * Changes a role's column permissions through the admin UI and verifies the effect for a user of that role
 * on every surface (metadata, rows, export, grid). Runs in its own project after all read-only tests,
 * because it changes state other tests depend on; the role is always restored afterwards.
 */
test.describe.configure({ mode: 'serial' });
test.use({ storageState: storageStateOf('admin') });

const analyst = PERSONAS.analyst;

test.afterAll(async () => {
  const admin = await ApiClient.as(PERSONAS.admin);
  await admin.setRoleColumns('analyst', analyst.expected.columns);
  await admin.dispose();
});

test.describe('Role permissions take effect immediately @rbac', () => {
  test('removing "Customer" from the analyst role hides it everywhere for analysts', async ({
    rolesPage,
    apiAs,
    browser,
  }) => {
    await rolesPage.open();
    await expect(rolesPage.permission('admin', 'customer')).toBeDisabled();
    await rolesPage.setPermission('analyst', 'customer', false);
    await rolesPage.save('analyst');

    const expectedNow = analyst.expected.columns.filter((c) => c !== 'customer');
    const api = await apiAs('analyst');
    expect((await api.meta(REPORT_ID)).columns.map((c) => c.key)).toEqual(expectedNow);
    expect(Object.keys((await api.rows(REPORT_ID, { pageSize: 1 })).rows[0]!)).toEqual(expectedNow);
    expect((await api.rawRows(REPORT_ID, { filters: { customer: 'Contoso' } })).status()).toBe(403);

    // A second browser context: the analyst's own session, no re-login needed.
    const ctx = await browser.newContext({ storageState: storageStateOf('analyst') });
    const page = await ctx.newPage();
    await page.goto('/#/reports/sales-orders');
    await expect(page.getByTestId('data-table').locator('thead th')).toHaveCount(expectedNow.length);
    await expect(page.getByLabel('Customer contains')).toHaveCount(0);
    expect((await page.getByTestId('data-table').locator('thead th').allInnerTexts()).map((t) => t.trim())).toEqual(
      labelsOf(expectedNow),
    );
    await ctx.close();
  });

  test('the admin role cannot lose a column', async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const res = await admin.setRoleColumns('admin', ['orderId']);
    expect(res.status()).toBe(422);
  });
});
