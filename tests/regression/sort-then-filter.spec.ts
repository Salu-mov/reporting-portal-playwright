import { test, expect } from '../../src/fixtures/test';
import { REPORT_ID } from '../../src/data/columns';
import { storageStateOf } from '../../src/data/personas';

/**
 * Regression pack for a defect class found in manual testing: grids that work for a single action
 * but fail when sorting, filtering and clearing are combined (error banner, lost sort, emptied grid).
 * Every combination is checked against the API for the same query.
 */
test.use({ storageState: storageStateOf('analyst') });

const combos = [
  { sort: 'orderDate', dir: 'descending', status: 'Invoiced' },
  { sort: 'customer', dir: 'ascending', status: 'Open' },
  { sort: 'quantity', dir: 'descending', status: 'Cancelled' },
] as const;

test.describe('Sort + filter combinations @regression', () => {
  for (const c of combos) {
    test(`sort by ${c.sort} (${c.dir}), filter ${c.status}, then clear the filter`, async ({ reportPage, apiAs }) => {
      const api = await apiAs('analyst');
      const apiDir = c.dir === 'ascending' ? 'asc' : 'desc';
      await reportPage.open();

      await reportPage.table.sortBy(c.sort, c.dir);
      await reportPage.filterStatus(c.status);
      await expect(reportPage.errorBanner).toBeHidden();
      await expect(reportPage.table.header(c.sort)).toHaveAttribute('aria-sort', c.dir);
      const filtered = await api.rows(REPORT_ID, {
        sort: { key: c.sort, dir: apiDir },
        filters: { status: c.status },
        pageSize: 25,
      });
      expect(await reportPage.table.columnValues('orderId')).toEqual(filtered.rows.map((r) => String(r.orderId)));

      await reportPage.filterStatus('');
      await expect(reportPage.errorBanner).toBeHidden();
      await expect(reportPage.table.header(c.sort), 'the sort must survive clearing the filter').toHaveAttribute(
        'aria-sort',
        c.dir,
      );
      const cleared = await api.rows(REPORT_ID, { sort: { key: c.sort, dir: apiDir }, pageSize: 25 });
      expect(await reportPage.table.columnValues('orderId')).toEqual(cleared.rows.map((r) => String(r.orderId)));
    });
  }
});
