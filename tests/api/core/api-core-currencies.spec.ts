import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > Application > Currency - API checks. A currency is picked from a fixed reference list
 * (GET /core/application/currencies/reference).
 * DMC = real company: currencies are shared and feed accounting (AED 179, USD 180 ...). This file therefore only READS
 * and sends input that MUST be refused (a duplicate of an existing code, codes that are not in the reference list, empty
 * values). No valid currency is added, edited or deactivated. Anything a 'must be refused' check wrongly saves is
 * deactivated at once and the test fails (= a bug).
 */
const BASE = '/core/application/currencies';
const WRITE_SKIP = 'DMC: adding / editing / deactivating a real currency would touch accounting data - only reads and refused input run here';

test.describe.serial('Core API: Currencies', () => {
  let aed: any;   // the existing AED row - read only
  const all = async (api: any, q = '') => rows(await (await api.get(`${BASE}?page=1&pageSize=1000${q}`)).json());
  const body = (c: any, isActive = true) => ({ code: c.code, name: c.name, symbol: c.symbol, isActive });

  test.beforeAll(async ({ api }) => {
    aed = (await all(api)).find((c: any) => c.id === DMC.currency.AED);
  });

  test('every company currency exists in the reference list with the same code and name', async ({ api }) => {
    const refs = new Map(rows(await (await api.get(`${BASE}/reference`)).json()).map((c: any) => [c.code, c.name]));
    for (const c of (await all(api)).filter((x: any) => x.isActive && x.code)) expect(refs.get(c.code), `${c.code} ${c.name}`).toBe(c.name);
  });
  test('the company currency AED is listed, active, and readable by id', async ({ api }) => {
    expect(aed, `currency ${DMC.currency.AED} in the list`).toBeTruthy();
    expect(aed.code).toBe('AED');
    expect(await (await api.get(`${BASE}/${DMC.currency.AED}`)).json()).toMatchObject({ code: 'AED', isActive: true });
  });
  test('add a currency (created or re-activated)', async () => { test.skip(true, WRITE_SKIP); });
  test('the same currency (code) as an existing one is refused and not saved twice', async ({ api }) => {
    const before = new Set((await all(api)).map((c: any) => c.id));
    const res = await api.post(BASE, body(aed));
    const copies = (await all(api)).filter((x: any) => !before.has(x.id) && x.code === aed.code);
    for (const c of copies) await api.send('DELETE', `${BASE}/${c.id}`);   // a wrongly saved copy is deactivated at once
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect(copies.map((c: any) => c.id), 'no second AED saved').toEqual([]);
    expect((await all(api)).filter((c: any) => c.code === aed.code)).toHaveLength(1);
  });
  test('search by code and by name finds it', async ({ api }) => {
    for (const q of [aed.code, aed.name]) expect(rows(await (await api.get(`${BASE}?page=1&pageSize=50&Search=${encodeURIComponent(q)}`)).json()).map((c: any) => c.id), q).toContain(aed.id);
  });
  test('deactivate (DELETE): inactive, record stays, filters follow', async () => { test.skip(true, WRITE_SKIP); });
  test('unknown id gives 404 on get, edit and delete', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999`, body(aed))).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });
});

test.describe('Core API: Currencies - values that must be refused (BUG if it saves)', () => {
  // codes that are not ISO 4217 and not in the reference list
  const cases: [string, { code: string; name: string; symbol: string }][] = [
    ['an empty code', { code: '', name: 'Gulf Dinar', symbol: 'GD' }],
    ['an empty name', { code: 'ZZB', name: '', symbol: 'GD' }],
    ['a currency that is not in the reference list', { code: 'ZZC', name: 'Gulf Dinar', symbol: 'GD' }],
    ['a code of 2 letters', { code: 'ZY', name: 'Gulf Dinar', symbol: 'GD' }],
    ['a code of 10 letters', { code: 'ZZZZZZZZZZ', name: 'Gulf Dinar', symbol: 'GD' }],
  ];
  for (const [label, data] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const list = async () => rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json());
      const before = new Set((await list()).map((c: any) => c.id));
      const res = await api.post(BASE, { ...data, isActive: true });
      const saved = (await list()).filter((c: any) => !before.has(c.id) && ((c.code ?? '') === data.code || (c.name ?? '') === data.name));
      for (const c of saved) await api.send('DELETE', `${BASE}/${c.id}`);   // only the stray this check just saved
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
});
