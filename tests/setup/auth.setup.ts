import { test as setup, expect } from '@playwright/test';
import { testHooks } from '../../src/api/ApiClient';
import { ALL_PERSONAS, PERSONAS, storageStateOf } from '../../src/data/personas';
import { LoginPage } from '../../src/pages/LoginPage';

setup.describe.configure({ mode: 'serial' });

setup('reset the system under test to its seeded state', async () => {
  await testHooks.reset();
});

// The admin session is created through the real login form, so the UI login path is exercised once per run.
setup('admin signs in through the UI', async ({ page }) => {
  const login = new LoginPage(page);
  await login.open();
  await login.signInAs(PERSONAS.admin);
  await page.context().storageState({ path: storageStateOf('admin') });
});

// The other personas sign in through the API: faster, and the UI login is already covered above.
for (const persona of ALL_PERSONAS.filter((p) => p.key !== 'admin')) {
  setup(`${persona.key} signs in through the API`, async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      data: { username: persona.username, password: persona.password },
    });
    expect(res.status()).toBe(200);
    await request.storageState({ path: storageStateOf(persona.key) });
  });
}
