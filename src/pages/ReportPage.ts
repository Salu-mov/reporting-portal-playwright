import { expect, type Download, type Locator, type Page } from '@playwright/test';
import { REPORT_ID } from '../data/columns';
import { BasePage } from './BasePage';
import { DataTable } from './components/DataTable';
import { ScheduleDialog } from './components/ScheduleDialog';

export class ReportPage extends BasePage {
  readonly title: Locator;
  readonly table: DataTable;
  readonly scheduleDialog: ScheduleDialog;
  readonly errorBanner: Locator;
  readonly retry: Locator;
  readonly customerFilter: Locator;
  readonly statusFilter: Locator;
  readonly categoryFilter: Locator;
  readonly exportCsv: Locator;
  readonly exportXlsx: Locator;
  readonly openSchedule: Locator;

  constructor(page: Page) {
    super(page);
    this.title = page.getByTestId('report-title');
    this.table = new DataTable(page);
    this.scheduleDialog = new ScheduleDialog(page);
    this.errorBanner = page.getByTestId('error-banner');
    this.retry = page.getByTestId('retry');
    this.customerFilter = page.getByLabel('Customer contains');
    this.statusFilter = page.getByLabel('Status', { exact: true });
    this.categoryFilter = page.getByLabel('Category', { exact: true });
    this.exportCsv = page.getByTestId('export-csv');
    this.exportXlsx = page.getByTestId('export-xlsx');
    this.openSchedule = page.getByTestId('open-schedule');
  }

  async open(reportId = REPORT_ID) {
    const loaded = this.page.waitForResponse((r) => r.url().includes(`/api/reports/${reportId}/rows`));
    await this.page.goto(`/#/reports/${reportId}`);
    await loaded;
    await expect(this.title).toBeVisible();
  }

  async filterStatus(status: string) {
    await this.table.waitForLoad(() => this.statusFilter.selectOption(status));
  }

  async filterCustomer(text: string) {
    await this.table.waitForLoad(async () => {
      await this.customerFilter.fill(text);
      await this.customerFilter.press('Enter');
    });
  }

  async download(format: 'csv' | 'xlsx'): Promise<Download> {
    const pending = this.page.waitForEvent('download');
    await (format === 'csv' ? this.exportCsv : this.exportXlsx).click();
    return pending;
  }
}
