import { test, expect } from '../../src/fixtures/test';
import { labelsOf } from '../../src/data/columns';
import { ALL_PERSONAS, storageStateOf } from '../../src/data/personas';

/** The same permission matrix as the API tests, seen through the UI: what each role can see and do. */
for (const persona of ALL_PERSONAS) {
  test.describe(`${persona.key} in the UI @rbac`, () => {
    test.use({ storageState: storageStateOf(persona.key) });

    test('sees exactly the permitted columns', async ({ reportPage }) => {
      await reportPage.open();
      expect(await reportPage.table.headerLabels()).toEqual(labelsOf(persona.expected.columns));
    });

    test('sees only the actions their role allows', async ({ reportPage }) => {
      await reportPage.open();
      const actions = [
        [reportPage.exportCsv, persona.expected.canExport],
        [reportPage.exportXlsx, persona.expected.canExport],
        [reportPage.openNewOrder, persona.expected.canCreateOrders],
      ] as const;
      for (const [locator, allowed] of actions) {
        // A forbidden action must not be rendered at all (not just disabled or hidden with CSS).
        if (allowed) await expect(locator).toBeVisible();
        else await expect(locator).toHaveCount(0);
      }
      if (persona.expected.isAdmin) await expect(reportPage.adminNav).toBeVisible();
      else await expect(reportPage.adminNav).toBeHidden();
    });

    if (!persona.expected.isAdmin) {
      test('opening the admin page by URL shows "Access denied", not the role editor', async ({ rolesPage, page }) => {
        await rolesPage.open();
        await expect(page.getByTestId('forbidden')).toContainText('Access denied');
        await expect(page.getByTestId('roles-table')).toHaveCount(0);
      });
    }
  });
}
