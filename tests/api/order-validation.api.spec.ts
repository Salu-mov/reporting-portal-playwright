import { test, expect } from '../../src/fixtures/test';
import { REPORT_ID } from '../../src/data/columns';
import { anOrder, BOUNDARIES } from '../../src/data/orderFactory';
import { PERSONAS } from '../../src/data/personas';

/**
 * Negative tests for order entry. Every request here must be refused, so this file never changes data
 * and can run in parallel with the read-only suite. Valid orders are created in tests/mutating.
 */
const analyst = PERSONAS.analyst;

test.describe('Order validation API @api', () => {
  for (const c of BOUNDARIES.quantity.invalid) {
    test(`quantity ${String(c.value)} (${c.reason}) is rejected with a field-level message`, async ({ apiAs }) => {
      const api = await apiAs('analyst');
      const res = await api.rawCreateOrder(anOrder(analyst, { quantity: c.value }));
      expect(res.status()).toBe(422);
      const { details } = await res.json();
      expect(Object.keys(details)).toEqual(['quantity']);
      expect(details.quantity).toContain(BOUNDARIES.quantity.message);
    });
  }

  for (const c of BOUNDARIES.unitPrice.invalid) {
    test(`unit price ${String(c.value)} (${c.reason}) is rejected`, async ({ apiAs }) => {
      const api = await apiAs('analyst');
      const res = await api.rawCreateOrder(anOrder(analyst, { unitPrice: c.value }));
      expect(res.status()).toBe(422);
      const { details } = await res.json();
      expect(Object.keys(details)).toEqual(['unitPrice']);
      expect(details.unitPrice).toContain(c.message);
    });
  }

  for (const c of BOUNDARIES.orderDate.invalid) {
    test(`order date "${c.value}" (${c.reason}) is rejected`, async ({ apiAs }) => {
      const api = await apiAs('analyst');
      const res = await api.rawCreateOrder(anOrder(analyst, { orderDate: c.value }));
      expect(res.status()).toBe(422);
      const { details } = await res.json();
      expect(Object.keys(details)).toEqual(['orderDate']);
      expect(details.orderDate).toContain(c.message);
    });
  }

  test('an empty form reports every missing field at once', async ({ apiAs }) => {
    const api = await apiAs('analyst');
    const res = await api.rawCreateOrder({});
    expect(res.status()).toBe(422);
    expect(Object.keys((await res.json()).details).sort()).toEqual([
      'category',
      'country',
      'customer',
      'orderDate',
      'quantity',
      'unitPrice',
    ]);
  });

  test('dependent fields are checked against each other (country in region, product in category)', async ({
    apiAs,
  }) => {
    const api = await apiAs('analyst');
    const res = await api.rawCreateOrder(
      anOrder(analyst, { country: 'Japan', category: 'Software', product: 'Monitor' }),
    );
    expect(res.status()).toBe(422);
    const { details } = await res.json();
    expect(details).toEqual({ country: 'Choose a country in EMEA', product: 'Choose a product in Software' });
  });

  test('an analyst cannot create an order outside their own region @rbac', async ({ apiAs }) => {
    const api = await apiAs('analyst');
    const res = await api.rawCreateOrder(anOrder(analyst, { region: 'APAC', country: 'Japan' }));
    expect(res.status()).toBe(403);
    expect((await res.json()).error).toBe('You can only create orders in your own region');
  });

  test('a viewer cannot create orders at all @rbac', async ({ apiAs }) => {
    const api = await apiAs('viewer');
    expect((await api.rawCreateOrder(anOrder(PERSONAS.viewer))).status()).toBe(403);
  });

  test('a refused request leaves no trace in the data', async ({ apiAs }) => {
    const api = await apiAs('analyst');
    const before = (await api.rows(REPORT_ID, { pageSize: 1 })).total;
    const customer = 'Should Never Be Saved';
    await api.rawCreateOrder(anOrder(analyst, { customer, quantity: 0 }));
    await api.rawCreateOrder(anOrder(analyst, { customer, region: 'AMER', country: 'Canada' }));
    expect((await api.rows(REPORT_ID, { pageSize: 1 })).total).toBe(before);
    expect((await api.rows(REPORT_ID, { filters: { customer } })).total).toBe(0);
  });
});
