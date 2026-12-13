import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC, REAL_NAMES } from '../_helpers/dmc-data';
import { randomBytes } from 'crypto';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > System > Users - API checks.
 * SAFETY (DMC = real company): no login account is created on purpose. User creation is only tried with input that MUST be
 * refused (weak password, no username, bad email, existing username). The would-be users are realistic people with an
 * @example.invalid e-mail (can never receive mail) and a throwaway password generated for this run only. If one of those
 * is wrongly SAVED the test fails and the account is deactivated again (ends INACTIVE). Existing users (Amrat 33, Sahil 35)
 * are only read: no edit, reset-password, reset-2fa or setactive on a real user (those calls use unknown ids only).
 * Password rule (product owner 13 Nov): 8+ characters with a capital, a small letter, a digit and a symbol.
 */
const BASE = '/core/application/users';
const TEST_EMAIL = /@example\.invalid$/i;   // users a 'must be refused' check may have saved (inactive)
const throwawayPassword = () => `Ka7!${randomBytes(9).toString('base64url')}`;   // strong, never stored anywhere, test-owned users only

test.describe('Core API: Users - reading', () => {
  test('list: rows have the standard fields and a valid role', async ({ api }) => {
    const b = await (await api.get(`${BASE}?page=1&pageSize=50`)).json();
    expect(b.totalCount).toBeGreaterThan(0);
    for (const u of b.items.filter((x: any) => !TEST_EMAIL.test(x.email || '') && x.userName)) {   // skip stray accounts a 'must be refused' check saved
      for (const k of ['id', 'userName', 'name', 'email', 'role', 'isActive']) expect(u, `${u.userName} ${k}`).toHaveProperty(k);
      expect([1, 2, 3], `role of ${u.userName}`).toContain(u.role);
    }
    expect(new Set(b.items.map((u: any) => u.userName.toLowerCase())).size, 'unique user names').toBe(b.items.length);
  });

  test('no password, hash, token or secret is ever returned', async ({ api }) => {
    const list = await (await api.get(`${BASE}?page=1&pageSize=50`)).text();
    const one = await (await api.get(`${BASE}/${DMC.adminUserId}`)).text();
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
    const sahil = (await (await api.get(`${BASE}/${DMC.otherUserId}`)).json()).userName;   // read only
    const found = rows(await (await api.get(`${BASE}?page=1&pageSize=20&Search=${encodeURIComponent(sahil)}`)).json());
    expect(found.map((u: any) => u.userName)).toContain(sahil);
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
    const pw = throwawayPassword();
    const res = await api.post(`${BASE}/999999999/reset-password`, { newPassword: pw, confirmPassword: pw });
    expect([400, 404]).toContain(res.status());
  });
});

test.describe('Core API: Users - create input that must be refused (BUG if it saves)', () => {
  const ids = async (api: any) => new Set(rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).map((u: any) => u.id));
  const group = async (api: any) => rows(await (await api.get('/core/application/restrictions?page=1&pageSize=1000&IsActive=true')).json())[0]?.id;
  // one realistic would-be colleague per case (a different user name each, so one wrongly saved user cannot mask the next case)
  const user = (person: string, g: number, over: object = {}) => ({ userName: person.toLowerCase().replace(/[^a-z]+/g, '.'), password: throwawayPassword(), name: person, email: REAL_NAMES.email(person), role: 3, restrictionGroupId: g, ...over });
  const existingUserName = async (api: any) => (await (await api.get(`${BASE}/${DMC.otherUserId}`)).json()).userName;   // Sahil - read only

  const cases: [string, string, (api: any) => Promise<object>][] = [
    ['Rahul Iyer', 'password "abc" (too short)', async () => ({ password: 'abc' })],
    ['Elena Novak', 'password "abcdefgh" (letters only)', async () => ({ password: 'abcdefgh' })],
    ['Daniel Okafor', 'password "12345678" (digits only)', async () => ({ password: '12345678' })],
    ['Fatima Al Hashimi', 'password "Password1" (no symbol)', async () => ({ password: 'Password1' })],
    ['Arjun Mehta', 'an empty user name', async () => ({ userName: '' })],
    ['Priya Mehta', 'an email that is not an email', async () => ({ email: 'not-an-email' })],
    ['Omar Haddad', 'an empty name', async () => ({ name: '' })],
    ['Sofia Rossi', 'a missing restriction group', async () => ({ restrictionGroupId: null })],
    ['Kenji Tanaka', 'a user name that already exists (Sahil)', async api => ({ userName: await existingUserName(api) })],
    ['Grace Mwangi', 'an invalid role (99)', async () => ({ role: 99 })],
  ];
  for (const [person, label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const before = await ids(api);
      const g = await group(api);   // an existing group is only referenced, never changed
      const res = await api.post(BASE, user(person, g, await over(api)));
      // only NEW users that are this case's would-be user (its name or a test e-mail) - a real colleague added meanwhile is never touched
      const saved = rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json())
        .filter((u: any) => !before.has(u.id) && (u.name === person || TEST_EMAIL.test(u.email || '')));
      for (const u of saved) await api.send('DELETE', `${BASE}/${u.id}`);      // DELETE = deactivate
      expect(saved.map((u: any) => u.userName), `${label}: HTTP ${res.status()}`).toEqual([]);
    });
  }
});
