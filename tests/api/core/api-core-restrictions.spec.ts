import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > System > Restriction Groups (access rights) - API checks.
 * A group = Name + permissions { "<module key>": { view, add, modify, delete } }.
 * DMC = real company: the run saves ONE realistic group of its own, "Accounts Clerk Read Only" (renamed to
 * "Accounts Clerk Limited" during the run), found by name and reused on every run. It is never given to a user and ends INACTIVE.
 * Existing groups (e.g. 38 "Sales Executive Sell only") are only read. If an ACTIVE group with one of these names already
 * exists it is treated as real data and not touched (the create test fails with a clear message).
 * Not covered here: logging in as a user of a restricted group (needs a second test user).
 */
const BASE = '/core/application/restrictions';
const NAME = 'Accounts Clerk Read Only';
const EDITED = 'Accounts Clerk Limited';
const flags = (view: boolean, add = false, modify = false, del = false) => ({ view, add, modify, delete: del });

test.describe.serial('Core API: Restriction Groups', () => {
  let id: number;
  let keys: string[] = [];
  const list = async (api: any, q = '') => rows(await (await api.get(`${BASE}?page=1&pageSize=1000${q}`)).json());
  const body = (over: object = {}) => ({ name: NAME, permissions: { [keys[0]]: flags(true), [keys[1]]: flags(true, true) }, ...over });
  const flat = (tree: any[]): string[] => tree.flatMap(n => [n.key, ...flat(n.children || [])]);
  const mine = async (api: any) => (await list(api)).filter((x: any) => [NAME, EDITED].includes(x.name));

  test.beforeAll(async ({ api }) => {
    const tree = await (await api.get(`${BASE}/module-tree`)).json();
    keys = flat(tree).filter(k => k.startsWith('core.application.')).slice(0, 2);
    if (keys.length < 2) keys = flat(tree).slice(0, 2);
  });
  test.afterAll(async ({ api }) => {
    for (const g of (await mine(api)).filter((x: any) => x.isActive && x.id === id))
      await api.send('PUT', `${BASE}/${g.id}`, { name: g.name, isActive: false, permissions: g.permissions });
  });

  test('module tree lists modules with key and label', async ({ api }) => {
    const tree = await (await api.get(`${BASE}/module-tree`)).json();
    const all = flat(tree);
    expect(all.length).toBeGreaterThan(20);
    expect(new Set(all).size, 'unique module keys').toBe(all.length);
    for (const n of tree) { expect(n.key).toBeTruthy(); expect(n.label).toBeTruthy(); }
  });

  test('company ceiling: every entry has exactly view/add/modify/delete', async ({ api }) => {
    // (not the same keys as the tree: the tree has core.leads, the ceiling has extra keys such as pricing-cost)
    const ceiling = await (await api.get(`${BASE}/company-ceiling`)).json();
    expect(Object.keys(ceiling).length).toBeGreaterThan(20);
    for (const [k, f] of Object.entries<any>(ceiling)) {
      expect(Object.keys(f).sort(), k).toEqual(['add', 'delete', 'modify', 'view']);
    }
  });

  test('existing groups have a name, an active flag and valid permission flags', async ({ api }) => {
    const groups = await list(api);
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) {
      expect(typeof g.name).toBe('string');
      expect(typeof g.isActive).toBe('boolean');
      for (const [k, f] of Object.entries<any>(g.permissions || {})) for (const a of ['view', 'add', 'modify', 'delete']) expect(typeof f[a], `${g.name} ${k}.${a}`).toBe('boolean');
    }
  });

  test('create (or switch back on our own inactive group) saves it and the permissions come back exactly as sent', async ({ api }) => {
    const found = await mine(api);
    const active = found.find((x: any) => x.isActive);
    expect(active, `an ACTIVE group "${active?.name}" already exists - may be real data, not touched`).toBeFalsy();
    const res = found.length ? await api.send('PUT', `${BASE}/${found[0].id}`, { ...body(), isActive: true }) : await api.post(BASE, body());
    expect(res.status(), await res.text()).toBeLessThan(300);
    const g = (await list(api)).find((x: any) => x.name === NAME);
    expect(g, 'in the list').toBeTruthy();
    id = g.id;
    expect(g.isActive).toBe(true);
    const got = await (await api.get(`${BASE}/${id}`)).json();
    expect(got.permissions[keys[0]]).toMatchObject(flags(true));
    expect(got.permissions[keys[1]]).toMatchObject(flags(true, true));
  });

  test('the same name again is refused (also in other capitals)', async ({ api }) => {
    for (const n of [NAME, NAME.toUpperCase()]) {
      const res = await api.post(BASE, body({ name: n }));
      expect(res.status(), n).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    }
    expect((await list(api)).filter((x: any) => x.name.toLowerCase() === NAME.toLowerCase())).toHaveLength(1);
  });

  test('search finds it by name', async ({ api }) => {
    const found = rows(await (await api.get(`${BASE}?page=1&pageSize=50&Search=${encodeURIComponent(NAME)}`)).json());
    expect(found.map((x: any) => x.id)).toContain(id);
  });

  test('edit changes name and permissions', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, { name: EDITED, isActive: true, permissions: { [keys[0]]: flags(true, true, true, true) } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const got = await (await api.get(`${BASE}/${id}`)).json();
    expect(got.name).toBe(EDITED);
    expect(got.permissions[keys[0]]).toMatchObject(flags(true, true, true, true));
    expect(got.permissions[keys[1]] ?? flags(false)).toMatchObject(flags(false));   // removed from the new set = no access
  });

  test('deactivate: inactive, record stays, Active filter follows', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, { name: EDITED, isActive: false, permissions: { [keys[0]]: flags(true) } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/${id}`)).json()).isActive).toBe(false);
    expect((await list(api, '&IsActive=true')).map((x: any) => x.id)).not.toContain(id);
    expect((await list(api, '&IsActive=false')).map((x: any) => x.id)).toContain(id);
  });

  test('delete is accepted and leaves the group inactive (or gone)', async ({ api }) => {
    const res = await api.send('DELETE', `${BASE}/${id}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const got = await api.get(`${BASE}/${id}`);
    if (got.status() === 200) expect((await got.json()).isActive).toBe(false); else expect(got.status()).toBe(404);
  });

  test('unknown id gives 404 on get, edit and delete', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999`, { name: 'Night Shift Supervisor', isActive: true, permissions: {} })).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });
});

// Separate (not serial). Anything these save is deactivated again and reported as a failure.
test.describe('Core API: Restriction Groups - input that must be refused', () => {
  const cases: [string, (k: string) => { name: string; permissions: object }][] = [
    ['an empty name', k => ({ name: '', permissions: { [k]: flags(true) } })],
    ['a name of only spaces', k => ({ name: '   ', permissions: { [k]: flags(true) } })],
    ['a name over 150 characters', k => ({ name: 'Reservations Supervisor Night Shift '.repeat(6).trim(), permissions: { [k]: flags(true) } })],
    ['a module key that does not exist', () => ({ name: 'Night Auditor', permissions: { 'no.such.module': flags(true, true, true, true) } })],
  ];
  for (const [label, make] of cases) {
    test(`${label} is refused (BUG if it saves)`, async ({ api }) => {
      const k = Object.keys(await (await api.get(`${BASE}/company-ceiling`)).json())[0];
      const data = make(k);
      const ids = async () => new Set(rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).map((x: any) => x.id));
      const before = await ids();
      const res = await api.post(BASE, data);
      // only new groups with the name this check sent (trimmed) - a group a real colleague adds meanwhile is never touched
      const saved = rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).filter((x: any) => !before.has(x.id) && ((x.name ?? '').trim() === data.name.trim() || (!!data.name.trim() && String(x.name ?? '').startsWith(data.name.trim().slice(0, 20)))));
      for (const g of saved) await api.send('DELETE', `${BASE}/${g.id}`);   // DELETE = deactivate (a PUT can clash with the name of an earlier stray)
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
});
