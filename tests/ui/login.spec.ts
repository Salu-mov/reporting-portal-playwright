import { test, expect } from '../../src/fixtures/test';
import { PERSONAS } from '../../src/data/personas';

test.describe('Sign-in @smoke', () => {
  test('a user signs in, sees their role and region, and signs out', async ({ loginPage, page }) => {
    await loginPage.open();
    await loginPage.signInAs(PERSONAS.analyst);
    await expect(loginPage.currentUser).toHaveText('Elif Analyst · analyst · EMEA');
    await expect(page.getByTestId('report-list')).toBeVisible();
    await loginPage.signOut();
    // After sign-out a protected page sends the user back to the login form.
    await page.goto('/#/reports');
    await expect(loginPage.username).toBeVisible();
  });

  test('wrong credentials show an error and keep the user on the form', async ({ loginPage }) => {
    await loginPage.open();
    await loginPage.signIn(PERSONAS.analyst.username, 'not-the-password');
    await expect(loginPage.error).toHaveText('Invalid username or password');
    await expect(loginPage.password).toBeVisible();
  });
});
