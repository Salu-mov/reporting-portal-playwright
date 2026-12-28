import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class SchedulesPage extends BasePage {
  readonly confirmDialog: Locator;

  constructor(page: Page) {
    super(page);
    this.confirmDialog = page.getByRole('dialog', { name: /Delete schedule/ });
  }

  async open() {
    await this.page.goto('/#/schedules');
    await expect(this.page.getByRole('heading', { name: 'Scheduled reports' })).toBeVisible();
  }

  row(id: number) {
    return this.page.getByTestId(`schedule-row-${id}`);
  }

  async sendNow(id: number) {
    const res = this.page.waitForResponse((r) => r.url().endsWith(`/api/schedules/${id}/send`));
    await this.row(id).getByRole('button', { name: 'Send now' }).click();
    expect((await res).status()).toBe(202);
  }

  async delete(id: number, { confirm }: { confirm: boolean }) {
    await this.row(id).getByRole('button', { name: 'Delete' }).click();
    await expect(this.confirmDialog).toBeVisible();
    await this.confirmDialog.getByRole('button', { name: confirm ? 'Delete' : 'Cancel' }).click();
    await expect(this.confirmDialog).toBeHidden();
  }
}
