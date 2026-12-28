import { request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { env } from '../config/env';
import type { ColumnKey } from '../data/columns';
import type { Persona } from '../data/personas';
import type { ScheduleInput } from '../data/scheduleFactory';

export type SortDir = 'asc' | 'desc';
export interface RowsQuery {
  page?: number;
  pageSize?: number;
  sort?: { key: ColumnKey; dir: SortDir };
  filters?: Partial<Record<ColumnKey, string>>;
}
export type Row = Record<string, string | number>;
export interface RowsPage {
  total: number;
  page: number;
  pageSize: number;
  rows: Row[];
}
export interface ColumnMeta {
  key: ColumnKey;
  label: string;
  type: 'text' | 'number' | 'date';
}
export interface Schedule extends ScheduleInput {
  id: number;
  owner: string;
  createdAt: string;
}
export interface OutboxMessage {
  id: number;
  scheduleId: number;
  to: string[];
  subject: string;
  attachment: { filename: string; columns: string[]; rowCount: number; base64: string };
  preview: Row[];
}

export function toParams(q: RowsQuery = {}): Record<string, string> {
  const p: Record<string, string> = {};
  if (q.page) p.page = String(q.page);
  if (q.pageSize) p.pageSize = String(q.pageSize);
  if (q.sort) p.sort = `${q.sort.key}:${q.sort.dir}`;
  for (const [k, v] of Object.entries(q.filters ?? {})) if (v !== undefined) p[`f.${k}`] = v;
  return p;
}

/**
 * Typed client for the portal's REST API, authenticated as one persona.
 * Methods return parsed data for the happy path; `raw*` methods return the APIResponse
 * so negative tests can assert on status codes and error bodies.
 */
export class ApiClient {
  private constructor(
    readonly ctx: APIRequestContext,
    readonly persona: Persona,
  ) {}

  static async as(persona: Persona): Promise<ApiClient> {
    // Inside a test, request.newContext() inherits `use` options such as storageState.
    // An empty storage state guarantees the client carries no other persona's session cookie.
    const clean = { baseURL: env.baseURL, storageState: { cookies: [], origins: [] } };
    const anon = await request.newContext(clean);
    const res = await anon.post('/api/auth/login', {
      data: { username: persona.username, password: persona.password },
    });
    if (!res.ok()) throw new Error(`Login failed for ${persona.key}: ${res.status()} ${await res.text()}`);
    const { token } = (await res.json()) as { token: string };
    await anon.dispose();
    const ctx = await request.newContext({ ...clean, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
    return new ApiClient(ctx, persona);
  }

  async dispose() {
    await this.ctx.dispose();
  }

  private async json<T>(res: APIResponse): Promise<T> {
    if (!res.ok()) throw new Error(`${res.url()} -> ${res.status()} ${await res.text()}`);
    return (await res.json()) as T;
  }

  me() {
    return this.ctx
      .get('/api/me')
      .then((r) => this.json<{ permissions: Persona['expected'] & Record<string, boolean> }>(r));
  }
  meta(reportId: string) {
    return this.ctx.get(`/api/reports/${reportId}/meta`).then((r) => this.json<{ columns: ColumnMeta[] }>(r));
  }
  rawRows(reportId: string, q?: RowsQuery) {
    return this.ctx.get(`/api/reports/${reportId}/rows`, { params: toParams(q) });
  }
  rows(reportId: string, q?: RowsQuery) {
    return this.rawRows(reportId, q).then((r) => this.json<RowsPage>(r));
  }
  /** Walks every page and returns all rows; used to verify pagination and RLS over the full result. */
  async allRows(reportId: string, q: Omit<RowsQuery, 'page' | 'pageSize'> = {}): Promise<Row[]> {
    const out: Row[] = [];
    for (let page = 1; ; page += 1) {
      const res = await this.rows(reportId, { ...q, page, pageSize: 100 });
      out.push(...res.rows);
      if (page * res.pageSize >= res.total) return out;
    }
  }
  rawExport(reportId: string, format: 'csv' | 'xlsx', q?: Omit<RowsQuery, 'page' | 'pageSize'>) {
    return this.ctx.get(`/api/reports/${reportId}/export`, { params: { ...toParams(q), format } });
  }

  rawCreateSchedule(input: Partial<ScheduleInput>) {
    return this.ctx.post('/api/schedules', { data: input });
  }
  createSchedule(input: ScheduleInput) {
    return this.rawCreateSchedule(input).then((r) => this.json<Schedule>(r));
  }
  schedules() {
    return this.ctx.get('/api/schedules').then((r) => this.json<Schedule[]>(r));
  }
  deleteSchedule(id: number) {
    return this.ctx.delete(`/api/schedules/${id}`);
  }
  sendSchedule(id: number) {
    return this.ctx.post(`/api/schedules/${id}/send`);
  }

  rawRoles() {
    return this.ctx.get('/api/roles');
  }
  setRoleColumns(role: string, columns: ColumnKey[]) {
    return this.ctx.put(`/api/roles/${role}/columns`, { data: { columns } });
  }
}

/** Test-only hooks exposed by the app when it runs with TEST_MODE=1. */
export const testHooks = {
  async reset() {
    const ctx = await request.newContext({ baseURL: env.baseURL });
    const res = await ctx.post('/api/__test__/reset');
    if (!res.ok()) throw new Error(`Reset failed: ${res.status()}`);
    await ctx.dispose();
  },
  async outbox(): Promise<OutboxMessage[]> {
    const ctx = await request.newContext({ baseURL: env.baseURL });
    const list = (await (await ctx.get('/api/__test__/outbox')).json()) as OutboxMessage[];
    await ctx.dispose();
    return list;
  },
};
