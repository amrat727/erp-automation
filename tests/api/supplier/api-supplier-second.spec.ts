import { test, expect, rows } from '../_helpers/api-fixtures';
import { REAL_NAMES } from '../_helpers/dmc-data';
import { SUP, BLOCKED, ONHOLD, MAIL, lookups, supplierBody, allSuppliers, supplierIds, newOwn, retire, retireNew, longText, contactRole } from '../_helpers/supplier-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - the APPROVAL flow and the SECOND endpoint set (/suppliers/{id}: detail PUT, contacts, POST /suppliers with a client-sent Code).
 * Approval is done only on a supplier this file created, for a few seconds, and every supplier it created ends Blocked + inactive (file afterAll, also on failure).
 * Real DMC suppliers are only read (an existing code is read to try a duplicate). Contact roles are existing DMC roles.
 * Status values: 1 Approved, 2 On hold, 3 Blocked. Not covered: approval by a LOW-ACCESS user ("only users whose restriction group allows it") - needs a second test user.
 */
const summary = async (api: any) => (await api.get(`${SUP}/summary`)).json();
const OPS_MAIL = REAL_NAMES.email('Operations Arabian Nights');

let before: Set<number>, L: any;
test.beforeAll(async ({ api }) => { L = await lookups(api); before = await supplierIds(api); });
test.afterAll(async ({ api }) => { if (before) await retireNew(api, L, before); });

// ======================================================================= approval flow
test.describe.serial('Supplier API: approval flow (Approved / On hold / Blocked)', () => {
  let l: any, id: number, base: any;
  const name = 'Arabian Nights Desert Tours LLC';
  const edited = 'Arabian Nights Desert and City Tours LLC';
  const put = (api: any, status: number, over: object = {}) => api.send('PUT', `${SUP}/${id}`, supplierBody(l, name, { status, ...over }));
  const state = async (api: any) => (await (await api.get(`${SUP}/${id}`)).json());

  test.beforeAll(async ({ api }) => { l = await lookups(api); base = await summary(api); const r = await api.post(SUP, supplierBody(l, name)); id = (await r.json()).id; });
  test.afterAll(async ({ api }) => { if (id) { const s = await state(api); if (s.isActive || s.status !== BLOCKED) await retire(api, id, l); } });

  test('a new supplier is On hold (status 2), approvalStatus agrees', async ({ api }) => {
    const s = await state(api);
    expect(s).toMatchObject({ status: ONHOLD, approvalStatus: 2, statusName: 'OnHold' });
  });

  test('On hold -> Approved: saved, and the summary moves one from On hold to Approved', async ({ api }) => {
    const pre = await summary(api);
    const res = await put(api, 1);
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await state(api)).toMatchObject({ status: 1, approvalStatus: 1, statusName: 'Approved' });
    const now = await summary(api);
    expect(now.approved - pre.approved, 'approved').toBe(1);
    expect(now.onHold - pre.onHold, 'on hold').toBe(-1);
    expect(now.active - pre.active, 'active unchanged').toBe(0);
  });

  test('an Approved supplier shows in the active supplier lookup', async ({ api }) => {
    const found = rows(await (await api.get(`/suppliers?search=${encodeURIComponent(name)}&activeOnly=true&take=20`)).json());
    const mine = found.find((s: any) => s.id === id);
    expect(mine?.name).toBe(name);
    expect(mine.approvalStatus).toBe(1);
  });

  test('Approved -> On hold is refused (INVALID_STATUS_CHANGE: On hold is only for new suppliers)', async ({ api }) => {
    const res = await put(api, ONHOLD);
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('INVALID_STATUS_CHANGE');
    expect((await state(api)).statusName).toBe('Approved');
  });

  test('an Approved supplier can be edited (name, email, legal name) and stays Approved', async ({ api }) => {
    const res = await put(api, 1, { name: edited, email: OPS_MAIL, legalName: edited });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await state(api)).toMatchObject({ name: edited, email: OPS_MAIL, statusName: 'Approved' });
  });

  test('Approved -> Blocked: the summary moves one from Approved to Blocked', async ({ api }) => {
    const pre = await summary(api);
    const res = await put(api, BLOCKED, { name: edited, legalName: edited, email: OPS_MAIL });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const now = await summary(api);
    expect(now.blocked - pre.blocked, 'blocked').toBe(1);
    expect(now.approved - pre.approved, 'approved').toBe(-1);
  });

  test('a Blocked supplier cannot be edited (SUPPLIER_BLOCKED) but can be Approved again', async ({ api }) => {
    const bad = await put(api, BLOCKED, { name: 'Arabian Nights Tours LLC', legalName: edited, email: OPS_MAIL });
    expect(bad.status()).toBe(400);
    expect(await bad.text()).toContain('SUPPLIER_BLOCKED');
    const res = await put(api, 1, { name: edited, legalName: edited, email: OPS_MAIL });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await state(api)).statusName).toBe('Approved');
  });

  test('the audit history shows the status changes (old and new value)', async ({ api }) => {
    const res = await api.get(`/core/audit?Page=1&PageSize=100&entityName=Supplier&entityId=${id}`);
    expect(res.status()).toBe(200);
    const text = JSON.stringify(rows(await res.json()));
    expect(text, 'a status change is in the audit').toMatch(/[Ss]tatus/);
  });

  test('Blocked again and deactivated: the summary is back to where it started', async ({ api }) => {
    await retire(api, id, l);
    const now = await summary(api);
    for (const k of ['active', 'approved', 'onHold', 'blocked']) expect(now[k], k).toBe(base[k]);
    expect(now.total - base.total).toBe(1);
  });
});

// one On hold supplier shared by the two "refused on edit" groups below (each check puts it back as it was)
let editTarget: number | undefined;
const EDIT_NAME = 'Falcon Crest Excursions LLC';
const editId = async (api: any, l: any) => editTarget ??= (await (await api.post(SUP, supplierBody(l, EDIT_NAME))).json()).id;

test.describe('Supplier API: status values that must be refused on edit (BUG if they save)', () => {
  let l: any, id: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = await editId(api, l); });
  for (const bad of [0, 4, 99, -1]) {
    test(`edit to status ${bad} is refused and the supplier keeps its status`, async ({ api }) => {
      const res = await api.send('PUT', `${SUP}/${id}`, supplierBody(l, EDIT_NAME, { status: bad }));
      const now = await (await api.get(`${SUP}/${id}`)).json();
      if (now.status !== ONHOLD) await api.send('PUT', `${SUP}/${id}`, supplierBody(l, EDIT_NAME, { status: ONHOLD }));
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(now.status, `status ${bad} was accepted on edit (HTTP ${res.status()}), the supplier now has status ${now.status}`).toBe(ONHOLD);
    });
  }
});

// ======================================================================= second endpoint set
test.describe.serial('Supplier API: the second endpoint set (/suppliers/{id})', () => {
  let l: any, id: number;
  const name = 'Golden Sands Leisure LLC';
  const v2 = 'Golden Sands Leisure and Tours LLC';
  const SALES = REAL_NAMES.email('Sales Golden Sands');
  const detail = async (api: any) => (await api.get(`/suppliers/${id}`)).json();
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = (await (await api.post(SUP, supplierBody(l, name))).json()).id; });

  test('detail PUT /suppliers/{id}: name, legal name, email, phone and external code are saved', async ({ api }) => {
    const d = await detail(api);
    const res = await api.send('PUT', `/suppliers/${id}`, { ...d, name: v2, legalName: v2, email: SALES, phone: '+971501112223', externalCode: 'VND-20431' });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await detail(api)).toMatchObject({ name: v2, legalName: v2, email: SALES, phone: '+971501112223', externalCode: 'VND-20431' });
  });
  test('the first endpoint shows the same values', async ({ api }) => {
    expect(await (await api.get(`${SUP}/${id}`)).json()).toMatchObject({ name: v2, email: SALES, externalCode: 'VND-20431' });
  });
  test('the rowVersion changes after every edit', async ({ api }) => {
    const a = await detail(api);
    await api.send('PUT', `/suppliers/${id}`, { ...a, phone: '+971501112224' });
    const b = await detail(api);
    expect(b.rowVersion).not.toBe(a.rowVersion);
  });
  test('content, products and service categories answer for the new supplier', async ({ api }) => {
    for (const p of [`/suppliers/${id}/content`, `/suppliers/${id}/products`, `/suppliers/${id}/service-categories`, `/suppliers/service-catalog?supplierId=${id}`]) expect((await api.get(p)).status(), p).toBe(200);
  });
  test('the service catalog marks the type selected at creation (Desert Safari) as selected', async ({ api }) => {
    const cat = await (await api.get(`/suppliers/service-catalog?supplierId=${id}`)).json();
    const t = cat.flatMap((c: any) => c.types ?? []).find((x: any) => x.id === l.productTypeId);
    expect(t?.isSelected, 'Desert Safari selected').toBe(true);
  });
  test('unknown supplier on the detail PUT gives 404', async ({ api }) => {
    const d = await detail(api);
    expect((await api.send('PUT', '/suppliers/999999999', { ...d, id: 999999999 })).status()).toBe(404);
  });
});

test.describe('Supplier API: detail PUT input that must be refused (BUG if it saves)', () => {
  let l: any, id: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = await editId(api, l); });
  const cases: [string, string, any][] = [['an empty name', 'name', ''], ['a name of 151 characters', 'name', longText(151)], ['a name of only spaces', 'name', '   '], ['an email that is not an email', 'email', 'not-an-email'], ['a legal name of 300 characters', 'legalName', longText(300)], ['status 99', 'status', 99]];
  for (const [label, field, value] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const d = await (await api.get(`/suppliers/${id}`)).json();
      const res = await api.send('PUT', `/suppliers/${id}`, { ...d, [field]: value });
      const now = await (await api.get(`/suppliers/${id}`)).json();
      const kept = now[field] === value;
      if (kept) await api.send('PUT', `/suppliers/${id}`, { ...now, [field]: d[field] });
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(kept, `${label} saved with HTTP ${res.status()}`).toBe(false);
    });
  }
});

// ======================================================================= POST /suppliers needs a client-sent Code
test.describe('Supplier API: POST /suppliers (the client sends the Code)', () => {
  let l: any;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });
  const code6 = (p: string) => `${p}-${String(Date.now()).slice(-6)}`;   // realistic code format, never DXB- (the system prefix)
  const make = (name: string, code: string | undefined, over: object = {}) => ({ code, name, legalName: name, externalCode: '', email: MAIL, phone: '', status: ONHOLD, approvalStatus: 2, isActive: true, cityId: l.cityId, supplierTypeId: String(l.productTypeId), supplierProducts: String(l.productTypeId), ...over });

  // 7 Dec build (PAPI-63 fix): the Code is no longer required - the system always gives its own code
  test('without a Code the create is accepted and the system gives the code', async ({ api }) => {
    const name = 'Emirates Heritage Tours LLC';
    const pre = await supplierIds(api);
    const res = await api.post('/suppliers', make(name, undefined));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const row = (await newOwn(api, pre, [name])).find((s: any) => s.name === name);
    expect(row?.code, 'system code').toMatch(/^[A-Z]{3}-\d+$/);
  });
  test('with a new unique Code the supplier is created On hold and shows in the list', async ({ api }) => {
    const name = 'Creek View Dhow Dinners LLC';
    const pre = await supplierIds(api);
    const res = await api.post('/suppliers', make(name, code6('CVD')));
    test.info().annotations.push({ type: 'POST /suppliers', description: `HTTP ${res.status()} ${(await res.text()).slice(0, 200)}` });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const row = (await newOwn(api, pre, [name])).find((s: any) => s.name === name);
    expect(row, 'in the list').toBeTruthy();
    expect(row.status).toBe(ONHOLD);
  });
  // FINDING candidate: the Code must be unique (rule) - an existing code is refused
  test('an EXISTING Code is refused (rule: the code must be unique)', async ({ api }) => {
    const name = 'Sand Dune Adventures LLC';
    const list = await allSuppliers(api);
    const existing = list.find((s: any) => s.code === 'DXB-001')?.code ?? list[0].code;   // only READ from a real supplier
    const pre = new Set<number>(list.map((s: any) => s.id));
    const res = await api.post('/suppliers', make(name, existing));
    const after = await allSuppliers(api);
    const twins = after.filter((s: any) => s.code === existing);
    for (const s of await newOwn(api, pre, [name])) await retire(api, s.id, l);   // cleaned at once
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    expect(twins.length, `suppliers with code ${existing} after the create (HTTP ${res.status()}, ${after.length - list.length} added)`).toBe(1);
  });
  // FINDING 1 Dec: the Code is REQUIRED (400 without it) but then IGNORED - the supplier gets the next system code (DXB-nnn), whatever was sent.
  test('a Code that is sent is ignored - the system code is used (rule: code is system-generated)', async ({ api }) => {
    const code = code6('SKY');
    const [a, b] = ['Skyline Balloon Adventures LLC', 'Skyline Balloon Flights LLC'];
    const pre = await supplierIds(api);
    await api.post('/suppliers', make(a, code));
    await api.post('/suppliers', make(b, code));
    const mine = (await newOwn(api, pre, [a, b])).filter((s: any) => [a, b].includes(s.name));
    expect(new Set(mine.map((s: any) => s.code)).size, 'codes are unique').toBe(mine.length);   // unique: passes
    expect(mine.map((s: any) => s.code), `the sent code ${code} must not be used`).not.toContain(code);
    for (const s of mine) expect(s.code).toMatch(/^[A-Z]{3}-\d+$/);
  });
  test('a Code of 200 characters or with symbols is refused cleanly (never a server error)', async ({ api }) => {
    const codes: number[] = [];
    for (const code of ['C'.repeat(200), '!!@@##', '  ', "x'; DROP TABLE Suppliers;--"]) codes.push((await api.post('/suppliers', make('Royal Mirage Excursions LLC', code))).status());
    expect(codes.filter(c => c >= 500), codes.join(',')).toEqual([]);
  });
});

// ======================================================================= contacts through the second endpoint
test.describe.serial('Supplier API: contacts through /suppliers/{id}/contacts', () => {
  let l: any, id: number, role: any;
  const name = 'Oud Metha Travel Services LLC';
  const CN = 'Priya Mehta', CN2 = 'Arjun Mehta';
  const C = () => `/suppliers/${id}/contacts`;
  const contact = (over: object = {}) => ({ id: 0, supplierId: id, contactTypeId: role.id, name: CN, designation: 'Reservations Manager', email: REAL_NAMES.email(CN), mobile: '', phone: '', fax: '', department: '', isPrimaryContact: true, isActive: true, ...over });
  const list = async (api: any) => rows(await (await api.get(C())).json());

  test.beforeAll(async ({ api }) => {
    l = await lookups(api);
    role = await contactRole(api);
    id = (await (await api.post(SUP, supplierBody(l, name))).json()).id;
  });

  test('add a primary contact (through the first endpoint) and list it through the second', async ({ api }) => {
    const res = await api.post(`${SUP}/${id}/contacts`, { name: CN, contactTypeId: role.id, designation: 'Reservations Manager', email: REAL_NAMES.email(CN), isPrimaryContact: true, isActive: true });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const c = (await list(api)).find((x: any) => x.name === CN);
    expect(c).toBeTruthy();
    expect(c).toMatchObject({ isPrimaryContact: true, isActive: true });
  });
  test('the first endpoint lists the same contact', async ({ api }) => {
    const l1 = rows(await (await api.get(`${SUP}/${id}/contacts?page=1&pageSize=50`)).json());
    expect(l1.map((c: any) => c.name)).toContain(CN);
  });
  test('edit the contact', async ({ api }) => {
    const c = (await list(api)).find((x: any) => x.name === CN);
    const res = await api.send('PUT', `${C()}/${c.id}`, contact({ id: c.id, designation: 'Sales Director' }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api)).find((x: any) => x.id === c.id).designation).toBe('Sales Director');
  });
  test('the activeOnly filter hides inactive contacts', async ({ api }) => {
    await api.post(`${SUP}/${id}/contacts`, { name: CN2, contactTypeId: role.id, email: REAL_NAMES.email(CN2), isPrimaryContact: false, isActive: true });
    const b = (await list(api)).find((x: any) => x.name === CN2);
    await api.send('DELETE', `${C()}/${b.id}`);
    const active = rows(await (await api.get(`${C()}?activeOnly=true`)).json());
    expect(active.map((x: any) => x.id)).not.toContain(b.id);
  });
  test('unknown contact id gives 404 on edit and delete', async ({ api }) => {
    expect((await api.send('PUT', `${C()}/999999999`, contact({ id: 999999999 }))).status()).toBe(404);
    expect((await api.send('DELETE', `${C()}/999999999`)).status()).toBe(404);
  });
});

// FINDING 1 Dec: POST /suppliers/{id}/contacts (second endpoint) answers 400 "Contact Type 'Admin' is deactivated" for ANY contactTypeId (the first endpoint accepts the same active role).
test('Supplier API: a contact can be added through /suppliers/{id}/contacts with an ACTIVE role (BUG: always "Admin is deactivated")', async ({ api }) => {
  const l = await lookups(api);
  const role = await contactRole(api);
  const name = 'Bur Dubai Heritage Walks LLC';
  const pre = await supplierIds(api);
  try {
    const id = (await (await api.post(SUP, supplierBody(l, name))).json()).id;
    const res = await api.post(`/suppliers/${id}/contacts`, { id: 0, supplierId: id, contactTypeId: role.id, name: 'Elena Novak', designation: '', email: REAL_NAMES.email('Elena Novak'), mobile: '', phone: '', fax: '', department: '', isPrimaryContact: true, isActive: true });
    expect(res.status(), `HTTP ${res.status()}: ${(await res.text()).slice(0, 140)}`).toBeLessThan(300);
  } finally { await retireNew(api, l, pre, [name]); }
});

// FINDING 1 Dec: through /suppliers/{id}/contacts the ONLY (primary) contact can be made non-primary (204); the first endpoint refuses it (PRIMARY_CONTACT_REQUIRED).
test('Supplier API: the only primary contact cannot be made non-primary through /suppliers/{id}/contacts (BUG: 204)', async ({ api }) => {
  const l = await lookups(api);
  const role = await contactRole(api);
  const name = 'Al Seef Water Sports LLC';
  const pre = await supplierIds(api);
  try {
    const id = (await (await api.post(SUP, supplierBody(l, name))).json()).id;
    await api.post(`${SUP}/${id}/contacts`, { name: 'Rahul Iyer', contactTypeId: role.id, email: REAL_NAMES.email('Rahul Iyer'), isPrimaryContact: true, isActive: true });
    const c = rows(await (await api.get(`/suppliers/${id}/contacts`)).json())[0];
    const res = await api.send('PUT', `/suppliers/${id}/contacts/${c.id}`, { ...c, isPrimaryContact: false });
    expect(res.status(), 'HTTP status of making the only primary contact non-primary').toBe(400);
  } finally { await retireNew(api, l, pre, [name]); }
});
