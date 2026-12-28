import { test, expect } from '../../src/fixtures/test';
import { ALL_PERSONAS } from '../../src/data/personas';
import { REPORT_ID } from '../../src/data/columns';

test.describe('Authentication API @api @smoke', () => {
  for (const persona of ALL_PERSONAS) {
    test(`${persona.key} gets a session and the permissions of their role`, async ({ request }) => {
      const res = await request.post('/api/auth/login', {
        data: { username: persona.username, password: persona.password },
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.token).toMatch(/^[a-f0-9]{48}$/);
      expect(body.user).toMatchObject({ email: persona.email, region: persona.region });
      const { columns: _columns, ...flags } = persona.expected;
      expect(body.user.permissions).toEqual(flags);
    });
  }

  test('a wrong password is rejected without revealing which field was wrong', async ({ request }) => {
    const res = await request.post('/api/auth/login', { data: { username: 'emea.analyst', password: 'wrong' } });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ error: 'Invalid username or password' });
  });

  const protectedEndpoints = [
    ['GET', '/api/me'],
    ['GET', '/api/reports'],
    ['GET', `/api/reports/${REPORT_ID}/rows`],
    ['GET', `/api/reports/${REPORT_ID}/export?format=csv`],
    ['POST', '/api/orders'],
    ['DELETE', '/api/orders/100000'],
    ['GET', '/api/roles'],
  ] as const;

  for (const [method, url] of protectedEndpoints) {
    test(`${method} ${url} requires a session`, async ({ request }) => {
      const res = await request.fetch(url, { method });
      expect(res.status()).toBe(401);
    });
  }

  test('a session stops working after sign-out', async ({ request }) => {
    const login = await request.post('/api/auth/login', { data: { username: 'apac.viewer', password: 'Viewer#2026' } });
    const { token } = await login.json();
    const headers = { Authorization: `Bearer ${token}` };
    expect((await request.get('/api/me', { headers })).status()).toBe(200);
    expect((await request.post('/api/auth/logout')).status()).toBe(200);
    // The cookie is cleared, and the bearer token of the same session must be rejected as well.
    expect((await request.get('/api/me')).status()).toBe(401);
    expect((await request.get('/api/me', { headers })).status()).toBe(401);
  });
});
