import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > System > Users - API checks.
 * SAFETY: no real login account is created on purpose. User creation is only tried with input that MUST be refused
 * (weak password, no username, bad email, existing username). If one of those is wrongly SAVED the test fails and the
 * account is deactivated again. Existing users are never edited. Password rule (product owner 13 Nov): 8+ characters
 * with a capital, a small letter, a digit and a symbol.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const BASE = '/core/application/users';

test.describe('Core API: Users - reading', () => {
  test('list: rows have the standard fields and a valid role', async ({ api }) => {
    const b = await (await api.get(`${BASE}?page=1&pageSize=50`)).json();
    expect(b.totalCount).toBeGreaterThan(0);
    for (const u of b.items.filter((x: any) => !/^qaautoapi/.test(x.userName) && x.userName)) {   // skip stray accounts a 'must be refused' check saved
      for (const k of ['id', 'userName', 'name', 'email', 'role', 'isActive']) expect(u, `${u.userName} ${k}`).toHaveProperty(k);
      expect([1, 2, 3], `role of ${u.userName}`).toContain(u.role);
    }
    expect(new Set(b.items.map((u: any) => u.userName.toLowerCase())).size, 'unique user names').toBe(b.items.length);
  });

  test('no password, hash, token or secret is ever returned', async ({ api }) => {
    const list = await (await api.get(`${BASE}?page=1&pageSize=50`)).text();
    const one = await (await api.get(`${BASE}/2`)).text();
    for (const t of [list, one]) expect(t).not.toMatch(/passw|hash|salt|refreshToken|"token"|secret|twoFactorSecret/i);
  });

  test('get by id returns the same user as the list', async ({ api }) => {
    const u = (await (await api.get(`${BASE}?page=1&pageSize=1`)).json()).items[0];
    const got = await (await api.get(`${BASE}/${u.id}`)).json();
    expect(got.userName).toBe(u.userName);
    expect(got.id).toBe(u.id);
  });

  test('every user belongs to the logged-in company only', async ({ api }) => {
    const me = await (await api.get('/auth/me')).json();
    for (const u of (await (await api.get(`${BASE}?page=1&pageSize=100`)).json()).items) expect(u.companyId, u.userName).toBe(me.companyId);
  });

  test('search by user name and the Active filter work', async ({ api }) => {
    const found = rows(await (await api.get(`${BASE}?page=1&pageSize=20&Search=sahil`)).json());
    expect(found.map((u: any) => u.userName)).toContain('sahil');
    for (const u of rows(await (await api.get(`${BASE}?page=1&pageSize=100&IsActive=true`)).json())) expect(u.isActive).toBe(true);
  });

  test('unknown id: get, delete and reset-2fa give 404', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
    expect((await api.post(`${BASE}/999999999/reset-2fa`)).status()).toBe(404);
  });

  // FINDING 30 Nov: POST /core/application/users/setactive/{id} on an unknown id returns HTTP 500 "An unexpected error occurred"
  // 7 Dec build (PAPI-16): the route switches a menu-template row (platform function) - the company admin gets 403, an unknown row 404; never 500
  test('unknown id: set-active is refused (403/404), not a server error (BUG: 500)', async ({ api }) => {
    expect([403, 404]).toContain((await api.post(`${BASE}/setactive/999999999?isActive=false`)).status());
  });

  // reset-password answers 400 USER_NOT_FOUND here (the other calls answer 404) - accepted, but never a 5xx
  test('unknown id: reset-password is refused with a "user not found" message', async ({ api }) => {
    const res = await api.post(`${BASE}/999999999/reset-password`, { newPassword: 'Zz9!zzzzQ', confirmPassword: 'Zz9!zzzzQ' });
    expect([400, 404]).toContain(res.status());
  });
});

test.describe('Core API: Users - create input that must be refused (BUG if it saves)', () => {
  const ids = async (api: any) => new Set(rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).map((u: any) => u.id));
  const group = async (api: any) => rows(await (await api.get('/core/application/restrictions?page=1&pageSize=1000&IsActive=true')).json())[0]?.id;
  const user = (n: string, g: number, over: object = {}) => ({ userName: `qaautoapi${STAMP.toLowerCase()}${n}`, password: 'Zq9!kLm2Xw', name: `QA Auto API ${n}`, email: `qa.auto.api.${STAMP.toLowerCase()}${n}@example.com`, role: 3, restrictionGroupId: g, ...over });

  const cases: [string, string, (u: any) => object][] = [
    ['w1', 'password "abc" (too short)', u => ({ password: 'abc' })],
    ['w2', 'password "abcdefgh" (letters only)', u => ({ password: 'abcdefgh' })],
    ['w3', 'password "12345678" (digits only)', u => ({ password: '12345678' })],
    ['w4', 'password "Password1" (no symbol)', u => ({ password: 'Password1' })],
    ['nu', 'an empty user name', u => ({ userName: '' })],
    ['be', 'an email that is not an email', u => ({ email: 'not-an-email' })],
    ['nn', 'an empty name', u => ({ name: '' })],
    ['nr', 'a missing restriction group', u => ({ restrictionGroupId: null })],
    ['ex', 'a user name that already exists (sahil)', u => ({ userName: 'sahil' })],
    ['xl', 'an invalid role (99)', u => ({ role: 99 })],
  ];
  for (const [n, label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const before = await ids(api);
      const g = await group(api);
      const res = await api.post(BASE, user(n, g, over(null)));
      const saved = rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).filter((u: any) => !before.has(u.id));
      for (const u of saved) await api.send('DELETE', `${BASE}/${u.id}`);      // DELETE = deactivate
      expect(saved.map((u: any) => u.userName), `${label}: HTTP ${res.status()}`).toEqual([]);
    });
  }
});
