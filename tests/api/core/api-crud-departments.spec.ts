import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

// REAL saves through the API on "QA Auto" departments. DELETE only DEACTIVATES (204, record stays, isActive=false),
// so every record this run makes ends inactive - the same way the UI tests leave theirs.
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const NAME = `QA Auto API Dept ${STAMP}`;
const NAME2 = `${NAME} edited`;

test.describe.serial('API CRUD: Departments', () => {
  let id: number | undefined;

  test.afterAll(async ({ api }) => {
    // cleanup: deactivate anything this run created, even if a test above failed
    const list = rows(await (await api.get('/core/accounts/departments?page=1&pageSize=1000')).json());
    for (const d of list.filter((x: any) => x.name?.startsWith(`QA Auto API Dept ${STAMP}`))) await api.send('DELETE', `/core/accounts/departments/${d.id}`);
  });

  test('create returns the new department', async ({ api }) => {
    const res = await api.post('/core/accounts/departments', { name: NAME });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const body = await res.json().catch(() => ({}));
    id = body.id;
    const list = rows(await (await api.get('/core/accounts/departments?page=1&pageSize=1000')).json());
    const row = list.find((x: any) => x.name === NAME);
    expect(row, 'new department is in the list').toBeTruthy();
    id = row.id;
    expect(row.isActive).toBe(true);
  });

  test('creating the same name again is refused', async ({ api }) => {
    const res = await api.post('/core/accounts/departments', { name: NAME });
    expect([400, 409, 422]).toContain(res.status());
    const list = rows(await (await api.get('/core/accounts/departments?page=1&pageSize=1000')).json());
    expect(list.filter((x: any) => x.name === NAME)).toHaveLength(1);
  });

  test('get by id returns the same department', async ({ api }) => {
    const res = await api.get(`/core/accounts/departments/${id}`);
    expect(res.status()).toBe(200);
    expect((await res.json()).name).toBe(NAME);
  });

  test('edit changes the name', async ({ api }) => {
    const res = await api.send('PUT', `/core/accounts/departments/${id}`, { name: NAME2, isActive: true });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`/core/accounts/departments/${id}`)).json()).name).toBe(NAME2);
  });

  test('deactivate keeps the record but marks it inactive', async ({ api }) => {
    const res = await api.send('PUT', `/core/accounts/departments/${id}`, { name: NAME2, isActive: false });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`/core/accounts/departments/${id}`)).json()).isActive).toBe(false);
  });

  test('unknown id gives 404, not a server error', async ({ api }) => {
    expect((await api.get('/core/accounts/departments/999999999')).status()).toBe(404);
    expect((await api.send('PUT', '/core/accounts/departments/999999999', { name: 'x', isActive: true })).status()).toBe(404);
    expect((await api.send('DELETE', '/core/accounts/departments/999999999')).status()).toBe(404);
  });

  test('delete deactivates it (204) and keeps the record', async ({ api }) => {
    const res = await api.send('DELETE', `/core/accounts/departments/${id}`);
    expect(res.status(), await res.text()).toBe(204);
    const got = await api.get(`/core/accounts/departments/${id}`);
    expect(got.status()).toBe(200);
    expect((await got.json()).isActive).toBe(false);
  });
});

// FINDING 30 Nov: the FIRST blank name ('') was saved with HTTP 201 (department id 24, nameless, now inactive) - the UI blocks it.
// Since id 24 exists, '' now gets a duplicate-name 4xx, which hides the bug. Re-check on a fresh data set / after the fix.
test('an empty or blank name is refused (BUG if it saves)', async ({ api }) => {
  const ids = async () => rows(await (await api.get('/core/accounts/departments?page=1&pageSize=1000')).json()).map((x: any) => x.id);
  const before = new Set(await ids());
  const codes: string[] = [];
  const statuses: number[] = [];
  for (const name of ['', '   ', null]) { const st = (await api.post('/core/accounts/departments', { name })).status(); statuses.push(st); codes.push(`${JSON.stringify(name)}=>${st}`); }
  // whatever got saved is mine (new ids) - deactivate it so no nameless active record stays
  for (const id of (await ids()).filter(i => !before.has(i))) await api.send('DELETE', `/core/accounts/departments/${id}`);
  const created = (await ids()).filter(i => !before.has(i));
  expect(statuses.every(s => s >= 400 && s < 500), `each blank name must get a 4xx: ${codes.join(', ')}`).toBe(true);
  expect(created, `blank names were saved: ${codes.join(', ')}`).toHaveLength(0);
});
