import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core > Application > Currency - API checks. Like countries, a currency is picked from a fixed reference list
 * (GET /core/application/currencies/reference). The run adds (or re-activates) ONE currency from that list - the last
 * code in the list that is not already ACTIVE - tests it, and leaves it INACTIVE. Nothing is ever removed.
 */
const BASE = '/core/application/currencies';

test.describe.serial('Core API: Currencies', () => {
  let ref: any;
  let id: number;
  const all = async (api: any, q = '') => rows(await (await api.get(`${BASE}?page=1&pageSize=1000${q}`)).json());
  const body = (c: any, isActive = true) => ({ code: c.code, name: c.name, symbol: c.symbol, isActive });

  test.beforeAll(async ({ api }) => {
    const refs = rows(await (await api.get(`${BASE}/reference`)).json());
    const have = new Set((await all(api)).map((c: any) => c.code));
    ref = [...refs].reverse().find((c: any) => !have.has(c.code));     // never an inactive one: an inactive currency cannot be edited (INACTIVE_CURRENCY)
  });
  test.afterAll(async ({ api }) => {
    const mine = (await all(api)).find((c: any) => c.code === ref?.code);
    if (mine?.isActive) await api.send('DELETE', `${BASE}/${mine.id}`);      // DELETE = deactivate (a PUT with isActive=false is refused: "Reactivate this currency before editing it")
  });

  test('every company currency exists in the reference list with the same code and name', async ({ api }) => {
    const refs = new Map(rows(await (await api.get(`${BASE}/reference`)).json()).map((c: any) => [c.code, c.name]));
    for (const c of (await all(api)).filter((x: any) => x.isActive && x.code)) expect(refs.get(c.code), `${c.code} ${c.name}`).toBe(c.name);
  });
  test('add the currency (created or re-activated)', async ({ api }) => {
    const existing = (await all(api)).find((c: any) => c.code === ref.code);
    const res = existing ? await api.send('PUT', `${BASE}/${existing.id}`, body(ref)) : await api.post(BASE, body(ref));
    expect(res.status(), await res.text()).toBeLessThan(300);
    id = existing ? existing.id : (await all(api)).find((c: any) => c.code === ref.code).id;
    expect(await (await api.get(`${BASE}/${id}`)).json()).toMatchObject({ code: ref.code, name: ref.name, isActive: true });
  });
  test('the same currency (code) again is refused and not saved twice', async ({ api }) => {
    const res = await api.post(BASE, body(ref));
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect((await all(api)).filter((c: any) => c.code === ref.code)).toHaveLength(1);
  });
  test('search by code and by name finds it', async ({ api }) => {
    for (const q of [ref.code, ref.name]) expect(rows(await (await api.get(`${BASE}?page=1&pageSize=50&Search=${encodeURIComponent(q)}`)).json()).map((c: any) => c.id), q).toContain(id);
  });
  test('deactivate (DELETE): inactive, record stays, filters follow', async ({ api }) => {
    const res = await api.send('DELETE', `${BASE}/${id}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/${id}`)).json()).isActive).toBe(false);
    expect((await all(api, '&IsActive=true')).map((c: any) => c.id)).not.toContain(id);
  });
  test('unknown id gives 404 on get, edit and delete', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999`, body(ref))).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });
});

test.describe('Core API: Currencies - values that must be refused (BUG if it saves)', () => {
  const cases: [string, object][] = [
    ['an empty code', { code: '', name: 'QA Auto API Money', symbol: 'Q' }],
    ['an empty name', { code: 'QZB', name: '', symbol: 'Q' }],
    ['a currency that is not in the reference list', { code: 'QZC', name: 'QA Auto API Money', symbol: 'Q' }],
    ['a code of 2 letters', { code: 'QY', name: 'QA Auto API Money', symbol: 'Q' }],
    ['a code of 10 letters', { code: 'QZZZZZZZZZ', name: 'QA Auto API Money', symbol: 'Q' }],
  ];
  for (const [label, data] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const ids = async () => new Set(rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).map((c: any) => c.id));
      const before = await ids();
      const res = await api.post(BASE, { ...data, isActive: true });
      const saved = rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json()).filter((c: any) => !before.has(c.id));
      for (const c of saved) await api.send('DELETE', `${BASE}/${c.id}`);
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
});
