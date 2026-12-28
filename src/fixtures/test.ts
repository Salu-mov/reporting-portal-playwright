import { test as base, expect } from '@playwright/test';
import { ApiClient } from '../api/ApiClient';
import { PERSONAS, type PersonaKey } from '../data/personas';
import { LoginPage } from '../pages/LoginPage';
import { ReportPage } from '../pages/ReportPage';
import { RolesAdminPage } from '../pages/RolesAdminPage';
import { SchedulesPage } from '../pages/SchedulesPage';

interface Fixtures {
  loginPage: LoginPage;
  reportPage: ReportPage;
  schedulesPage: SchedulesPage;
  rolesPage: RolesAdminPage;
  /** Returns an authenticated API client for any persona; clients are created lazily and disposed after the test. */
  apiAs: (persona: PersonaKey) => Promise<ApiClient>;
  /** Registers clean-up callbacks that run after the test, even when it fails. */
  cleanup: (fn: () => Promise<unknown>) => void;
}

export const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  reportPage: async ({ page }, use) => use(new ReportPage(page)),
  schedulesPage: async ({ page }, use) => use(new SchedulesPage(page)),
  rolesPage: async ({ page }, use) => use(new RolesAdminPage(page)),

  apiAs: async ({}, use) => {
    const clients = new Map<PersonaKey, ApiClient>();
    await use(async (key) => {
      if (!clients.has(key)) clients.set(key, await ApiClient.as(PERSONAS[key]));
      return clients.get(key)!;
    });
    await Promise.all([...clients.values()].map((c) => c.dispose()));
  },

  cleanup: async ({}, use) => {
    const tasks: Array<() => Promise<unknown>> = [];
    await use((fn) => tasks.push(fn));
    for (const task of tasks.reverse()) await task();
  },
});

export { expect };
