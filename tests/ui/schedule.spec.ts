import { test, expect } from '../../src/fixtures/test';
import { testHooks } from '../../src/api/ApiClient';
import { PERSONAS, storageStateOf } from '../../src/data/personas';

test.use({ storageState: storageStateOf('analyst') });

test.describe('Scheduling a report @regression', () => {
  test('an out-of-window time is explained next to the field and nothing is saved', async ({ reportPage, apiAs }) => {
    const before = (await (await apiAs('analyst')).schedules()).length;
    await reportPage.open();
    await reportPage.openSchedule.click();
    await reportPage.scheduleDialog.fill({ time: '08:30' });
    const { status } = await reportPage.scheduleDialog.submit();

    expect(status).toBe(422);
    await expect(reportPage.scheduleDialog.timeError).toHaveText('Pick a time between 09:00 and 21:00');
    await expect(reportPage.scheduleDialog.time).toHaveAttribute('aria-describedby', /error-time/);
    await expect(reportPage.scheduleDialog.root).toBeVisible();
    expect(await (await apiAs('analyst')).schedules()).toHaveLength(before);
  });

  test('an analyst cannot change the recipient list (own address only)', async ({ reportPage }) => {
    await reportPage.open();
    await reportPage.openSchedule.click();
    await expect(reportPage.scheduleDialog.recipients).toHaveValue(PERSONAS.analyst.email);
    await expect(reportPage.scheduleDialog.recipients).not.toBeEditable();
  });

  test('full journey: create from a filtered grid, find it in the list, send it, delete it @smoke', async ({
    reportPage,
    schedulesPage,
    apiAs,
    cleanup,
  }) => {
    const api = await apiAs('analyst');
    await reportPage.open();
    await reportPage.filterStatus('Open');
    const openTotal = (await reportPage.table.summaryNumbers()).total;

    await reportPage.openSchedule.click();
    await reportPage.scheduleDialog.fill({ time: '17:45', frequency: 'monthly', format: 'csv' });
    const { status, id } = await reportPage.scheduleDialog.submit();
    expect(status).toBe(201);
    cleanup(() => api.deleteSchedule(id!));
    await reportPage.expectToast(`Schedule #${id} created`);

    await schedulesPage.open();
    await expect(schedulesPage.row(id!)).toContainText('monthly');
    await expect(schedulesPage.row(id!)).toContainText('17:45');

    await schedulesPage.sendNow(id!);
    await schedulesPage.expectToast('Report queued for delivery');
    const message = (await testHooks.outbox()).find((m) => m.scheduleId === id);
    // The grid filter chosen before scheduling must travel with the schedule.
    expect(message?.attachment.rowCount).toBe(openTotal);
    expect(message?.attachment.filename).toBe('sales-orders.csv');

    await schedulesPage.delete(id!, { confirm: false });
    await expect(schedulesPage.row(id!)).toBeVisible();
    await schedulesPage.delete(id!, { confirm: true });
    await expect(schedulesPage.row(id!)).toHaveCount(0);
    expect((await api.schedules()).some((s) => s.id === id)).toBe(false);
  });
});
