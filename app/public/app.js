'use strict';
/* Minimal vanilla SPA for the demo Reporting Portal. Hash routes: #/login, #/reports, #/reports/:id, #/schedules, #/admin/roles */
(function () {
  const app = document.getElementById('app');
  const topbar = document.querySelector('[data-testid="topbar"]');
  let me = null;

  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  };

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (res.status === 401 && !path.startsWith('/api/auth')) { location.hash = '#/login'; throw new Error('Not authenticated'); }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) { const err = new Error((data && data.error) || `Request failed (${res.status})`); err.status = res.status; err.details = data && data.details; throw err; }
    return data;
  }

  function toast(msg) {
    const t = document.querySelector('[data-testid="toast"]');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3000);
  }

  // ---------- login ----------
  function renderLogin() {
    topbar.hidden = true;
    const err = h('p', { class: 'error', role: 'alert', 'data-testid': 'login-error', hidden: true });
    const form = h('form', { class: 'card login', 'aria-labelledby': 'login-title', onsubmit: async (e) => {
      e.preventDefault();
      err.hidden = true;
      try {
        await api('/api/auth/login', { method: 'POST', body: { username: form.username.value.trim(), password: form.password.value } });
        location.hash = '#/reports';
      } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    } },
    h('h1', { id: 'login-title', text: 'Sign in' }),
    h('label', { for: 'username', text: 'Username' }), h('input', { id: 'username', name: 'username', autocomplete: 'username', required: true }),
    h('label', { for: 'password', text: 'Password' }), h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true }),
    err,
    h('p', {}, h('button', { class: 'primary', type: 'submit', text: 'Sign in' })));
    app.replaceChildren(form);
  }

  // ---------- reports list ----------
  async function renderReports() {
    const reports = await api('/api/reports');
    app.replaceChildren(h('section', { class: 'card' },
      h('h1', { text: 'Reports' }),
      h('ul', { 'data-testid': 'report-list' }, reports.map((r) => h('li', {},
        h('a', { href: `#/reports/${r.id}`, 'data-testid': `report-link-${r.id}`, text: r.name }), ' — ', r.description)))));
  }

  // ---------- report / data table ----------
  async function renderReport(id) {
    const meta = await api(`/api/reports/${id}/meta`);
    const st = { page: 1, pageSize: 25, sort: null, filters: {} };
    const has = (k) => meta.columns.some((c) => c.key === k);

    const banner = h('div', { class: 'banner', role: 'alert', 'data-testid': 'error-banner', hidden: true },
      h('span', { 'data-testid': 'error-message' }), h('button', { type: 'button', 'data-testid': 'retry', text: 'Retry', onclick: () => load() }));
    const thead = h('thead'); const tbody = h('tbody', { 'data-testid': 'table-body' });
    const summary = h('p', { 'data-testid': 'row-summary', 'aria-live': 'polite' });
    const prev = h('button', { type: 'button', 'data-testid': 'prev-page', text: 'Previous', onclick: () => { st.page -= 1; load(); } });
    const next = h('button', { type: 'button', 'data-testid': 'next-page', text: 'Next', onclick: () => { st.page += 1; load(); } });
    const pageLabel = h('span', { 'data-testid': 'page-label' });

    const filterField = (key, label, control) => h('div', {}, h('label', { for: `filter-${key}`, text: label }), control);
    const onFilter = (key) => (e) => { st.filters[key] = e.target.value; st.page = 1; load(); };
    const filters = [];
    if (has('customer')) filters.push(filterField('customer', 'Customer contains', h('input', { id: 'filter-customer', 'data-testid': 'filter-customer', onchange: onFilter('customer') })));
    if (has('status')) filters.push(filterField('status', 'Status', h('select', { id: 'filter-status', 'data-testid': 'filter-status', onchange: onFilter('status') },
      h('option', { value: '', text: 'All' }), ['Open', 'Shipped', 'Invoiced', 'Cancelled'].map((s) => h('option', { value: s, text: s })))));
    if (has('category')) filters.push(filterField('category', 'Category', h('select', { id: 'filter-category', 'data-testid': 'filter-category', onchange: onFilter('category') },
      h('option', { value: '', text: 'All' }), ['Hardware', 'Software', 'Services'].map((s) => h('option', { value: s, text: s })))));
    const pageSizeSel = h('select', { id: 'page-size', 'data-testid': 'page-size', onchange: (e) => { st.pageSize = Number(e.target.value); st.page = 1; load(); } },
      [10, 25, 50, 100].map((n) => h('option', { value: n, text: n, selected: n === 25 })));
    filters.push(h('div', {}, h('label', { for: 'page-size', text: 'Rows per page' }), pageSizeSel));

    const query = (extra = {}) => {
      const p = new URLSearchParams({ page: st.page, pageSize: st.pageSize, ...extra });
      if (st.sort) p.set('sort', `${st.sort.key}:${st.sort.dir}`);
      for (const [k, v] of Object.entries(st.filters)) if (v) p.set(`f.${k}`, v);
      return p;
    };

    const actions = [];
    if (me.permissions.canExport) {
      for (const fmt of ['csv', 'xlsx']) {
        actions.push(h('button', { type: 'button', 'data-testid': `export-${fmt}`, text: `Export ${fmt.toUpperCase()}`, onclick: () => {
          const p = query({ format: fmt }); p.delete('page'); p.delete('pageSize');
          const a = h('a', { href: `/api/reports/${id}/export?${p}`, download: '' }); document.body.append(a); a.click(); a.remove();
        } }));
      }
    }
    if (me.permissions.canSchedule) actions.push(h('button', { type: 'button', class: 'primary', 'data-testid': 'open-schedule', text: 'Schedule…', onclick: () => openScheduleDialog(id, { ...st.filters }) }));

    function renderHead() {
      thead.replaceChildren(h('tr', {}, meta.columns.map((c) => {
        const active = st.sort && st.sort.key === c.key;
        const ariaSort = active ? (st.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
        return h('th', { scope: 'col', 'aria-sort': ariaSort, 'data-testid': `col-${c.key}` },
          h('button', { type: 'button', 'data-testid': `sort-${c.key}`, onclick: () => {
            st.sort = !active ? { key: c.key, dir: 'asc' } : st.sort.dir === 'asc' ? { key: c.key, dir: 'desc' } : null;
            st.page = 1; load();
          } }, c.label, active ? (st.sort.dir === 'asc' ? ' ▲' : ' ▼') : ''));
      })));
    }

    async function load() {
      banner.hidden = true;
      renderHead();
      try {
        const data = await api(`/api/reports/${id}/rows?${query()}`);
        tbody.replaceChildren(...data.rows.map((r) => h('tr', { 'data-testid': 'row' },
          meta.columns.map((c) => h('td', { class: c.type === 'number' ? 'num' : null, 'data-col': c.key, text: r[c.key] })))));
        const from = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
        const to = Math.min(data.page * data.pageSize, data.total);
        summary.textContent = data.total === 0 ? 'No rows match your filters' : `Showing ${from}–${to} of ${data.total}`;
        const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
        pageLabel.textContent = `Page ${data.page} of ${pages}`;
        prev.disabled = data.page <= 1; next.disabled = data.page >= pages;
      } catch (ex) {
        tbody.replaceChildren();
        banner.querySelector('[data-testid="error-message"]').textContent = `Could not load data: ${ex.message}`;
        banner.hidden = false;
      }
    }

    app.replaceChildren(h('section', { class: 'card' },
      h('h1', { 'data-testid': 'report-title', text: meta.name }),
      h('p', { class: 'hint', text: meta.description }),
      h('div', { class: 'toolbar' }, filters, h('div', {}, actions)),
      banner,
      h('div', { class: 'table-wrap' }, h('table', { 'data-testid': 'data-table' }, h('caption', { class: 'hint', text: `${meta.name} data` }), thead, tbody)),
      h('div', { class: 'pager' }, prev, pageLabel, next, summary)));
    await load();
  }

  // ---------- schedule dialog ----------
  function openScheduleDialog(reportId, filters) {
    const fieldErr = (k) => h('p', { class: 'error', id: `error-${k}`, 'data-testid': `error-${k}`, hidden: true });
    const errs = { time: fieldErr('time'), frequency: fieldErr('frequency'), format: fieldErr('format'), recipients: fieldErr('recipients') };
    const formErr = h('p', { class: 'error', role: 'alert', 'data-testid': 'schedule-error', hidden: true });
    const dlg = h('dialog', { 'data-testid': 'schedule-dialog', 'aria-labelledby': 'schedule-title' });
    const form = h('form', { onsubmit: async (e) => {
      e.preventDefault();
      Object.values(errs).forEach((x) => { x.hidden = true; }); formErr.hidden = true;
      const body = {
        reportId, filters, time: form.time.value.trim(), frequency: form.frequency.value, format: form.format.value,
        recipients: form.recipients.value.split(',').map((s) => s.trim()).filter(Boolean),
      };
      try {
        const s = await api('/api/schedules', { method: 'POST', body });
        dlg.close(); dlg.remove(); toast(`Schedule #${s.id} created`);
      } catch (ex) {
        if (ex.details) {
          for (const [k, msg] of Object.entries(ex.details)) {
            if (errs[k]) { errs[k].textContent = msg; errs[k].hidden = false; }
          }
        } else {
          formErr.textContent = ex.message; formErr.hidden = false;
        }
      }
    } },
    h('h2', { id: 'schedule-title', text: 'Schedule report' }),
    h('label', { for: 'sched-time', text: 'Send time (HH:MM)' }),
    h('input', { id: 'sched-time', name: 'time', 'data-testid': 'schedule-time', placeholder: '09:30', 'aria-describedby': 'time-hint error-time' }),
    h('p', { class: 'hint', id: 'time-hint', text: 'Between 07:00 and 22:00, in 15-minute steps.' }), errs.time,
    h('label', { for: 'sched-frequency', text: 'Frequency' }),
    h('select', { id: 'sched-frequency', name: 'frequency', 'data-testid': 'schedule-frequency' }, ['daily', 'weekly', 'monthly'].map((f) => h('option', { value: f, text: f[0].toUpperCase() + f.slice(1) }))), errs.frequency,
    h('label', { for: 'sched-format', text: 'Format' }),
    h('select', { id: 'sched-format', name: 'format', 'data-testid': 'schedule-format' }, h('option', { value: 'xlsx', text: 'XLSX' }), h('option', { value: 'csv', text: 'CSV' })), errs.format,
    h('label', { for: 'sched-recipients', text: 'Recipients (comma separated)' }),
    h('input', { id: 'sched-recipients', name: 'recipients', 'data-testid': 'schedule-recipients', value: me.email, readonly: !me.permissions.canScheduleForOthers }), errs.recipients,
    formErr,
    h('p', { class: 'toolbar' },
      h('button', { type: 'button', 'data-testid': 'schedule-cancel', text: 'Cancel', onclick: () => { dlg.close(); dlg.remove(); } }),
      h('button', { type: 'submit', class: 'primary', 'data-testid': 'schedule-save', text: 'Save schedule' })));
    dlg.append(form); document.body.append(dlg); dlg.showModal();
  }

  // ---------- schedules ----------
  async function renderSchedules() {
    const list = await api('/api/schedules');
    const rows = list.map((s) => h('tr', { 'data-testid': `schedule-row-${s.id}` },
      h('td', { text: s.id }), h('td', { text: s.reportId }), h('td', { text: s.frequency }), h('td', { text: s.time }),
      h('td', { text: s.format.toUpperCase() }), h('td', { text: s.recipients.join(', ') }), h('td', { text: s.owner }),
      h('td', {},
        h('button', { type: 'button', 'data-testid': `send-${s.id}`, text: 'Send now', onclick: async () => { await api(`/api/schedules/${s.id}/send`, { method: 'POST' }); toast('Report queued for delivery'); } }),
        ' ',
        h('button', { type: 'button', 'data-testid': `delete-${s.id}`, text: 'Delete', onclick: () => confirmDelete(s) }))));
    app.replaceChildren(h('section', { class: 'card' }, h('h1', { text: 'Scheduled reports' }),
      list.length === 0 ? h('p', { 'data-testid': 'schedules-empty', text: 'No scheduled reports yet.' })
        : h('table', { 'data-testid': 'schedules-table' }, h('thead', {}, h('tr', {}, ['ID', 'Report', 'Frequency', 'Time', 'Format', 'Recipients', 'Owner', 'Actions'].map((x) => h('th', { scope: 'col', text: x })))), h('tbody', {}, rows))));
  }
  function confirmDelete(s) {
    const dlg = h('dialog', { 'data-testid': 'confirm-dialog', 'aria-labelledby': 'confirm-title' },
      h('h2', { id: 'confirm-title', text: `Delete schedule #${s.id}?` }),
      h('p', { text: 'Recipients will stop receiving this report.' }),
      h('p', { class: 'toolbar' },
        h('button', { type: 'button', 'data-testid': 'confirm-cancel', text: 'Cancel', onclick: () => { dlg.close(); dlg.remove(); } }),
        h('button', { type: 'button', class: 'primary', 'data-testid': 'confirm-ok', text: 'Delete', onclick: async () => {
          await api(`/api/schedules/${s.id}`, { method: 'DELETE' }); dlg.close(); dlg.remove(); toast('Schedule deleted'); renderSchedules();
        } })));
    document.body.append(dlg); dlg.showModal();
  }

  // ---------- admin ----------
  async function renderRoles() {
    if (!me.permissions.isAdmin) { app.replaceChildren(h('section', { class: 'card', 'data-testid': 'forbidden' }, h('h1', { text: 'Access denied' }), h('p', { text: 'Only administrators can manage roles.' }))); return; }
    const { columns, roles } = await api('/api/roles');
    const names = Object.keys(roles);
    const boxes = {};
    const table = h('table', { class: 'roles', 'data-testid': 'roles-table' },
      h('caption', { class: 'hint', text: 'Column permissions per role' }),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Column' }), names.map((n) => h('th', { scope: 'col', text: n })))),
      h('tbody', {}, columns.map((c) => h('tr', {}, h('th', { scope: 'row', text: c.label }), names.map((n) => {
        const cb = h('input', { type: 'checkbox', 'aria-label': `${n} can see ${c.label}`, 'data-testid': `perm-${n}-${c.key}`, checked: roles[n].columns.includes(c.key), disabled: roles[n].isAdmin });
        (boxes[n] = boxes[n] || {})[c.key] = cb;
        return h('td', {}, cb);
      })))));
    const saves = names.filter((n) => !roles[n].isAdmin).map((n) => h('button', { type: 'button', class: 'primary', 'data-testid': `save-${n}`, text: `Save ${n}`, onclick: async () => {
      const cols = Object.entries(boxes[n]).filter(([, cb]) => cb.checked).map(([k]) => k);
      await api(`/api/roles/${n}/columns`, { method: 'PUT', body: { columns: cols } }); toast(`Permissions saved for ${n}`);
    } }));
    app.replaceChildren(h('section', { class: 'card' }, h('h1', { text: 'Roles & column permissions' }), h('div', { class: 'table-wrap' }, table), h('p', { class: 'toolbar' }, saves)));
  }

  // ---------- router ----------
  async function route() {
    const hash = location.hash || '#/reports';
    if (hash === '#/login') { me = null; renderLogin(); return; }
    try { me = await api('/api/me'); } catch { return; }
    topbar.hidden = false;
    topbar.querySelector('[data-testid="current-user"]').textContent = `${me.name} · ${me.role}${me.region ? ` · ${me.region}` : ''}`;
    topbar.querySelector('[data-testid="nav-admin"]').hidden = !me.permissions.isAdmin;
    const m = /^#\/reports\/([\w-]+)$/.exec(hash);
    if (m) await renderReport(m[1]);
    else if (hash === '#/schedules') await renderSchedules();
    else if (hash === '#/admin/roles') await renderRoles();
    else await renderReports();
    app.focus();
  }
  document.querySelector('[data-testid="logout"]').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); location.hash = '#/login'; });
  window.addEventListener('hashchange', route);
  route();
})();
