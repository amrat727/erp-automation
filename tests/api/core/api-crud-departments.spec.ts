import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

// REAL saves through the API on ONE realistic department of this file: "Airport Meet & Assist" (renamed to
// "Airport Meet & Greet" during the run). It is found by name and reused on every run (switched back on and renamed back
// at the start). DELETE only DEACTIVATES (204, record stays, isActive=false), so the department ends INACTIVE.
// If an ACTIVE department with one of these names already exists it is treated as real data and not touched (test fails).
const BASE = '/core/accounts/departments';
const NAME = 'Airport Meet & Assist';
const NAME2 = 'Airport Meet & Greet';
const list = async (api: any) => rows(await (await api.get(`${BASE}?page=1&pageSize=1000`)).json());

test.describe.serial('API CRUD: Departments', () => {
  let id: number | undefined;

  test.afterAll(async ({ api }) => {
    // cleanup: deactivate our own department, even if a test above failed
    if (id) { const d = (await list(api)).find((x: any) => x.id === id); if (d?.isActive) await api.send('DELETE', `${BASE}/${id}`); }
  });

  test('create (or switch our own inactive one back on) returns the department active', async ({ api }) => {
    const found = (await list(api)).filter((x: any) => [NAME, NAME2].includes(x.name));
    const active = found.find((x: any) => x.isActive);
    expect(active, `an ACTIVE department "${active?.name}" already exists - may be real data, not touched`).toBeFalsy();
    const res = found.length ? await api.send('PUT', `${BASE}/${found[0].id}`, { name: NAME, isActive: true }) : await api.post(BASE, { name: NAME });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const row = (await list(api)).find((x: any) => x.name === NAME);
    expect(row, 'department is in the list').toBeTruthy();
    id = row.id;
    expect(row.isActive).toBe(true);
  });

  test('creating the same name again is refused', async ({ api }) => {
    const res = await api.post(BASE, { name: NAME });
    expect([400, 409, 422]).toContain(res.status());
    expect((await list(api)).filter((x: any) => x.name === NAME)).toHaveLength(1);
  });

  test('get by id returns the same department', async ({ api }) => {
    const res = await api.get(`${BASE}/${id}`);
    expect(res.status()).toBe(200);
    expect((await res.json()).name).toBe(NAME);
  });

  test('edit changes the name', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, { name: NAME2, isActive: true });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/${id}`)).json()).name).toBe(NAME2);
  });

  test('deactivate keeps the record but marks it inactive', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, { name: NAME2, isActive: false });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${BASE}/${id}`)).json()).isActive).toBe(false);
  });

  test('unknown id gives 404, not a server error', async ({ api }) => {
    expect((await api.get(`${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999`, { name: 'Contracting', isActive: true })).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });

  test('delete deactivates it (204) and keeps the record', async ({ api }) => {
    const res = await api.send('DELETE', `${BASE}/${id}`);
    expect(res.status(), await res.text()).toBe(204);
    const got = await api.get(`${BASE}/${id}`);
    expect(got.status()).toBe(200);
    expect((await got.json()).isActive).toBe(false);
  });
});

// FINDING 30 Nov (Sandbox): the FIRST blank name ('') was saved with HTTP 201 (nameless department, then made inactive) - the UI blocks it.
// Once one blank record exists, '' gets a duplicate-name 4xx, which hides the bug. DMC had no blank department on 14 Dec.
test('an empty or blank name is refused (BUG if it saves)', async ({ api }) => {
  const before = new Set((await list(api)).map((x: any) => x.id));
  const codes: string[] = [];
  const statuses: number[] = [];
  for (const name of ['', '   ', null]) { const st = (await api.post(BASE, { name })).status(); statuses.push(st); codes.push(`${JSON.stringify(name)}=>${st}`); }
  // whatever blank record got saved is mine (new id, blank name) - deactivate it so no nameless active record stays
  for (const d of (await list(api)).filter((x: any) => !before.has(x.id) && !String(x.name ?? '').trim())) await api.send('DELETE', `${BASE}/${d.id}`);
  const created = (await list(api)).filter((x: any) => !before.has(x.id) && !String(x.name ?? '').trim()).map((x: any) => x.id);
  expect(statuses.every(s => s >= 400 && s < 500), `each blank name must get a 4xx: ${codes.join(', ')}`).toBe(true);
  expect(created, `blank names were saved: ${codes.join(', ')}`).toHaveLength(0);
});
