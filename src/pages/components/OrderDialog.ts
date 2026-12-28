import { expect, type Locator, type Page } from '@playwright/test';
import type { OrderInput } from '../../data/orderFactory';

export class OrderDialog {
  readonly root: Locator;
  readonly region: Locator;
  readonly country: Locator;
  readonly customer: Locator;
  readonly category: Locator;
  readonly product: Locator;
  readonly quantity: Locator;
  readonly unitPrice: Locator;
  readonly orderDate: Locator;
  readonly save: Locator;
  readonly cancel: Locator;

  constructor(page: Page) {
    this.root = page.getByRole('dialog', { name: 'New order' });
    this.region = this.root.getByLabel('Region');
    this.country = this.root.getByLabel('Country');
    this.customer = this.root.getByLabel('Customer');
    this.category = this.root.getByLabel('Category');
    this.product = this.root.getByLabel('Product');
    this.quantity = this.root.getByLabel('Quantity');
    this.unitPrice = this.root.getByLabel('Unit price');
    this.orderDate = this.root.getByLabel('Order date (YYYY-MM-DD)');
    this.save = this.root.getByRole('button', { name: 'Create order' });
    this.cancel = this.root.getByRole('button', { name: 'Cancel' });
  }

  error(field: keyof OrderInput) {
    return this.root.getByTestId(`order-error-${field}`);
  }

  async fill(order: OrderInput) {
    await expect(this.root).toBeVisible();
    if (order.region && (await this.region.isEnabled())) await this.region.selectOption(order.region);
    await this.country.selectOption(order.country);
    await this.customer.fill(order.customer);
    await this.category.selectOption(order.category);
    await this.product.selectOption(order.product);
    await this.quantity.fill(order.quantity === null ? '' : String(order.quantity));
    await this.unitPrice.fill(order.unitPrice === null ? '' : String(order.unitPrice));
    await this.orderDate.fill(order.orderDate);
  }

  /** Submits and returns the HTTP status and the created order id read from the API response. */
  async submit(): Promise<{ status: number; orderId?: number }> {
    const res = this.root
      .page()
      .waitForResponse((r) => r.url().endsWith('/api/orders') && r.request().method() === 'POST');
    await this.save.click();
    const response = await res;
    const body = (await response.json()) as { orderId?: number };
    return { status: response.status(), orderId: body.orderId };
  }
}
