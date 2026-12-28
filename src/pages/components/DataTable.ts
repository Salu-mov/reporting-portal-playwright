import { expect, type Locator, type Page } from '@playwright/test';
import { COLUMNS, type ColumnKey } from '../../data/columns';

/** Reusable component object for the server-side data grid (headers, sorting, rows, paging). */
export class DataTable {
  readonly root: Locator;
  readonly rows: Locator;
  readonly summary: Locator;
  readonly pageLabel: Locator;
  readonly next: Locator;
  readonly prev: Locator;
  readonly pageSize: Locator;

  constructor(private readonly page: Page) {
    this.root = page.getByTestId('data-table');
    this.rows = page.getByTestId('table-body').getByTestId('row');
    this.summary = page.getByTestId('row-summary');
    this.pageLabel = page.getByTestId('page-label');
    this.next = page.getByTestId('next-page');
    this.prev = page.getByTestId('prev-page');
    this.pageSize = page.getByLabel('Rows per page');
  }

  header(key: ColumnKey) {
    return this.page.getByTestId(`col-${key}`);
  }

  async headerLabels(): Promise<string[]> {
    const texts = await this.root.locator('thead th').allInnerTexts();
    return texts.map((t) => t.replace(/[▲▼]/g, '').trim());
  }

  /** Clicks the header until the column is sorted in the wanted direction (asc -> desc -> none). */
  async sortBy(key: ColumnKey, dir: 'ascending' | 'descending') {
    const button = this.page.getByTestId(`sort-${key}`);
    for (let i = 0; i < 3; i += 1) {
      if ((await this.header(key).getAttribute('aria-sort')) === dir) return;
      await this.waitForLoad(() => button.click());
    }
    await expect(this.header(key)).toHaveAttribute('aria-sort', dir);
  }

  /** Values of one column on the current page, read from the DOM. */
  async columnValues(key: ColumnKey): Promise<string[]> {
    return this.rows.locator(`td[data-col="${key}"]`).allInnerTexts();
  }

  /** Parses "Showing 26–50 of 202" into numbers. */
  async summaryNumbers() {
    const text = await this.summary.innerText();
    const m = /Showing (\d+)–(\d+) of (\d+)/.exec(text);
    if (!m) return { from: 0, to: 0, total: 0 };
    return { from: Number(m[1]), to: Number(m[2]), total: Number(m[3]) };
  }

  /** Runs an action and waits for the grid's data request to finish, so assertions never race the network. */
  async waitForLoad(action: () => Promise<unknown>) {
    const done = this.page.waitForResponse((r) => r.url().includes('/rows?'));
    await action();
    await done;
  }

  async setPageSize(n: 10 | 25 | 50 | 100) {
    await this.waitForLoad(() => this.pageSize.selectOption(String(n)));
  }

  async nextPage() {
    await this.waitForLoad(() => this.next.click());
  }

  label(key: ColumnKey) {
    return COLUMNS[key];
  }
}
