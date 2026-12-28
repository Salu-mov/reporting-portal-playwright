import { expect, type Locator, type Page } from '@playwright/test';
import type { Persona } from '../data/personas';
import { BasePage } from './BasePage';

export class LoginPage extends BasePage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;

  constructor(page: Page) {
    super(page);
    this.username = page.getByLabel('Username');
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Sign in' });
    this.error = page.getByTestId('login-error');
  }

  async open() {
    await this.page.goto('/#/login');
    await expect(this.username).toBeVisible();
  }

  async signIn(username: string, password: string) {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }

  async signInAs(persona: Persona) {
    await this.signIn(persona.username, persona.password);
    await expect(this.currentUser).toContainText(persona.name);
  }
}
