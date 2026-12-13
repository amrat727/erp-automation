import fs from 'fs';
import path from 'path';
import { test, expect } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

/*
 * Core > Company - API checks for the logged-in company as COMPANY ADMIN. SAVES data: off unless ALLOW_DMC_WRITES=1 (read-only checks: api-core-company-reads.spec.ts).

 * INCIDENT 30 Nov: a check that sent isActive=false for the OWN company DEACTIVATED the whole (old Sandbox) tenant (HTTP 200) and only a Platform admin can undo it.
 * Never send isActive=false for the own company again. SAFETY: only the admin's OWN company record is touched - it is never deactivated or deleted, no other company is
 * written, and the original values are PUT back in afterAll even when a check fails. Creating / listing companies is
 * a Platform-admin job (not covered here: no Platform login in the suite yet).
 */
const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '../_helpers/swagger.json'), 'utf-8'));
const UPDATE_KEYS = Object.keys(spec.components.schemas.UpdateCompanyDto.properties);
const BASE = '/core/Companies';
skipUnlessWritesAllowed();

test.describe.serial('Core API: Company (own company)', () => {
  let mine: any;
  let original: any;
  const body = (over: object = {}) => ({ ...original, ...over });

  test.beforeAll(async ({ api }) => {
    mine = await (await api.get(`${BASE}/mine`)).json();
    original = Object.fromEntries(UPDATE_KEYS.map(k => [k, mine[k] ?? null]));
    original.isActive = true;
    original.permissionOverrides = mine.permissionOverrides ?? {};
  });
  test.afterAll(async ({ api }) => {
    const now = await (await api.get(`${BASE}/mine`)).json();
    if (UPDATE_KEYS.some(k => JSON.stringify(now[k] ?? null) !== JSON.stringify(original[k]) && k !== 'permissionOverrides')) await api.send('PUT', `${BASE}/${mine.id}`, original);
  });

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

  test('another company cannot be read or changed (403/404, no data)', async ({ api }) => {
    for (const id of [1, 3, 999999999]) {
      if (id === mine.id) continue;
      const g = await api.get(`${BASE}/${id}`);
      expect([403, 404], `GET company ${id}`).toContain(g.status());
      expect(await g.text()).not.toMatch(/"code"|"email"/);
      const p = await api.send('PUT', `${BASE}/${id}`, { ...original, description: 'Inbound tours, hotels and transfers across the UAE' });
      expect(p.status(), `PUT company ${id} must not succeed`).toBeGreaterThanOrEqual(400);
      expect(p.status()).toBeLessThan(500);
      expect([403, 404], `GET payment-settings ${id}`).toContain((await api.get(`${BASE}/${id}/payment-settings`)).status());
    }
  });

  test('the company admin cannot list, create or delete companies', async ({ api }) => {
    expect((await api.get(`${BASE}?page=1&pageSize=5`)).status(), 'list').toBe(403);
    const created = await api.post(BASE, { code: 'GHT', name: 'Gulf Horizon Tourism LLC' });      // incomplete on purpose: nothing real can be made
    expect(created.status(), 'create').toBeGreaterThanOrEqual(400);
    expect([403, 404]).toContain((await api.send('DELETE', `${BASE}/999999999`)).status());
  });

  test('saving the company with its own unchanged values works and changes nothing', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${mine.id}`, body());
    expect(res.status(), await res.text()).toBeLessThan(300);
    const now = await (await api.get(`${BASE}/mine`)).json();
    for (const k of UPDATE_KEYS.filter(k => k !== 'permissionOverrides')) expect(now[k] ?? null, k).toEqual(original[k]);
    expect(now.isActive).toBe(true);
  });

  test('edit: the description changes and is restored afterwards', async ({ api }) => {
    const marker = 'Inbound DMC for the UAE - hotels, transfers, desert safaris and city tours';
    expect((await api.send('PUT', `${BASE}/${mine.id}`, body({ description: marker }))).status()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/mine`)).json()).description).toBe(marker);
    expect((await api.send('PUT', `${BASE}/${mine.id}`, body())).status()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/mine`)).json()).description).toBe(original.description);
  });
});

// Separate (not serial). Anything wrongly SAVED is put back to the original values and reported as a failure.
test.describe('Core API: Company - values that must be refused (BUG if it saves)', () => {
  const cases: [string, (m: any) => object][] = [
    ['an email that is not an email', () => ({ email: 'not-an-email' })],
    ['an empty company name', () => ({ name: '' })],
    ['fewer licenses than are in use', m => ({ noOfLicense: Math.max(0, m.licenseConsumed - 1) })],
    ['a negative number of licenses', () => ({ noOfLicense: -5 })],
    ['a company name over 150 characters', () => ({ name: 'Destination Management Services '.repeat(6) })],
  ];
  for (const [label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const mine = await (await api.get(`${BASE}/mine`)).json();
      const original = Object.fromEntries(UPDATE_KEYS.map(k => [k, mine[k] ?? null]));
      original.isActive = true;
      original.permissionOverrides = mine.permissionOverrides ?? {};
      const res = await api.send('PUT', `${BASE}/${mine.id}`, { ...original, ...over(mine) });
      const now = await (await api.get(`${BASE}/mine`)).json();
      const changed = UPDATE_KEYS.filter(k => k !== 'permissionOverrides' && JSON.stringify(now[k] ?? null) !== JSON.stringify(original[k]));
      if (changed.length) await api.send('PUT', `${BASE}/${mine.id}`, original);     // put everything back
      expect(changed, `${label}: HTTP ${res.status()} - saved fields: ${changed.join(', ')}`).toEqual([]);
    });
  }
});
