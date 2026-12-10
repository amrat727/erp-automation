import { test, expect } from '../_helpers/api-fixtures';
import { LIST_ENDPOINTS } from '../_helpers/endpoints';

// Every data endpoint must refuse a caller with no token or a bad token. Read-only (GET only).

for (const ep of LIST_ENDPOINTS) {
  test(`no token -> 401: GET ${ep.path}`, async ({ anon }) => {
    const res = await anon.get(ep.path);
    expect(res.status(), 'must not return data without login').toBe(401);
    expect(await res.text()).not.toMatch(/"companyCode"|"agentName"|"userName"/);
  });
}

test('a made-up token is refused', async () => {
  const { request } = await import('@playwright/test');
  const { API_BASE } = await import('../../../env');
  const ctx = await request.newContext({ baseURL: API_BASE + '/', extraHTTPHeaders: { Authorization: 'Bearer not.a.real.token' } });
  for (const p of ['supplier/suppliers?page=1&pageSize=1', 'agent/agents?page=1&pageSize=1', 'reservations?page=1&pageSize=1']) {
    expect((await ctx.get(p)).status(), p).toBe(401);
  }
  await ctx.dispose();
});

test('a token with its signature cut off is refused', async ({ api }) => {
  const { request } = await import('@playwright/test');
  const { API_BASE } = await import('../../../env');
  const [h, p] = api.token.split('.');
  const ctx = await request.newContext({ baseURL: API_BASE + '/', extraHTTPHeaders: { Authorization: `Bearer ${h}.${p}.` } });
  expect((await ctx.get('supplier/suppliers?page=1&pageSize=1')).status()).toBe(401);
  await ctx.dispose();
});

test('errors are JSON/plain - no stack trace or server paths leak', async ({ api }) => {
  const res = await api.get('/supplier/suppliers?page=abc&pageSize=-5');
  const text = await res.text();
  expect(text).not.toMatch(/at [A-Za-z_.]+\(|System\.|StackTrace|\.cs:line|C:\\/);
});
