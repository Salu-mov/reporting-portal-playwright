import { readFile } from 'node:fs/promises';
import { test, expect } from '../../src/fixtures/test';
import { labelsOf } from '../../src/data/columns';
import { PERSONAS, storageStateOf } from '../../src/data/personas';
import { parseCsv, parseXlsx } from '../../src/utils/files';

const analyst = PERSONAS.analyst;
test.use({ storageState: storageStateOf('analyst') });

/** Downloads are opened and checked cell by cell: a file that downloads is not yet a file that is right. */
test.describe('Export @regression', () => {
  test.beforeEach(async ({ reportPage }) => {
    await reportPage.open();
    await reportPage.filterStatus('Shipped');
  });

  test('CSV export matches the filtered grid: columns, row count, values and file name', async ({ reportPage }) => {
    const gridTotal = (await reportPage.table.summaryNumbers()).total;
    const download = await reportPage.download('csv');
    expect(download.suggestedFilename()).toMatch(/^sales-orders_\d{4}-\d{2}-\d{2}\.csv$/);

    const csv = parseCsv(await readFile(await download.path()));
    expect(csv.headers).toEqual(labelsOf(analyst.expected.columns));
    expect(csv.headers).not.toContain('Margin %');
    expect(csv.rows).toHaveLength(gridTotal);

    const status = csv.headers.indexOf('Status');
    const region = csv.headers.indexOf('Region');
    expect(new Set(csv.rows.map((r) => r[status]))).toEqual(new Set(['Shipped']));
    expect(new Set(csv.rows.map((r) => r[region]))).toEqual(new Set(['EMEA']));

    // The first grid row appears as the first file row, value for value.
    const firstGridRow = await reportPage.table.rows.first().locator('td').allInnerTexts();
    expect(csv.rows[0]).toEqual(firstGridRow);
  });

  test('XLSX export keeps numbers as numbers with a two-decimal format', async ({ reportPage }) => {
    const download = await reportPage.download('xlsx');
    const sheet = await parseXlsx(await readFile(await download.path()));
    expect(sheet.headers).toEqual(labelsOf(analyst.expected.columns));

    const amount = sheet.headers.indexOf('Amount');
    expect(sheet.numFmt['Amount']).toBe('#,##0.00');
    expect(sheet.numFmt['Unit Price']).toBe('#,##0.00');
    for (const row of sheet.rows) expect(typeof row[amount]).toBe('number');
  });
});
