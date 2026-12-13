import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - create / edit / status flow / deactivate, on "QA Auto API Supplier <stamp>" suppliers only.
 * Rules (product owner, supplier-business-rules): created On hold; On hold -> Approved or Blocked; a Blocked supplier cannot go back to On hold
 * and cannot be edited; suppliers are never deleted (DELETE = deactivate); the same name is allowed, the code must be unique; city is fixed after creation.
 * SAFETY: no supplier is ever Approved here (it would show in B2B / dashboards); every supplier ends BLOCKED and INACTIVE, also when a check fails.
 * Failing-on-purpose checks (bug evidence) are OUTSIDE the serial chain so they never hide the checks behind them.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const P = `QA Auto API Supplier ${STAMP}`;
const ONHOLD = 2, BLOCKED = 3;
const B = '/supplier/suppliers';

const all = async (api: any) => rows(await (await api.get(`${B}?page=1&pageSize=1000`)).json());
const mine = async (api: any) => (await all(api)).filter((s: any) => String(s.name ?? '').includes(`QA Auto API Supplier ${STAMP}`));

async function lookups(api: any) {
  const cities = rows(await (await api.get('/core/region/cities?page=1&pageSize=50&IsActive=true')).json());
  const currency = rows(await (await api.get('/core/lookups/currencies?take=5')).json())[0];
  return { cityId: cities[0].id, otherCityId: cities.find((c: any) => c.id !== cities[0].id)?.id as number | undefined, currencyId: currency.id as number };
}
const payload = (l: any, over: object = {}) => ({
  name: P, legalName: `${P} LLC`, status: ONHOLD, productTypeIds: [1], email: 'qa.api.supplier@example.com', phone: '', cityId: l.cityId, isActive: true,
  defaultCurrency: { currencyId: l.currencyId, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0 }, ...over,
});
/** put a supplier into its final state: Blocked, then deactivated (never Approved, never deleted) */
async function retire(api: any, s: any, l: any) {
  const d = await (await api.get(`/suppliers/${s.id}`)).json();
  if (d.status !== BLOCKED) await api.send('PUT', `${B}/${s.id}`, payload(l, { name: String(d.name ?? '').trim() || P, status: BLOCKED, email: d.email || 'qa.api.supplier@example.com', legalName: d.legalName ?? `${P} LLC` }));
  await api.send('DELETE', `${B}/${s.id}`);
}

test.describe.serial('Supplier API: create, edit, status flow, deactivate', () => {
  let l: any, id: number, code: string;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });
  test.afterAll(async ({ api }) => { for (const s of (await mine(api)).filter((x: any) => x.isActive || x.status !== BLOCKED)) await retire(api, s, l); });

  test('create: 201, the code is made by the system, status On hold, shown in the list', async ({ api }) => {
    const res = await api.post(B, payload(l));
    expect(res.status(), await res.text()).toBe(201);
    const body = await res.json();
    expect(body.statusName).toBe('OnHold');
    code = body.code;
    id = body.id;
    expect(code, 'generated code').toMatch(/^[A-Z]{2,4}-\d{3,}$/);
    const row = (await all(api)).find((s: any) => s.id === id);
    expect(row).toBeTruthy();
    expect(row).toMatchObject({ name: P, status: ONHOLD, isActive: true, code });
  });

  test('the create answer and a later GET show the same supplier', async ({ api }) => {
    const d = await (await api.get(`${B}/${id}`)).json();
    expect(d).toMatchObject({ id, code, name: P, statusName: 'OnHold' });
    const d2 = await (await api.get(`/suppliers/${id}`)).json();
    expect(d2).toMatchObject({ id, code, name: P, email: 'qa.api.supplier@example.com' });
    expect(d2.rowVersion, 'rowVersion for concurrency control').toBeTruthy();
  });

  test('the default currency and service type were saved', async ({ api }) => {
    const cur = rows(await (await api.get(`${B}/${id}/currencies`)).json());
    expect(cur).toHaveLength(1);
    expect(cur[0]).toMatchObject({ currencyId: l.currencyId, isDefault: true, paymentTermValue: 30 });
    expect((await (await api.get(`/suppliers/${id}`)).json()).supplierProducts).toBe('1');
  });

  test('a second supplier cannot use an existing code', async ({ api }) => {
    const before = (await all(api)).length;
    const res = await api.post(B, payload(l, { name: `${P} dup code`, code }));
    const after = await all(api);
    for (const s of after.filter((x: any) => x.name === `${P} dup code`)) await retire(api, s, l);
    // the API may refuse (4xx) or ignore the code in the body and give a fresh one - both keep codes unique
    test.info().annotations.push({ type: 'rule observed', description: `create with an existing code -> HTTP ${res.status()}; new supplier code: ${after.find((x: any) => x.name === `${P} dup code`)?.code}` });
    expect(res.status()).toBeLessThan(500);
    expect(after.filter((x: any) => x.code === code), 'suppliers with that code').toHaveLength(1);
    expect(before).toBeGreaterThan(0);
  });

  test('edit On hold: name, legal name and email change and are saved', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}`, payload(l, { name: `${P} edited`, legalName: `${P} edited LLC`, email: 'qa.edited@example.com' }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`/suppliers/${id}`)).json()).toMatchObject({ name: `${P} edited`, legalName: `${P} edited LLC`, email: 'qa.edited@example.com' });
  });

  test('the code does not change on edit', async ({ api }) => {
    await api.send('PUT', `${B}/${id}`, payload(l, { name: `${P} edited`, code: 'ZZZ-999', email: 'qa.edited@example.com' }));
    expect((await (await api.get(`${B}/${id}`)).json()).code).toBe(code);
  });

  test('the city is fixed after creation (an edit with another city keeps the old one)', async ({ api }) => {
    test.skip(!l.otherCityId, 'only one active city');
    await api.send('PUT', `${B}/${id}`, payload(l, { name: `${P} edited`, cityId: l.otherCityId, email: 'qa.edited@example.com' }));
    expect((await (await api.get(`/suppliers/${id}`)).json()).cityId, 'cityId after an edit with another city').toBe(l.cityId);
  });

  test('a stale rowVersion is refused (two people editing the same supplier)', async ({ api }) => {
    const d = await (await api.get(`/suppliers/${id}`)).json();
    const first = await api.send('PUT', `/suppliers/${id}`, { ...d, name: `${P} edited` });
    expect(first.status(), await first.text()).toBeLessThan(300);
    const stale = await api.send('PUT', `/suppliers/${id}`, { ...d, name: `${P} stale` });
    expect(stale.status(), `stale edit HTTP ${stale.status()}`).toBeGreaterThanOrEqual(400);
    expect(stale.status()).toBeLessThan(500);
    expect((await (await api.get(`/suppliers/${id}`)).json()).name, 'the stale edit must not win').toBe(`${P} edited`);
  });

  test('the audit history shows the edit with the old and the new value', async ({ api }) => {
    const res = await api.get(`/core/audit?Page=1&PageSize=50&entityName=Supplier&entityId=${id}`);
    expect(res.status(), await res.text()).toBe(200);
    const text = JSON.stringify(rows(await res.json()));
    expect(rows(JSON.parse(text)).length, 'audit entries for the supplier').toBeGreaterThanOrEqual(2);
    expect(text, 'old name in the audit').toContain(P);
    expect(text, 'new name in the audit').toContain(`${P} edited`);
  });

  test('On hold -> Blocked works', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}`, payload(l, { name: `${P} edited`, status: BLOCKED, email: 'qa.edited@example.com' }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${B}/${id}`)).json()).statusName).toBe('Blocked');
  });

  test('Blocked -> On hold is refused (SUPPLIER_BLOCKED)', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}`, payload(l, { name: `${P} edited`, status: ONHOLD, email: 'qa.edited@example.com' }));
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('SUPPLIER_BLOCKED');
    expect((await (await api.get(`${B}/${id}`)).json()).statusName).toBe('Blocked');
  });

  test('a Blocked supplier cannot be edited (name, email, legal name stay)', async ({ api }) => {
    for (const over of [{ name: `${P} while blocked` }, { email: 'qa.blocked@example.com' }, { legalName: 'Changed while blocked' }]) {
      const res = await api.send('PUT', `${B}/${id}`, payload(l, { status: BLOCKED, name: `${P} edited`, email: 'qa.edited@example.com', ...over }));
      expect(res.status(), JSON.stringify(over)).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    }
    expect(await (await api.get(`/suppliers/${id}`)).json()).toMatchObject({ name: `${P} edited`, email: 'qa.edited@example.com' });
  });

  test('deactivate (DELETE): 204, the supplier stays in the system as inactive - never removed', async ({ api }) => {
    const res = await api.send('DELETE', `${B}/${id}`);
    expect(res.status(), await res.text()).toBe(204);
    const d = await api.get(`${B}/${id}`);
    expect(d.status()).toBe(200);
    expect((await d.json()).isActive).toBe(false);
    expect((await all(api)).some((s: any) => s.id === id), 'still in the list').toBe(true);
  });

  test('delete twice: the second call is not a server error', async ({ api }) => {
    expect((await api.send('DELETE', `${B}/${id}`)).status()).toBeLessThan(500);
  });

  test('activate on a Blocked supplier: answered cleanly (record what happens)', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}/activate`);
    test.info().annotations.push({ type: 'rule observed', description: `PUT activate on a Blocked, inactive supplier -> HTTP ${res.status()}; isActive now ${(await (await api.get(`${B}/${id}`)).json()).isActive}` });
    expect(res.status()).toBeLessThan(500);
  });
});

// ---------------------------------------------------------------- unknown / bad ids
test.describe('Supplier API: unknown and bad ids', () => {
  for (const [label, path] of [['GET detail', `${B}/999999999`], ['GET detail 2', '/suppliers/999999999']] as const) {
    test(`${label} of an unknown supplier: 404, not a server error`, async ({ api }) => {
      const res = await api.get(path);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect([404, 400]).toContain(res.status());
    });
  }
  test('edit, activate and delete of an unknown supplier: 404', async ({ api }) => {
    const l = await lookups(api);
    expect((await api.send('PUT', `${B}/999999999`, payload(l))).status()).toBe(404);
    expect((await api.send('PUT', `${B}/999999999/activate`)).status()).toBe(404);
    expect((await api.send('DELETE', `${B}/999999999`)).status()).toBe(404);
  });
  test('bad ids in the path give 4xx, never 5xx (get, edit, delete, activate)', async ({ api }) => {
    const l = await lookups(api);
    for (const id of ['abc', '0', '-1', '2147483648', '99999999999999999999', '1.5', '%00']) {
      for (const [m, p, d] of [['GET', `${B}/${id}`, undefined], ['PUT', `${B}/${id}`, payload(l)], ['DELETE', `${B}/${id}`, undefined], ['PUT', `${B}/${id}/activate`, undefined]] as const) {
        const res = await api.send(m, p, d);
        expect(res.status(), `${m} ${p}`).toBeGreaterThanOrEqual(400);
        expect(res.status(), `${m} ${p}`).toBeLessThan(500);
      }
    }
  });
});

// ---------------------------------------------------------------- input that must be refused (each test: nothing saved, strays retired)
test.describe('Supplier API: create input that must be refused (BUG if it saves)', () => {
  let l: any;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });
  test.afterAll(async ({ api }) => { for (const s of (await mine(api)).filter((x: any) => x.isActive || x.status !== BLOCKED)) await retire(api, s, l); });

  const base = { currencyId: 0 };
  const cases: [string, (l: any) => object][] = [
    ['an empty name', () => ({ name: '' })],
    ['a name of only spaces', () => ({ name: '   ' })],
    ['a name of 151 characters', () => ({ name: (`${P} n151 `).padEnd(151, 'n') })],
    ['a legal name of 300 characters', () => ({ name: `${P} legal300`, legalName: 'L'.repeat(300) })],
    ['an email that is not an email', () => ({ email: 'not-an-email' })],
    ['a city that does not exist', () => ({ cityId: 999999999 })],
    ['no city', () => ({ cityId: null })],
    ['status 0', () => ({ status: 0 })],
    ['status 4', () => ({ status: 4 })],
    ['status 99', () => ({ status: 99 })],
    ['status -1', () => ({ status: -1 })],
    ['status as text', () => ({ status: 'Approved' })],
    ['a service type that does not exist', () => ({ productTypeIds: [999999999] })],
    ['no default currency', () => ({ defaultCurrency: null })],
    ['a default currency that does not exist', (x: any) => ({ defaultCurrency: { ...payload(x).defaultCurrency, currencyId: 999999999 } })],
    ['payment term of 366 days', (x: any) => ({ defaultCurrency: { ...payload(x).defaultCurrency, paymentTermValue: 366 } })],
    ['payment term of -1 days', (x: any) => ({ defaultCurrency: { ...payload(x).defaultCurrency, paymentTermValue: -1 } })],
    ['a negative advance', (x: any) => ({ defaultCurrency: { ...payload(x).defaultCurrency, advanceValue: -5 } })],
    ['an advance of 101 percent', (x: any) => ({ defaultCurrency: { ...payload(x).defaultCurrency, advanceType: 1, advanceValue: 101 } })],
    ['a default currency that is not marked default', (x: any) => ({ defaultCurrency: { ...payload(x).defaultCurrency, isDefault: false } })],
  ];
  for (const [label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const before = new Set((await all(api)).map((s: any) => s.id));
      const name = `${P} neg ${label.replace(/\W+/g, '').slice(0, 14)}`;
      const res = await api.post(B, payload(l, { name, ...over(l) }));
      const saved = (await all(api)).filter((s: any) => !before.has(s.id));
      for (const s of saved) await retire(api, s, l);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(saved.map((s: any) => `${s.id} ${JSON.stringify(s.name)}`), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
  test('a name with spaces around it is saved trimmed', async ({ api }) => {
    const name = `   ${P} spaced   `;
    const before = new Set((await all(api)).map((s: any) => s.id));
    await api.post(B, payload(l, { name }));
    const saved = (await all(api)).filter((s: any) => !before.has(s.id));
    for (const s of saved) await retire(api, s, l);
    expect(saved.map((s: any) => s.name), 'saved names').toEqual([`${P} spaced`]);
  });
  test('wrong JSON types are refused (name as number, isActive as text, status as array)', async ({ api }) => {
    const before = new Set((await all(api)).map((s: any) => s.id));
    const codes: number[] = [];
    for (const over of [{ name: 12345 }, { isActive: 'yes' }, { status: [2] }, { productTypeIds: 'x' }, { cityId: 'Dubai' }]) codes.push((await api.post(B, payload(l, { name: `${P} types`, ...over }))).status());
    const saved = (await all(api)).filter((s: any) => !before.has(s.id));
    for (const s of saved) await retire(api, s, l);
    expect(codes.filter(c => c >= 500), `status codes ${codes.join(',')}`).toEqual([]);
    expect(saved.map((s: any) => s.name), `wrong-type bodies that were saved (codes ${codes.join(',')})`).toEqual([]);
  });
  test('no body, empty object, broken JSON and other content types are refused (4xx)', async ({ api }) => {
    for (const [data, ct] of [[undefined, 'application/json'], ['{}', 'application/json'], ['[]', 'application/json'], ['{"name":', 'application/json'], ['{"name":"x"}', 'text/plain'], ['name=x', 'application/x-www-form-urlencoded']] as const) {
      const res = await api.raw('POST', B, { data: data as any, headers: { 'Content-Type': ct } });
      expect(res.status(), `${ct} ${String(data)}`).toBeGreaterThanOrEqual(400);
      expect(res.status(), `${ct} ${String(data)}`).toBeLessThan(500);
    }
  });
  void base;
});

// RULE CHECK (16 Nov answers): "Same supplier name is allowed, the code must be unique". The API answers 400 DUPLICATE_SUPPLIER_NAME.
// Either the rule changed or this is a bug - raised as a question. Standalone so the chain keeps running.
test('Supplier API: a second supplier with the same name is allowed and gets its own code (rule of 16 Nov; API: DUPLICATE_SUPPLIER_NAME)', async ({ api }) => {
  const l = await lookups(api);
  const name = `${P} same name`;
  try {
    expect((await api.post(B, payload(l, { name }))).status()).toBe(201);
    const res = await api.post(B, payload(l, { name }));
    expect(res.status(), `second create with the same name: ${(await res.text()).slice(0, 120)}`).toBe(201);
  } finally {
    for (const s of (await all(api)).filter((x: any) => x.name === name && (x.isActive || x.status !== BLOCKED))) await retire(api, s, l);
  }
});

// FINDING 1 Dec: sub-resources of a supplier that does not exist answer 200 with an empty list instead of 404
for (const [label, path] of [['currencies', `${B}/999999999/currencies`], ['contacts (paged)', `${B}/999999999/contacts?page=1&pageSize=5`], ['contacts', '/suppliers/999999999/contacts'], ['products', '/suppliers/999999999/products'], ['addresses', `${B}/999999999/addresses`], ['documents', `${B}/999999999/documents`]] as const) {
  test(`Supplier API: GET ${label} of an unknown supplier is 404 (BUG: 200 empty)`, async ({ api }) => {
    const res = await api.get(path);
    expect(res.status(), `HTTP ${res.status()} for ${path}`).toBe(404);
  });
}

// FINDING 1 Dec: "Blocked = deactivated, nothing can be saved" - but a new contact CAN be added to a Blocked supplier. Own supplier, standalone.
test('Supplier API: nothing can be added to a Blocked supplier - a new contact is refused (BUG: saved)', async ({ api }) => {
  const l = await lookups(api);
  const name = `${P} blocked contact`;
  try {
    const created = await (await api.post(B, payload(l, { name }))).json();
    expect((await api.send('PUT', `${B}/${created.id}`, payload(l, { name, status: BLOCKED }))).status()).toBeLessThan(300);
    const roles = rows(await (await api.get('/core/application/contacttypes?page=1&pageSize=5&IsActive=true')).json());
    const res = await api.post(`${B}/${created.id}/contacts`, { name: 'QA Blocked Contact', contactTypeId: roles[0].id, email: 'qa.blocked.contact@example.com', isPrimaryContact: false, isActive: true });
    const after = rows(await (await api.get(`${B}/${created.id}/contacts?page=1&pageSize=50`)).json());
    expect(after.some((c: any) => c.name === 'QA Blocked Contact'), `contact added to a Blocked supplier (HTTP ${res.status()})`).toBe(false);
  } finally {
    for (const s of (await all(api)).filter((x: any) => x.name === name && (x.isActive || x.status !== BLOCKED))) await retire(api, s, l);
  }
});
