import { test, expect } from '../../src/fixtures/test';
import { REPORT_ID } from '../../src/data/columns';
import { storageStateOf } from '../../src/data/personas';

/**
 * The grid is checked against the API as an independent oracle:
 * what the user sees must be exactly what the server returns for the same query.
 */
test.use({ storageState: storageStateOf('analyst') });

test.describe('Report grid @regression', () => {
  test.beforeEach(async ({ reportPage }) => {
    await reportPage.open();
  });

  test('shows the first page and a correct row summary @smoke', async ({ reportPage, apiAs }) => {
    const expected = await (await apiAs('analyst')).rows(REPORT_ID, { pageSize: 25 });
    await expect(reportPage.table.rows).toHaveCount(25);
    await expect(reportPage.table.summary).toHaveText(`Showing 1–25 of ${expected.total}`);
    expect(await reportPage.table.columnValues('orderId')).toEqual(expected.rows.map((r) => String(r.orderId)));
  });

  for (const dir of ['ascending', 'descending'] as const) {
    test(`sorting by Amount ${dir} matches the server order`, async ({ reportPage, apiAs }) => {
      await reportPage.table.sortBy('amount', dir);
      const expected = await (
        await apiAs('analyst')
      ).rows(REPORT_ID, {
        pageSize: 25,
        sort: { key: 'amount', dir: dir === 'ascending' ? 'asc' : 'desc' },
      });
      expect(await reportPage.table.columnValues('orderId')).toEqual(expected.rows.map((r) => String(r.orderId)));
      const amounts = (await reportPage.table.columnValues('amount')).map(Number);
      expect(amounts).toEqual([...amounts].sort((a, b) => (dir === 'ascending' ? a - b : b - a)));
    });
  }

  test('a status filter narrows rows and the count matches the API', async ({ reportPage, apiAs }) => {
    await reportPage.filterStatus('Cancelled');
    const { total } = await (await apiAs('analyst')).rows(REPORT_ID, { filters: { status: 'Cancelled' }, pageSize: 1 });
    expect(await reportPage.table.columnValues('status')).toEqual(expect.arrayContaining(['Cancelled']));
    expect(new Set(await reportPage.table.columnValues('status'))).toEqual(new Set(['Cancelled']));
    expect((await reportPage.table.summaryNumbers()).total).toBe(total);
  });

  test('the customer search is case-insensitive and handles Turkish characters', async ({ reportPage }) => {
    // "şahin" must find "Şahin Gıda": a plain toLowerCase() comparison is a classic Turkish-locale bug.
    await reportPage.filterCustomer('şahin');
    const customers = new Set(await reportPage.table.columnValues('customer'));
    expect(customers).toEqual(new Set(['Şahin Gıda']));
  });

  test('a filter with no match shows a clear empty state', async ({ reportPage }) => {
    await reportPage.filterCustomer('zz-no-such-customer');
    await expect(reportPage.table.rows).toHaveCount(0);
    await expect(reportPage.table.summary).toHaveText('No rows match your filters');
  });

  test('paging moves through the result without gaps and respects page size', async ({ reportPage }) => {
    await reportPage.table.setPageSize(10);
    await expect(reportPage.table.rows).toHaveCount(10);
    const first = await reportPage.table.columnValues('orderId');
    await reportPage.table.nextPage();
    expect(await reportPage.table.summaryNumbers()).toMatchObject({ from: 11, to: 20 });
    const second = await reportPage.table.columnValues('orderId');
    expect(second.filter((id) => first.includes(id))).toEqual([]);
    await expect(reportPage.table.prev).toBeEnabled();
  });

  test('changing a filter returns to page 1', async ({ reportPage }) => {
    await reportPage.table.nextPage();
    await expect(reportPage.table.pageLabel).toContainText('Page 2');
    await reportPage.filterStatus('Open');
    await expect(reportPage.table.pageLabel).toContainText('Page 1');
  });
});
