import { test, expect } from '../../src/fixtures/test';
import { REPORT_ID } from '../../src/data/columns';
import { ALL_PERSONAS } from '../../src/data/personas';
import { parseCsv } from '../../src/utils/files';

/**
 * Row-level security: a regional user sees exactly their region's rows — no more (leak) and no fewer (missing data).
 * The admin's unrestricted data set is the independent reference.
 */
test.describe('Row-level security @api @rbac', () => {
  for (const persona of ALL_PERSONAS.filter((p) => p.region)) {
    test(`${persona.key} (${persona.region}) sees all and only ${persona.region} rows across every page`, async ({
      apiAs,
    }) => {
      const user = await apiAs(persona.key);
      const admin = await apiAs('admin');

      const userRows = await user.allRows(REPORT_ID);
      const reference = await admin.allRows(REPORT_ID, { filters: { region: persona.region! } });

      expect(new Set(userRows.map((r) => r.region))).toEqual(new Set([persona.region]));
      const ids = userRows.map((r) => r.orderId);
      expect(new Set(ids).size, 'pagination must not repeat rows').toBe(ids.length);
      expect(ids.sort()).toEqual(reference.map((r) => r.orderId).sort());
    });

    test(`${persona.key} cannot widen their scope by filtering on another region`, async ({ apiAs }) => {
      const user = await apiAs(persona.key);
      const other = persona.region === 'EMEA' ? 'APAC' : 'EMEA';
      const res = await user.rows(REPORT_ID, { filters: { region: other } });
      expect(res.total).toBe(0);
      expect(res.rows).toEqual([]);
    });

    if (persona.expected.canExport) {
      test(`${persona.key}'s export applies the same row filter as the grid`, async ({ apiAs }) => {
        const user = await apiAs(persona.key);
        const grid = await user.rows(REPORT_ID, { filters: { category: 'Services' }, pageSize: 1 });
        const csv = parseCsv(
          await (await user.rawExport(REPORT_ID, 'csv', { filters: { category: 'Services' } })).body(),
        );
        const regionIdx = csv.headers.indexOf('Region');
        expect(csv.rows).toHaveLength(grid.total);
        expect(new Set(csv.rows.map((r) => r[regionIdx]))).toEqual(new Set([persona.region]));
      });
    }
  }

  test('paging is stable: page boundaries neither skip nor repeat rows when sorted', async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const sort = { key: 'amount', dir: 'desc' } as const;
    const pages = await Promise.all([1, 2, 3].map((page) => admin.rows(REPORT_ID, { page, pageSize: 25, sort })));
    const viaPages = pages.flatMap((p) => p.rows.map((r) => r.orderId));
    const oneShot = (await admin.rows(REPORT_ID, { page: 1, pageSize: 75, sort })).rows.map((r) => r.orderId);
    expect(viaPages).toEqual(oneShot);
  });
});
