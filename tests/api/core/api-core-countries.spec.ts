import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > Region > Country - API checks.
 * Countries are NOT free text: the screen picks one from a fixed reference list (GET /core/region/countries/reference).
 * DMC = real company: countries are shared and feed cities, markets, suppliers and accounting. This file therefore only
 * READS and sends input that MUST be refused (a duplicate of an existing country, codes that are not in the reference list,
 * empty values). No valid country is added, edited or deactivated. Anything a 'must be refused' check wrongly saves is
 * deactivated at once and the test fails (= a bug).
 */
const BASE = '/core/region/countries';
const WRITE_SKIP = 'DMC: adding / editing / deactivating a real country would change shared data - only reads and refused input run here';

test.describe.serial('Core API: Countries', () => {
  let uae: any;            // the existing UAE row - read only
  const all = async (api: any, q = '') => rows(await (await api.get(`${BASE}?page=1&pageSize=1000${q}`)).json());
  const body = (c: any, isActive = true) => ({ code: c.code, name: c.name, isActive });

  test.beforeAll(async ({ api }) => {
    uae = (await all(api)).find((c: any) => c.id === DMC.country.UAE);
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

  test('every company country exists in the reference list (matched by name; a code difference is noted - PAPI question: DMC uses ISO-2, the reference ISO-3)', async ({ api }) => {
    const refs = new Map(rows(await (await api.get(`${BASE}/reference`)).json()).map((c: any) => [String(c.name).toLowerCase(), c.code]));
    const diff: string[] = [];
    for (const c of (await all(api)).filter((x: any) => x.isActive && x.code)) {
      expect(refs.has(String(c.name).toLowerCase()), `${c.code} ${c.name} is in the reference list`).toBe(true);
      if (refs.get(String(c.name).toLowerCase()) !== c.code) diff.push(`${c.name}: company ${c.code}, reference ${refs.get(String(c.name).toLowerCase())}`);
    }
    if (diff.length) test.info().annotations.push({ type: 'note', description: 'code differs from the reference: ' + diff.join(' | ') });
  });

  test('the company country UAE is listed, active, and readable by id', async ({ api }) => {
    expect(uae, `country ${DMC.country.UAE} in the list`).toBeTruthy();
    expect(await (await api.get(`${BASE}/${DMC.country.UAE}`)).json()).toMatchObject({ code: uae.code, name: uae.name, isActive: true });
  });

  test('add the country: created (or re-activated) and active in the list', async () => { test.skip(true, WRITE_SKIP); });

  test('the same country (code) as an existing one is refused and not saved twice', async ({ api }) => {
    const before = new Set((await all(api)).map((c: any) => c.id));
    const res = await api.post(BASE, body(uae));
    const copies = (await all(api)).filter((c: any) => !before.has(c.id) && c.code === uae.code);
    for (const c of copies) await api.send('PUT', `${BASE}/${c.id}`, body(c, false));   // a wrongly saved copy is deactivated at once
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect(copies.map((c: any) => c.id), 'no second UAE saved').toEqual([]);
    expect((await all(api)).filter((c: any) => c.code === uae.code)).toHaveLength(1);
  });

  test('search by name and by code finds it', async ({ api }) => {
    for (const q of [uae.name, uae.code]) {
      const found = rows(await (await api.get(`${BASE}?page=1&pageSize=50&Search=${encodeURIComponent(q)}`)).json());
      expect(found.map((c: any) => c.id), `Search=${q}`).toContain(uae.id);
    }
  });

  test('deactivate: inactive, record stays, Active filter follows', async () => { test.skip(true, WRITE_SKIP); });

  test('delete is accepted and leaves it inactive', async () => { test.skip(true, WRITE_SKIP); });

  test('unknown id gives 404 on get, edit and delete', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999`, body(uae))).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });
});

// Separate (not serial). Anything these save is deactivated again and reported as a failure.
test.describe('Core API: Countries - values that must be refused', () => {
  // codes that are not ISO 3166 and not in the reference list
  const bad: [string, { code: string; name: string }][] = [
    ['empty code', { code: '', name: 'Atlantis' }],
    ['empty name', { code: 'XAT', name: '' }],
    ['a country that is not in the reference list', { code: 'XAT', name: 'Atlantis' }],
    ['code of 2 letters', { code: 'XA', name: 'Atlantis' }],
    ['code of 10 letters', { code: 'XATXATXATX', name: 'Atlantis' }],
  ];
  for (const [label, data] of bad) {
    test(`${label} is refused (BUG if it saves)`, async ({ api }) => {
      const before = new Set((rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json())).map((c: any) => c.id));
      const res = await api.post(BASE, { ...data, isActive: true });
      const saved = rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json())
        .filter((c: any) => !before.has(c.id) && ((c.code ?? '') === data.code || (c.name ?? '') === data.name));   // only the stray this check saved
      for (const c of saved) await api.send('PUT', `${BASE}/${c.id}`, { code: c.code, name: c.name, isActive: false });
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
});
