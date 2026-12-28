import { expect, type Locator, type Page } from '@playwright/test';

export abstract class BasePage {
  readonly currentUser: Locator;
  readonly toast: Locator;
  readonly adminNav: Locator;

  constructor(readonly page: Page) {
    this.currentUser = page.getByTestId('current-user');
    this.toast = page.getByTestId('toast');
    this.adminNav = page.getByTestId('nav-admin');
  }

  async expectToast(text: string | RegExp) {
    await expect(this.toast).toBeVisible();
    await expect(this.toast).toContainText(text);
  }

  async signOut() {
    await this.page.getByTestId('logout').click();
    await expect(this.page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  }
}
