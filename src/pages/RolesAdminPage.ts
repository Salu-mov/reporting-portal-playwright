import { expect, type Page } from '@playwright/test';
import type { ColumnKey } from '../data/columns';
import { BasePage } from './BasePage';

export class RolesAdminPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async open() {
    await this.page.goto('/#/admin/roles');
  }

  permission(role: string, column: ColumnKey) {
    return this.page.getByTestId(`perm-${role}-${column}`);
  }

  async setPermission(role: string, column: ColumnKey, allowed: boolean) {
    await this.permission(role, column).setChecked(allowed);
  }

  async save(role: string) {
    const res = this.page.waitForResponse((r) => r.url().endsWith(`/api/roles/${role}/columns`));
    await this.page.getByRole('button', { name: `Save ${role}` }).click();
    expect((await res).status()).toBe(200);
    await this.expectToast(`Permissions saved for ${role}`);
  }
}
