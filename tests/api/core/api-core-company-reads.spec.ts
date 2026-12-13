import { test, expect } from '../_helpers/api-fixtures';

/*
 * Core > Company - READ-ONLY copy of api-core-company.spec.ts, safe for a company with real data (DMC).
 * Only GET calls: nothing is saved, edited or deleted. The write / "must be refused" checks stay in
 * api-core-company.spec.ts, which must only run on a test company.
 */
const BASE = '/core/Companies';

test.describe('Core API: Company (own company) - reads', () => {
  let mine: any;
  test.beforeAll(async ({ api }) => { mine = await (await api.get(`${BASE}/mine`)).json(); });

  test('mine: has the company details and the right code', async () => {
    for (const k of ['id', 'code', 'name', 'email', 'isActive', 'noOfLicense', 'licenseConsumed', 'licenseAvailable']) expect(mine, k).toHaveProperty(k);
    expect(mine.code.toLowerCase()).toBe(process.env.ERP_COMPANY_CODE!.toLowerCase());
    expect(mine.isActive).toBe(true);
  });

  test('licenses add up: available = total - consumed, never negative', async () => {
    expect(mine.licenseAvailable).toBe(mine.noOfLicense - mine.licenseConsumed);
    expect(mine.licenseAvailable).toBeGreaterThanOrEqual(0);
  });

  test('licenses consumed = the number of ACTIVE users of the company', async ({ api }) => {
    const users = (await (await api.get('/core/application/users?page=1&pageSize=1000&IsActive=true')).json()).items;
    expect(mine.licenseConsumed, `active users: ${users.map((u: any) => u.userName).join(', ')}`).toBe(users.length);
  });

  test('get by id returns the same company as "mine"', async ({ api }) => {
    const res = await api.get(`${BASE}/${mine.id}`);
    expect(res.status()).toBe(200);
    const c = await res.json();
    for (const k of ['id', 'code', 'name', 'email', 'noOfLicense']) expect(c[k], k).toEqual(mine[k]);
  });

  test('the settings pages answer 200: providers, payment settings, portal, agent credit, supplier connections', async ({ api }) => {
    for (const p of [`${BASE}/${mine.id}/providers`, `${BASE}/${mine.id}/payment-settings`, `${BASE}/${mine.id}/portal`, `/core/companies/${mine.id}/agent-credit`, `/core/companies/${mine.id}/supplier-connections`]) {
      const res = await api.get(p);
      expect(res.status(), p).toBe(200);
      expect(res.headers()['content-type'], p).toContain('json');
    }
  });

  test('another company cannot be read (403/404, no data)', async ({ api }) => {
    for (const id of [1, 2, 3, 999999999]) {
      if (id === mine.id) continue;
      const g = await api.get(`${BASE}/${id}`);
      expect([403, 404], `GET company ${id}`).toContain(g.status());
      expect(await g.text()).not.toMatch(/"code"|"email"/);
      expect([403, 404], `GET payment-settings ${id}`).toContain((await api.get(`${BASE}/${id}/payment-settings`)).status());
    }
  });

  test('the company admin cannot list companies (403)', async ({ api }) => {
    expect((await api.get(`${BASE}?page=1&pageSize=5`)).status()).toBe(403);
  });
});
