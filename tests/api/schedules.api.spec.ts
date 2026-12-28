import { test, expect } from '../../src/fixtures/test';
import { testHooks } from '../../src/api/ApiClient';
import { labelsOf } from '../../src/data/columns';
import { PERSONAS } from '../../src/data/personas';
import { aSchedule, TIME_CASES } from '../../src/data/scheduleFactory';
import { parseXlsx } from '../../src/utils/files';

const analyst = PERSONAS.analyst;

test.describe('Scheduled reports API @api', () => {
  test.describe('send-time validation (boundary values)', () => {
    for (const time of TIME_CASES.valid) {
      test(`accepts ${time}`, async ({ apiAs, cleanup }) => {
        const api = await apiAs('analyst');
        const res = await api.rawCreateSchedule(aSchedule(analyst, { time }));
        expect(res.status()).toBe(201);
        const { id } = await res.json();
        cleanup(() => api.deleteSchedule(id));
      });
    }
    for (const c of TIME_CASES.invalid) {
      test(`rejects "${c.value}" (${c.reason}) with a field-level message`, async ({ apiAs }) => {
        const api = await apiAs('analyst');
        const res = await api.rawCreateSchedule(aSchedule(analyst, { time: c.value }));
        expect(res.status()).toBe(422);
        const body = await res.json();
        expect(body.details.time).toContain(c.message);
        expect(Object.keys(body.details)).toEqual(['time']);
      });
    }
  });

  test('rejects several invalid fields at once and names each of them', async ({ apiAs }) => {
    const api = await apiAs('analyst');
    const res = await api.rawCreateSchedule({
      reportId: 'nope',
      time: '07:00',
      frequency: 'hourly' as never,
      format: 'pdf' as never,
      recipients: [],
    });
    expect(res.status()).toBe(422);
    expect(Object.keys((await res.json()).details).sort()).toEqual([
      'format',
      'frequency',
      'recipients',
      'reportId',
      'time',
    ]);
  });

  test('a user without "schedule for others" cannot add other recipients @rbac', async ({ apiAs }) => {
    const api = await apiAs('analyst');
    const res = await api.rawCreateSchedule(aSchedule(analyst, { recipients: [analyst.email, 'someone@portal.test'] }));
    expect(res.status()).toBe(403);
  });

  test('admin can schedule for other users @rbac', async ({ apiAs, cleanup }) => {
    const api = await apiAs('admin');
    const s = await api.createSchedule(
      aSchedule(PERSONAS.admin, { recipients: [analyst.email, PERSONAS.viewer.email] }),
    );
    cleanup(() => api.deleteSchedule(s.id));
    expect(s.recipients).toEqual([analyst.email, PERSONAS.viewer.email]);
  });

  test('a viewer cannot create schedules at all @rbac', async ({ apiAs }) => {
    const api = await apiAs('viewer');
    expect((await api.rawCreateSchedule(aSchedule(PERSONAS.viewer))).status()).toBe(403);
  });

  test('users see and delete only their own schedules; admin sees all @rbac', async ({ apiAs, cleanup }) => {
    const analystApi = await apiAs('analyst');
    const adminApi = await apiAs('admin');
    const own = await analystApi.createSchedule(aSchedule(analyst));
    const admins = await adminApi.createSchedule(aSchedule(PERSONAS.admin));
    cleanup(() => adminApi.deleteSchedule(own.id));
    cleanup(() => adminApi.deleteSchedule(admins.id));

    const analystView = (await analystApi.schedules()).map((s) => s.id);
    expect(analystView).toContain(own.id);
    expect(analystView).not.toContain(admins.id);
    expect((await adminApi.schedules()).map((s) => s.id)).toEqual(expect.arrayContaining([own.id, admins.id]));
    expect((await analystApi.deleteSchedule(admins.id)).status()).toBe(403);
  });

  test("a sent report is built with the owner's permissions, filters and format", async ({ apiAs, cleanup }) => {
    const api = await apiAs('analyst');
    const schedule = await api.createSchedule(aSchedule(analyst, { format: 'xlsx', filters: { status: 'Invoiced' } }));
    cleanup(() => api.deleteSchedule(schedule.id));

    expect((await api.sendSchedule(schedule.id)).status()).toBe(202);
    const message = (await testHooks.outbox()).find((m) => m.scheduleId === schedule.id);
    expect(message, 'a message must reach the outbox').toBeDefined();

    const expectedTotal = (await api.rows(schedule.reportId, { filters: { status: 'Invoiced' }, pageSize: 1 })).total;
    expect(message!.to).toEqual([analyst.email]);
    expect(message!.attachment.columns).toEqual(labelsOf(analyst.expected.columns));
    expect(message!.attachment.rowCount).toBe(expectedTotal);

    // Open the real attachment: same columns, the right rows, and number formats preserved.
    const sheet = await parseXlsx(Buffer.from(message!.attachment.base64, 'base64'));
    expect(sheet.headers).toEqual(labelsOf(analyst.expected.columns));
    expect(sheet.rows).toHaveLength(expectedTotal);
    expect(sheet.numFmt['Amount']).toBe('#,##0.00');
    const statusIdx = sheet.headers.indexOf('Status');
    expect(new Set(sheet.rows.map((r) => r[statusIdx]))).toEqual(new Set(['Invoiced']));
  });
});
