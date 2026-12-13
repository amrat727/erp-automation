import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { REAL_NAMES } from '../_helpers/dmc-data';
import { SUP as B, ONHOLD, BLOCKED, MAIL, lookups, supplierBody, allSuppliers as all, supplierIds, newOwn, retire, retireNew, longText, contactRole } from '../_helpers/supplier-helpers';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - create / edit / status flow / deactivate, on suppliers this file creates (realistic names, @example.invalid emails).
 * Rules (product owner, supplier-business-rules): created On hold; On hold -> Approved or Blocked; a Blocked supplier cannot go back to On hold
 * and cannot be edited; suppliers are never deleted (DELETE = deactivate); the same name is allowed, the code must be unique; city is fixed after creation.
 * SAFETY: no supplier is ever Approved here; every supplier this file creates ends BLOCKED and INACTIVE (file afterAll), also when a check fails.
 * Real DMC suppliers are never changed. Failing-on-purpose checks (bug evidence) are OUTSIDE the serial chain.
 */
const P = REAL_NAMES.supplier[2];                       // Pearl Coast Dhow Cruises LLC (Al Khayma is kept On hold for Contracts / Accounts)
const P2 = 'Pearl Coast Dhow Cruises and Charters LLC'; // the edited name
const MAIL2 = REAL_NAMES.email('Operations Al Khayma');
const NEG = 'Hatta Mountain Adventures LLC';
const payload = (l: any, over: object = {}) => supplierBody(l, P, over);

// every supplier created by this file is retired at the end (Blocked + inactive)
let before: Set<number>, L: any;
test.beforeAll(async ({ api }) => { L = await lookups(api); before = await supplierIds(api); });
test.afterAll(async ({ api }) => { if (before) await retireNew(api, L, before); });

test.describe.serial('Supplier API: create, edit, status flow, deactivate', () => {
  let l: any, id: number, code: string;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });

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
    expect(d2).toMatchObject({ id, code, name: P, email: MAIL });
    expect(d2.rowVersion, 'rowVersion for concurrency control').toBeTruthy();
  });

  test('the default currency and service type were saved', async ({ api }) => {
    const cur = rows(await (await api.get(`${B}/${id}/currencies`)).json());
    expect(cur).toHaveLength(1);
    expect(cur[0]).toMatchObject({ currencyId: l.currencyId, isDefault: true, paymentTermValue: 30 });
    expect((await (await api.get(`/suppliers/${id}`)).json()).supplierProducts).toBe(String(l.productTypeId));
  });

  test('a second supplier cannot use an existing code', async ({ api }) => {
    const name = 'Sand Dune Adventures LLC';
    const pre = await supplierIds(api);
    const res = await api.post(B, payload(l, { name, legalName: name, code }));
    const after = await all(api);
    const made = await newOwn(api, pre, [name]);
    for (const s of made) await retire(api, s.id, l);
    // the API may refuse (4xx) or ignore the code in the body and give a fresh one - both keep codes unique
    test.info().annotations.push({ type: 'rule observed', description: `create with an existing code -> HTTP ${res.status()}; new supplier code: ${made[0]?.code}` });
    expect(res.status()).toBeLessThan(500);
    expect(after.filter((x: any) => x.code === code), 'suppliers with that code').toHaveLength(1);
    expect(pre.size).toBeGreaterThan(0);
  });

  test('edit On hold: name, legal name and email change and are saved', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}`, payload(l, { name: P2, legalName: P2, email: MAIL2 }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`/suppliers/${id}`)).json()).toMatchObject({ name: P2, legalName: P2, email: MAIL2 });
  });

  test('the code does not change on edit', async ({ api }) => {
    await api.send('PUT', `${B}/${id}`, payload(l, { name: P2, legalName: P2, code: 'ALK-999', email: MAIL2 }));
    expect((await (await api.get(`${B}/${id}`)).json()).code).toBe(code);
  });

  test('the city is fixed after creation (an edit with another city keeps the old one)', async ({ api }) => {
    test.skip(!l.otherCityId, 'only one active city');
    await api.send('PUT', `${B}/${id}`, payload(l, { name: P2, legalName: P2, cityId: l.otherCityId, email: MAIL2 }));
    expect((await (await api.get(`/suppliers/${id}`)).json()).cityId, 'cityId after an edit with another city').toBe(l.cityId);
  });

  test('a stale rowVersion is refused (two people editing the same supplier)', async ({ api }) => {
    const d = await (await api.get(`/suppliers/${id}`)).json();
    const first = await api.send('PUT', `/suppliers/${id}`, { ...d, name: P2 });
    expect(first.status(), await first.text()).toBeLessThan(300);
    const stale = await api.send('PUT', `/suppliers/${id}`, { ...d, name: 'Pearl Coast Dinner Cruises LLC' });
    expect(stale.status(), `stale edit HTTP ${stale.status()}`).toBeGreaterThanOrEqual(400);
    expect(stale.status()).toBeLessThan(500);
    expect((await (await api.get(`/suppliers/${id}`)).json()).name, 'the stale edit must not win').toBe(P2);
  });

  test('the audit history shows the edit with the old and the new value', async ({ api }) => {
    const res = await api.get(`/core/audit?Page=1&PageSize=50&entityName=Supplier&entityId=${id}`);
    expect(res.status(), await res.text()).toBe(200);
    const text = JSON.stringify(rows(await res.json()));
    expect(rows(JSON.parse(text)).length, 'audit entries for the supplier').toBeGreaterThanOrEqual(2);
    expect(text, 'old name in the audit').toContain(P);
    expect(text, 'new name in the audit').toContain(P2);
  });

  test('On hold -> Blocked works', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}`, payload(l, { name: P2, legalName: P2, status: BLOCKED, email: MAIL2 }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${B}/${id}`)).json()).statusName).toBe('Blocked');
  });

  test('Blocked -> On hold is refused (SUPPLIER_BLOCKED)', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${id}`, payload(l, { name: P2, legalName: P2, status: ONHOLD, email: MAIL2 }));
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('SUPPLIER_BLOCKED');
    expect((await (await api.get(`${B}/${id}`)).json()).statusName).toBe('Blocked');
  });

  test('a Blocked supplier cannot be edited (name, email, legal name stay)', async ({ api }) => {
    for (const over of [{ name: 'Pearl Coast Dinner Cruises LLC' }, { email: REAL_NAMES.email('Sales Al Khayma') }, { legalName: 'Pearl Coast Dinner Cruises LLC' }]) {
      const res = await api.send('PUT', `${B}/${id}`, payload(l, { status: BLOCKED, name: P2, legalName: P2, email: MAIL2, ...over }));
      expect(res.status(), JSON.stringify(over)).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    }
    expect(await (await api.get(`/suppliers/${id}`)).json()).toMatchObject({ name: P2, email: MAIL2, legalName: P2 });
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
    // leave it inactive again
    await api.send('DELETE', `${B}/${id}`);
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

// ---------------------------------------------------------------- input that must be refused (each test: nothing saved, strays retired at once)
test.describe('Supplier API: create input that must be refused (BUG if it saves)', () => {
  let l: any;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });
  const neg = (x: any, over: object = {}) => supplierBody(x, NEG, over);

  const cases: [string, (l: any) => object][] = [
    ['an empty name', () => ({ name: '' })],
    ['a name of only spaces', () => ({ name: '   ' })],
    ['a name of 151 characters', () => ({ name: longText(151), legalName: NEG })],
    ['a legal name of 300 characters', () => ({ legalName: longText(300) })],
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
    ['a default currency that does not exist', (x: any) => ({ defaultCurrency: { ...neg(x).defaultCurrency, currencyId: 999999999 } })],
    ['payment term of 366 days', (x: any) => ({ defaultCurrency: { ...neg(x).defaultCurrency, paymentTermValue: 366 } })],
    ['payment term of -1 days', (x: any) => ({ defaultCurrency: { ...neg(x).defaultCurrency, paymentTermValue: -1 } })],
    ['a negative advance', (x: any) => ({ defaultCurrency: { ...neg(x).defaultCurrency, advanceValue: -5 } })],
    ['an advance of 101 percent', (x: any) => ({ defaultCurrency: { ...neg(x).defaultCurrency, advanceType: 1, advanceValue: 101 } })],
    ['a default currency that is not marked default', (x: any) => ({ defaultCurrency: { ...neg(x).defaultCurrency, isDefault: false } })],
  ];
  for (const [label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const pre = await supplierIds(api);
      const res = await api.post(B, neg(l, over(l)));
      const saved = await newOwn(api, pre, [NEG]);
      for (const s of saved) await retire(api, s.id, l);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(saved.map((s: any) => `${s.id} ${JSON.stringify(s.name)}`), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
  test('a name with spaces around it is saved trimmed', async ({ api }) => {
    const pre = await supplierIds(api);
    await api.post(B, neg(l, { name: `   ${NEG}   ` }));
    const saved = await newOwn(api, pre, [NEG]);
    for (const s of saved) await retire(api, s.id, l);
    expect(saved.map((s: any) => s.name), 'saved names').toEqual([NEG]);
  });
  test('wrong JSON types are refused (name as number, isActive as text, status as array)', async ({ api }) => {
    const pre = await supplierIds(api);
    const codes: number[] = [];
    for (const over of [{ name: 12345 }, { isActive: 'yes' }, { status: [2] }, { productTypeIds: 'x' }, { cityId: 'Dubai' }]) codes.push((await api.post(B, neg(l, over))).status());
    const saved = await newOwn(api, pre, [NEG, '12345']);
    for (const s of saved) await retire(api, s.id, l);
    expect(codes.filter(c => c >= 500), `status codes ${codes.join(',')}`).toEqual([]);
    expect(saved.map((s: any) => s.name), `wrong-type bodies that were saved (codes ${codes.join(',')})`).toEqual([]);
  });
  test('no body, empty object, broken JSON and other content types are refused (4xx)', async ({ api }) => {
    for (const [data, ct] of [[undefined, 'application/json'], ['{}', 'application/json'], ['[]', 'application/json'], ['{"name":', 'application/json'], ['{"name":"Sand Dune Adventures LLC"}', 'text/plain'], ['name=Sand+Dune+Adventures+LLC', 'application/x-www-form-urlencoded']] as const) {
      const res = await api.raw('POST', B, { data: data as any, headers: { 'Content-Type': ct } });
      expect(res.status(), `${ct} ${String(data)}`).toBeGreaterThanOrEqual(400);
      expect(res.status(), `${ct} ${String(data)}`).toBeLessThan(500);
    }
  });
});

// RULE CHECK (16 Nov answers): "Same supplier name is allowed, the code must be unique". The API answers 400 DUPLICATE_SUPPLIER_NAME.
// Either the rule changed or this is a bug - raised as a question. Standalone so the chain keeps running.
test('Supplier API: a second supplier with the same name is allowed and gets its own code (rule of 16 Nov; API: DUPLICATE_SUPPLIER_NAME)', async ({ api }) => {
  const l = await lookups(api);
  const name = 'Pearl Coast Dhow Cruises LLC';
  const pre = await supplierIds(api);
  try {
    expect((await api.post(B, supplierBody(l, name))).status()).toBe(201);
    const res = await api.post(B, supplierBody(l, name));
    expect(res.status(), `second create with the same name: ${(await res.text()).slice(0, 120)}`).toBe(201);
  } finally {
    await retireNew(api, l, pre, [name]);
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
  const name = 'Marina Star Yachts LLC';
  const contactName = 'Rashid Al Mansoori';
  const pre = await supplierIds(api);
  try {
    const created = await (await api.post(B, supplierBody(l, name))).json();
    expect((await api.send('PUT', `${B}/${created.id}`, supplierBody(l, name, { status: BLOCKED }))).status()).toBeLessThan(300);
    const role = await contactRole(api);
    const res = await api.post(`${B}/${created.id}/contacts`, { name: contactName, contactTypeId: role.id, email: REAL_NAMES.email(contactName), isPrimaryContact: false, isActive: true });
    const after = rows(await (await api.get(`${B}/${created.id}/contacts?page=1&pageSize=50`)).json());
    expect(after.some((c: any) => c.name === contactName), `contact added to a Blocked supplier (HTTP ${res.status()})`).toBe(false);
  } finally {
    await retireNew(api, l, pre, [name]);
  }
});
