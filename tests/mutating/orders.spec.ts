import { readFile } from 'node:fs/promises';
import { test, expect } from '../../src/fixtures/test';
import { REPORT_ID } from '../../src/data/columns';
import { anOrder, BOUNDARIES, uniqueCustomer } from '../../src/data/orderFactory';
import { PERSONAS, storageStateOf } from '../../src/data/personas';
import { parseCsv } from '../../src/utils/files';

/**
 * Order entry: valid boundary values, row-level security on writes and reads, ownership of deletes,
 * and the full UI journey from the form to the grid and the export.
 * Creates data, so it runs in the `mutating` project; every created order is deleted afterwards.
 */
const analyst = PERSONAS.analyst;

test.describe('Creating orders @regression', () => {
  test.describe('valid boundary values are accepted', () => {
    const cases = [
      ...BOUNDARIES.quantity.valid.map((quantity) => ({ name: `quantity ${quantity}`, overrides: { quantity } })),
      ...BOUNDARIES.unitPrice.valid.map((unitPrice) => ({ name: `unit price ${unitPrice}`, overrides: { unitPrice } })),
      ...BOUNDARIES.orderDate.valid.map((orderDate) => ({ name: `order date ${orderDate}`, overrides: { orderDate } })),
    ];
    for (const c of cases) {
      test(c.name, async ({ apiAs, cleanup }) => {
        const api = await apiAs('analyst');
        const order = anOrder(analyst, c.overrides);
        const created = await api.createOrder(order);
        cleanup(() => api.deleteOrder(created.orderId));
        expect(created).toMatchObject({ customer: order.customer, quantity: order.quantity, status: 'Open' });
        // The amount is calculated by the server, never trusted from the client.
        expect(created.amount).toBe(Math.round(order.quantity! * order.unitPrice! * 100) / 100);
      });
    }
  });

  test('the server trims the customer name and stamps the creator as sales rep', async ({ apiAs, cleanup }) => {
    const api = await apiAs('analyst');
    const name = uniqueCustomer();
    const created = await api.createOrder(anOrder(analyst, { customer: `   ${name}   ` }));
    cleanup(() => api.deleteOrder(created.orderId));
    expect(created.customer).toBe(name);
    expect(created.salesRep).toBe(analyst.name);
    expect(created.region).toBe('EMEA');
  });

  test('a new EMEA order is visible to EMEA users and the admin, not to APAC users @rbac', async ({
    apiAs,
    cleanup,
  }) => {
    const api = await apiAs('analyst');
    const customer = uniqueCustomer('RLS');
    const created = await api.createOrder(anOrder(analyst, { customer }));
    cleanup(() => api.deleteOrder(created.orderId));

    const find = async (who: 'analyst' | 'admin' | 'viewer') =>
      (await (await apiAs(who)).rows(REPORT_ID, { filters: { customer } })).rows.map((r) => r.orderId);
    expect(await find('analyst')).toEqual([created.orderId]);
    expect(await find('admin')).toEqual([created.orderId]);
    expect(await find('viewer')).toEqual([]);
  });

  test('users delete only orders they created; the admin can delete any @rbac', async ({ apiAs }) => {
    const analystApi = await apiAs('analyst');
    const adminApi = await apiAs('admin');
    const mine = await analystApi.createOrder(anOrder(analyst));
    const admins = await adminApi.createOrder(anOrder(PERSONAS.admin, { region: 'EMEA' }));

    expect((await analystApi.deleteOrder(admins.orderId)).status()).toBe(403);
    expect((await analystApi.deleteOrder(100000)).status(), 'seeded orders are not deletable').toBe(403);
    expect((await analystApi.deleteOrder(mine.orderId)).status()).toBe(204);
    expect((await adminApi.deleteOrder(admins.orderId)).status()).toBe(204);
    expect((await adminApi.deleteOrder(admins.orderId)).status()).toBe(404);
  });

  test.describe('in the UI', () => {
    test.use({ storageState: storageStateOf('analyst') });

    test("an analyst's region is fixed to their own and cannot be changed", async ({ reportPage }) => {
      await reportPage.open();
      await reportPage.openNewOrder.click();
      await expect(reportPage.orderDialog.region).toHaveValue('EMEA');
      await expect(reportPage.orderDialog.region).toBeDisabled();
      // Only countries of the analyst's region are offered.
      await expect(reportPage.orderDialog.country.locator('option')).toHaveText([
        'Germany',
        'France',
        'Türkiye',
        'Spain',
        'Netherlands',
      ]);
    });

    test('full journey: fix a validation error, create the order, find it in the grid and the CSV @smoke', async ({
      reportPage,
      apiAs,
      cleanup,
    }) => {
      const order = anOrder(analyst, { quantity: 0, unitPrice: 120.5, category: 'Services', product: 'Training Day' });
      await reportPage.open();
      await reportPage.openNewOrder.click();
      await reportPage.orderDialog.fill(order);

      const first = await reportPage.orderDialog.submit();
      expect(first.status).toBe(422);
      await expect(reportPage.orderDialog.error('quantity')).toHaveText(
        'Quantity must be a whole number from 1 to 500',
      );
      await expect(reportPage.orderDialog.quantity).toHaveAttribute('aria-describedby', /order-error-quantity/);

      await reportPage.orderDialog.quantity.fill('4');
      const second = await reportPage.orderDialog.submit();
      expect(second.status).toBe(201);
      const api = await apiAs('analyst');
      cleanup(() => api.deleteOrder(second.orderId!));
      await reportPage.expectToast(`Order #${second.orderId} created`);
      await expect(reportPage.orderDialog.root).toBeHidden();

      await reportPage.filterCustomer(order.customer);
      await expect(reportPage.table.rows).toHaveCount(1);
      expect(await reportPage.table.columnValues('orderId')).toEqual([String(second.orderId)]);
      expect(await reportPage.table.columnValues('amount')).toEqual(['482']);
      expect(await reportPage.table.columnValues('status')).toEqual(['Open']);

      const csv = parseCsv(await readFile(await (await reportPage.download('csv')).path()));
      expect(csv.rows).toHaveLength(1);
      expect(csv.rows[0]![csv.headers.indexOf('Product')]).toBe('Training Day');
      expect(csv.rows[0]![csv.headers.indexOf('Quantity')]).toBe('4');
    });
  });
});
