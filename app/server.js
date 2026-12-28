'use strict';
/**
 * Demo "Reporting Portal" — the system under test.
 * Features: session auth, role-based column permissions, row-level security (region),
 * server-side table (filter / sort / paging), CSV & XLSX export, scheduled reports with an outbox.
 * Everything is in memory and seeded with synthetic data.
 */
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const ExcelJS = require('exceljs');
const { COLUMNS, generateOrders } = require('./data');

const PORT = Number(process.env.PORT || 3100);
const TEST_MODE = process.env.TEST_MODE === '1';
const ALL_KEYS = COLUMNS.map((c) => c.key);

const USERS = [
  { username: 'admin', password: 'Admin#2026', name: 'Ada Admin', email: 'admin@portal.test', role: 'admin', region: null },
  { username: 'emea.analyst', password: 'Analyst#2026', name: 'Elif Analyst', email: 'elif@portal.test', role: 'analyst', region: 'EMEA' },
  { username: 'apac.viewer', password: 'Viewer#2026', name: 'Kenji Viewer', email: 'kenji@portal.test', role: 'viewer', region: 'APAC' },
];

const DEFAULT_ROLES = {
  admin: { columns: [...ALL_KEYS], canExport: true, canSchedule: true, canScheduleForOthers: true, isAdmin: true },
  analyst: { columns: ALL_KEYS.filter((k) => k !== 'margin'), canExport: true, canSchedule: true, canScheduleForOthers: false, isAdmin: false },
  viewer: { columns: ALL_KEYS.filter((k) => !['margin', 'unitPrice'].includes(k)), canExport: false, canSchedule: false, canScheduleForOthers: false, isAdmin: false },
};

const REPORTS = [
  {
    id: 'sales-orders',
    name: 'Sales Orders',
    description: 'Order lines with customer, product and amounts. Rows are limited to your region.',
  },
];

let state;
function resetState() {
  state = {
    orders: generateOrders(),
    roles: JSON.parse(JSON.stringify(DEFAULT_ROLES)),
    sessions: new Map(),
    schedules: [],
    outbox: [],
    seq: 1,
  };
}
resetState();

const app = express();
app.use(express.json());
app.use(cookieParser());

// ---------- helpers ----------
function httpError(res, status, message, details) {
  return res.status(status).json({ error: message, ...(details ? { details } : {}) });
}
function roleOf(user) {
  return state.roles[user.role];
}
function visibleColumns(user) {
  const allowed = new Set(roleOf(user).columns);
  return COLUMNS.filter((c) => allowed.has(c.key));
}
function rowsFor(user) {
  return user.region ? state.orders.filter((r) => r.region === user.region) : state.orders;
}
function project(row, cols) {
  const out = {};
  for (const c of cols) out[c.key] = row[c.key];
  return out;
}

/** Parses ?sort=col:dir and ?f.<col>=value from the query, validates against permitted columns. */
function parseQuery(user, query) {
  const cols = visibleColumns(user);
  const allowed = new Set(cols.map((c) => c.key));
  const filters = [];
  for (const [k, v] of Object.entries(query)) {
    if (!k.startsWith('f.')) continue;
    const key = k.slice(2);
    if (!ALL_KEYS.includes(key)) return { error: [400, `Unknown column: ${key}`] };
    if (!allowed.has(key)) return { error: [403, 'Column not permitted'] };
    if (String(v).trim() !== '') filters.push({ key, value: String(v) });
  }
  let sort = null;
  if (query.sort) {
    const [key, dirRaw] = String(query.sort).split(':');
    const dir = (dirRaw || 'asc').toLowerCase();
    if (!ALL_KEYS.includes(key)) return { error: [400, `Unknown column: ${key}`] };
    if (!allowed.has(key)) return { error: [403, 'Column not permitted'] };
    if (!['asc', 'desc'].includes(dir)) return { error: [400, 'Sort direction must be asc or desc'] };
    sort = { key, dir };
  }
  return { cols, filters, sort };
}

function applyQuery(rows, { filters, sort }) {
  let out = rows;
  for (const f of filters) {
    const col = COLUMNS.find((c) => c.key === f.key);
    if (col.type === 'text') {
      const needle = f.value.toLocaleLowerCase('tr');
      out = out.filter((r) => String(r[f.key]).toLocaleLowerCase('tr').includes(needle));
    } else {
      out = out.filter((r) => String(r[f.key]) === f.value);
    }
  }
  if (sort) {
    const col = COLUMNS.find((c) => c.key === sort.key);
    const m = sort.dir === 'asc' ? 1 : -1;
    out = [...out].sort((a, b) => {
      const x = a[sort.key];
      const y = b[sort.key];
      const cmp = col.type === 'number' ? x - y : String(x).localeCompare(String(y), 'tr');
      return cmp !== 0 ? cmp * m : a.orderId - b.orderId;
    });
  }
  return out;
}

// ---------- auth ----------
function auth(req, res, next) {
  // An explicit Authorization header wins over the browser cookie.
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  const token = bearer || req.cookies.session;
  const username = token && state.sessions.get(token);
  const user = username && USERS.find((u) => u.username === username);
  if (!user) return httpError(res, 401, 'Not authenticated');
  req.user = user;
  return next();
}
function requireAdmin(req, res, next) {
  if (!roleOf(req.user).isAdmin) return httpError(res, 403, 'Admin only');
  return next();
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = USERS.find((u) => u.username === username && u.password === password);
  if (!user) return httpError(res, 401, 'Invalid username or password');
  const token = crypto.randomBytes(24).toString('hex');
  state.sessions.set(token, user.username);
  res.cookie('session', token, { httpOnly: true, sameSite: 'lax' });
  return res.json({ token, user: publicUser(user) });
});
app.post('/api/auth/logout', auth, (req, res) => {
  state.sessions.delete(req.cookies.session);
  res.clearCookie('session');
  res.json({ ok: true });
});
function publicUser(u) {
  const r = state.roles[u.role];
  return {
    username: u.username, name: u.name, email: u.email, role: u.role, region: u.region,
    permissions: { canExport: r.canExport, canSchedule: r.canSchedule, canScheduleForOthers: r.canScheduleForOthers, isAdmin: r.isAdmin },
  };
}
app.get('/api/me', auth, (req, res) => res.json(publicUser(req.user)));

// ---------- reports ----------
app.get('/api/reports', auth, (req, res) => res.json(REPORTS));
function report(req, res, next) {
  const r = REPORTS.find((x) => x.id === req.params.id);
  if (!r) return httpError(res, 404, 'Report not found');
  req.report = r;
  return next();
}
app.get('/api/reports/:id/meta', auth, report, (req, res) => {
  res.json({ ...req.report, columns: visibleColumns(req.user) });
});
app.get('/api/reports/:id/rows', auth, report, (req, res) => {
  const q = parseQuery(req.user, req.query);
  if (q.error) return httpError(res, ...q.error);
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || '25', 10) || 25));
  const all = applyQuery(rowsFor(req.user), q);
  const rows = all.slice((page - 1) * pageSize, page * pageSize).map((r) => project(r, q.cols));
  return res.json({ total: all.length, page, pageSize, rows });
});

async function buildExport(user, query, format) {
  const q = parseQuery(user, query);
  if (q.error) return { error: q.error };
  const rows = applyQuery(rowsFor(user), q).map((r) => project(r, q.cols));
  if (format === 'csv') {
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [q.cols.map((c) => esc(c.label)).join(',')];
    for (const r of rows) lines.push(q.cols.map((c) => esc(r[c.key])).join(','));
    return { body: Buffer.from(`\uFEFF${lines.join('\n')}\n`, 'utf8'), rows, cols: q.cols, mime: 'text/csv; charset=utf-8' };
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sales Orders');
  ws.columns = q.cols.map((c) => ({ header: c.label, key: c.key, width: 16 }));
  for (const r of rows) ws.addRow(r);
  q.cols.forEach((c, i) => {
    if (['unitPrice', 'amount'].includes(c.key)) ws.getColumn(i + 1).numFmt = '#,##0.00';
    if (c.key === 'margin') ws.getColumn(i + 1).numFmt = '0.0';
  });
  ws.getRow(1).font = { bold: true };
  const body = Buffer.from(await wb.xlsx.writeBuffer());
  return { body, rows, cols: q.cols, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
}

app.get('/api/reports/:id/export', auth, report, async (req, res) => {
  if (!roleOf(req.user).canExport) return httpError(res, 403, 'Export not permitted for your role');
  const format = String(req.query.format || 'csv');
  if (!['csv', 'xlsx'].includes(format)) return httpError(res, 400, 'format must be csv or xlsx');
  const out = await buildExport(req.user, req.query, format);
  if (out.error) return httpError(res, ...out.error);
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', out.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${req.report.id}_${today}.${format}"`);
  return res.send(out.body);
});

// ---------- schedules ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function validateSchedule(body, user) {
  const errors = {};
  const { reportId, time, frequency, format, recipients } = body || {};
  if (!REPORTS.some((r) => r.id === reportId)) errors.reportId = 'Unknown report';
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time || ''));
  if (!m) errors.time = 'Use the HH:MM format, e.g. 09:30';
  else {
    const minutes = Number(m[1]) * 60 + Number(m[2]);
    if (minutes < 7 * 60 || minutes > 22 * 60) errors.time = 'Pick a time between 07:00 and 22:00';
    else if (Number(m[2]) % 15 !== 0) errors.time = 'Minutes must be :00, :15, :30 or :45';
  }
  if (!['daily', 'weekly', 'monthly'].includes(frequency)) errors.frequency = 'Choose daily, weekly or monthly';
  if (!['csv', 'xlsx'].includes(format)) errors.format = 'Choose CSV or XLSX';
  if (!Array.isArray(recipients) || recipients.length === 0) errors.recipients = 'Add at least one recipient';
  else if (recipients.some((r) => !EMAIL_RE.test(r))) errors.recipients = 'One or more e-mail addresses are invalid';
  else if (!roleOf(user).canScheduleForOthers && recipients.some((r) => r !== user.email)) {
    return { forbidden: 'You can only schedule reports for yourself' };
  }
  return Object.keys(errors).length ? { errors } : {};
}

app.get('/api/schedules', auth, (req, res) => {
  const isAdmin = roleOf(req.user).isAdmin;
  res.json(state.schedules.filter((s) => isAdmin || s.owner === req.user.username));
});
app.post('/api/schedules', auth, (req, res) => {
  if (!roleOf(req.user).canSchedule) return httpError(res, 403, 'Scheduling not permitted for your role');
  const v = validateSchedule(req.body, req.user);
  if (v.forbidden) return httpError(res, 403, v.forbidden);
  if (v.errors) return httpError(res, 422, 'Validation failed', v.errors);
  const { reportId, time, frequency, format, recipients, filters = {} } = req.body;
  const s = {
    id: state.seq++, reportId, time, frequency, format, recipients, filters,
    owner: req.user.username, createdAt: new Date().toISOString(),
  };
  state.schedules.push(s);
  return res.status(201).json(s);
});
app.delete('/api/schedules/:sid', auth, (req, res) => {
  const s = state.schedules.find((x) => x.id === Number(req.params.sid));
  if (!s) return httpError(res, 404, 'Schedule not found');
  if (s.owner !== req.user.username && !roleOf(req.user).isAdmin) return httpError(res, 403, 'Not your schedule');
  state.schedules = state.schedules.filter((x) => x !== s);
  return res.status(204).end();
});
app.post('/api/schedules/:sid/send', auth, async (req, res) => {
  const s = state.schedules.find((x) => x.id === Number(req.params.sid));
  if (!s) return httpError(res, 404, 'Schedule not found');
  if (s.owner !== req.user.username && !roleOf(req.user).isAdmin) return httpError(res, 403, 'Not your schedule');
  const owner = USERS.find((u) => u.username === s.owner);
  const query = Object.fromEntries(Object.entries(s.filters).map(([k, v]) => [`f.${k}`, v]));
  const out = await buildExport(owner, query, s.format);
  if (out.error) return httpError(res, ...out.error);
  const msg = {
    id: state.seq++, scheduleId: s.id, to: s.recipients, sentAt: new Date().toISOString(),
    subject: `Scheduled report: Sales Orders (${s.frequency})`,
    attachment: { filename: `${s.reportId}.${s.format}`, columns: out.cols.map((c) => c.label), rowCount: out.rows.length, base64: out.body.toString('base64') },
    preview: out.rows.slice(0, 5),
  };
  state.outbox.push(msg);
  return res.status(202).json({ queued: true, messageId: msg.id });
});

// ---------- admin ----------
app.get('/api/roles', auth, requireAdmin, (req, res) => res.json({ columns: COLUMNS, roles: state.roles }));
app.put('/api/roles/:role/columns', auth, requireAdmin, (req, res) => {
  const role = state.roles[req.params.role];
  if (!role) return httpError(res, 404, 'Role not found');
  const cols = req.body && req.body.columns;
  if (!Array.isArray(cols) || cols.some((c) => !ALL_KEYS.includes(c))) return httpError(res, 422, 'columns must be a list of known column keys');
  if (role.isAdmin && cols.length !== ALL_KEYS.length) return httpError(res, 422, 'The admin role always keeps every column');
  role.columns = ALL_KEYS.filter((k) => cols.includes(k));
  return res.json(role);
});

// ---------- test-only hooks ----------
if (TEST_MODE) {
  app.post('/api/__test__/reset', (req, res) => { resetState(); res.json({ ok: true }); });
  app.get('/api/__test__/outbox', (req, res) => res.json(state.outbox));
}

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Reporting Portal running on http://localhost:${PORT}${TEST_MODE ? ' (TEST_MODE)' : ''}`);
});
