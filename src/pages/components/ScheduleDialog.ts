import { expect, type Locator, type Page } from '@playwright/test';

export class ScheduleDialog {
  readonly root: Locator;
  readonly time: Locator;
  readonly frequency: Locator;
  readonly format: Locator;
  readonly recipients: Locator;
  readonly save: Locator;
  readonly cancel: Locator;
  readonly timeError: Locator;
  readonly formError: Locator;

  constructor(page: Page) {
    this.root = page.getByRole('dialog', { name: 'Schedule report' });
    this.time = this.root.getByLabel('Send time (HH:MM)');
    this.frequency = this.root.getByLabel('Frequency');
    this.format = this.root.getByLabel('Format');
    this.recipients = this.root.getByLabel('Recipients (comma separated)');
    this.save = this.root.getByRole('button', { name: 'Save schedule' });
    this.cancel = this.root.getByRole('button', { name: 'Cancel' });
    this.timeError = this.root.getByTestId('error-time');
    this.formError = this.root.getByTestId('schedule-error');
  }

  async fill(opts: { time: string; frequency?: string; format?: 'csv' | 'xlsx'; recipients?: string }) {
    await expect(this.root).toBeVisible();
    await this.time.fill(opts.time);
    if (opts.frequency) await this.frequency.selectOption(opts.frequency);
    if (opts.format) await this.format.selectOption(opts.format);
    if (opts.recipients !== undefined) await this.recipients.fill(opts.recipients);
  }

  /** Submits and returns the created schedule id read from the API response (not from the UI text). */
  async submit(): Promise<{ status: number; id?: number }> {
    const res = this.root
      .page()
      .waitForResponse((r) => r.url().endsWith('/api/schedules') && r.request().method() === 'POST');
    await this.save.click();
    const response = await res;
    const body = (await response.json()) as { id?: number };
    return { status: response.status(), id: body.id };
  }
}
