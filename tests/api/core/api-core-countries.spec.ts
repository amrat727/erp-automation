import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > Region > Country - API checks.
 * Countries are NOT free text: the screen picks one from a fixed reference list (GET /core/region/countries/reference).
 * A country cannot be removed - the run adds (or re-activates) ONE country from that list, tests it, and leaves it INACTIVE.
 * Target = Antarctica (ATA) if it is in the reference list, otherwise the last country of the list.
 */
const BASE = '/core/region/countries';

test.describe.serial('Core API: Countries', () => {
  let ref: any;            // the reference-list country used for the write checks
  let id: number;          // its id in the company list
  const all = async (api: any, q = '') => rows(await (await api.get(`${BASE}?page=1&pageSize=1000${q}`)).json());
  const body = (c: any, isActive = true) => ({ code: c.code, name: c.name, isActive });

  test.beforeAll(async ({ api }) => {
    const list = rows(await (await api.get(`${BASE}/reference`)).json());
    ref = list.find((c: any) => c.code === 'ATA') ?? list[list.length - 1];
  });
  test.afterAll(async ({ api }) => {
    const mine = (await all(api)).find((c: any) => c.code === ref?.code);
    if (mine?.isActive) await api.send('PUT', `${BASE}/${mine.id}`, body(mine, false));
  });

  test('reference list answers 200 with code, name for every country', async ({ api }) => {
    const res = await api.get(`${BASE}/reference`);
    expect(res.status()).toBe(200);
    const list = rows(await res.json());
    expect(list.length).toBeGreaterThan(100);
    for (const c of list) { expect(c.code, JSON.stringify(c)).toMatch(/^[A-Z]{3}$/); expect(c.name).toBeTruthy(); }
    expect(new Set(list.map((c: any) => c.code)).size, 'unique codes').toBe(list.length);
  });

  test('list is paged: totalCount, page and pageSize are returned', async ({ api }) => {
    const b = await (await api.get(`${BASE}?page=1&pageSize=3`)).json();
    expect(b.items.length).toBeLessThanOrEqual(3);
    expect(b.totalCount).toBeGreaterThanOrEqual(b.items.length);
    expect(b.page).toBe(1);
    expect(b.pageSize).toBe(3);
  });

  test('every company country exists in the reference list with the same code and name', async ({ api }) => {
    const refs = new Map(rows(await (await api.get(`${BASE}/reference`)).json()).map((c: any) => [c.code, c.name]));
    // (skip stray records the 'must be refused' checks below saved - they are inactive, empty or named QA Auto API)
    for (const c of (await all(api)).filter((x: any) => x.isActive && x.code && !/^QA Auto API/.test(x.name))) expect(refs.get(c.code), `${c.code} ${c.name}`).toBe(c.name);
  });

  test('add the country: created (or re-activated) and active in the list', async ({ api }) => {
    const existing = (await all(api)).find((c: any) => c.code === ref.code);
    if (existing) {
      id = existing.id;
      const res = await api.send('PUT', `${BASE}/${id}`, body(ref));
      expect(res.status(), await res.text()).toBeLessThan(300);
    } else {
      const res = await api.post(BASE, body(ref));
      expect(res.status(), await res.text()).toBeLessThan(300);
      id = (await all(api)).find((c: any) => c.code === ref.code).id;
    }
    const got = await (await api.get(`${BASE}/${id}`)).json();
    expect(got).toMatchObject({ code: ref.code, name: ref.name, isActive: true });
  });

  test('the same country (code) again is refused and not saved twice', async ({ api }) => {
    const res = await api.post(BASE, body(ref));
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect((await all(api)).filter((c: any) => c.code === ref.code)).toHaveLength(1);
  });

  test('search by name and by code finds it', async ({ api }) => {
    for (const q of [ref.name, ref.code]) {
      const found = rows(await (await api.get(`${BASE}?page=1&pageSize=50&Search=${encodeURIComponent(q)}`)).json());
      expect(found.map((c: any) => c.id), `Search=${q}`).toContain(id);
    }
  });

  test('deactivate: inactive, record stays, Active filter follows', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, body(ref, false));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/${id}`)).json()).isActive).toBe(false);
    expect((await all(api, '&IsActive=true')).map((c: any) => c.id)).not.toContain(id);
    expect((await all(api, '&IsActive=false')).map((c: any) => c.id)).toContain(id);
  });

  test('delete is accepted and leaves it inactive', async ({ api }) => {
    const res = await api.send('DELETE', `${BASE}/${id}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const got = await api.get(`${BASE}/${id}`);
    if (got.status() === 200) expect((await got.json()).isActive).toBe(false); else expect(got.status()).toBe(404);
  });

  test('unknown id gives 404 on get, edit and delete', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999`, body(ref))).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });
});

// Separate (not serial). Anything these save is deactivated again and reported as a failure.
test.describe('Core API: Countries - values that must be refused', () => {
  const bad: [string, object][] = [
    ['empty code', { code: '', name: 'QA Auto API Land' }],
    ['empty name', { code: 'QAZ', name: '' }],
    ['a country that is not in the reference list', { code: 'QAZ', name: 'QA Auto API Land' }],
    ['code of 2 letters', { code: 'QA', name: 'QA Auto API Land' }],
    ['code of 10 letters', { code: 'QAZQAZQAZQ', name: 'QA Auto API Land' }],
  ];
  for (const [label, data] of bad) {
    test(`${label} is refused (BUG if it saves)`, async ({ api }) => {
      const before = new Set((rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json())).map((c: any) => c.id));
      const res = await api.post(BASE, { ...data, isActive: true });
      const saved = rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).filter((c: any) => !before.has(c.id));
      for (const c of saved) await api.send('PUT', `${BASE}/${c.id}`, { code: c.code, name: c.name, isActive: false });
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
});
