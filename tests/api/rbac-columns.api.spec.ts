import { test, expect } from '../../src/fixtures/test';
import { ALL_COLUMN_KEYS, REPORT_ID, labelsOf } from '../../src/data/columns';
import { ALL_PERSONAS } from '../../src/data/personas';
import { parseCsv } from '../../src/utils/files';

/**
 * Column-level permissions, checked on every surface that can leak a column:
 * report metadata, row payloads, filter and sort parameters, and exports.
 */
test.describe('Column permissions (RBAC) @api @rbac', () => {
  for (const persona of ALL_PERSONAS) {
    const hidden = ALL_COLUMN_KEYS.filter((k) => !persona.expected.columns.includes(k));

    test.describe(`${persona.key}`, () => {
      test('report metadata lists exactly the permitted columns, in catalogue order', async ({ apiAs }) => {
        const api = await apiAs(persona.key);
        const meta = await api.meta(REPORT_ID);
        expect(meta.columns.map((c) => c.key)).toEqual(persona.expected.columns);
      });

      test('row payloads carry no field the role may not see', async ({ apiAs }) => {
        const api = await apiAs(persona.key);
        const { rows } = await api.rows(REPORT_ID, { pageSize: 100 });
        expect(rows.length).toBeGreaterThan(0);
        for (const row of rows) expect(Object.keys(row)).toEqual(persona.expected.columns);
      });

      for (const column of hidden) {
        test(`filtering or sorting on hidden column "${column}" is refused`, async ({ apiAs }) => {
          const api = await apiAs(persona.key);
          const byFilter = await api.rawRows(REPORT_ID, { filters: { [column]: '1' } });
          const bySort = await api.rawRows(REPORT_ID, { sort: { key: column, dir: 'desc' } });
          // A 403 (not an empty 200) proves the server enforces the rule instead of silently ignoring it.
          expect(byFilter.status()).toBe(403);
          expect(bySort.status()).toBe(403);
        });
      }

      if (persona.expected.canExport) {
        test('CSV export contains the permitted columns only', async ({ apiAs }) => {
          const api = await apiAs(persona.key);
          const res = await api.rawExport(REPORT_ID, 'csv', { filters: { status: 'Open' } });
          expect(res.status()).toBe(200);
          const { headers } = parseCsv(await res.body());
          expect(headers).toEqual(labelsOf(persona.expected.columns));
        });
      } else {
        test('export is refused for a role without the export permission', async ({ apiAs }) => {
          const api = await apiAs(persona.key);
          for (const format of ['csv', 'xlsx'] as const) {
            expect((await api.rawExport(REPORT_ID, format)).status()).toBe(403);
          }
        });
      }

      if (!persona.expected.isAdmin) {
        test('role administration is refused', async ({ apiAs }) => {
          const api = await apiAs(persona.key);
          expect((await api.rawRoles()).status()).toBe(403);
          expect((await api.setRoleColumns(persona.key, ALL_COLUMN_KEYS)).status()).toBe(403);
        });
      }
    });
  }
});
