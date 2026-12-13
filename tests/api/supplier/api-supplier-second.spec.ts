import { test, expect, rows } from '../_helpers/api-fixtures';
import { SUP, BLOCKED, ONHOLD, STAMP, lookups, supplierBody, allSuppliers, retire, retireAll } from '../_helpers/supplier-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - the APPROVAL flow and the SECOND endpoint set (/suppliers/{id}: detail PUT, contacts, POST /suppliers with a client-sent Code).
 * Approval is done on QA suppliers only, for a few seconds each, and every supplier is put back to Blocked + inactive in afterAll (also on failure).
 * Status values: 1 Approved, 2 On hold, 3 Blocked. Not covered: approval by a LOW-ACCESS user ("only users whose restriction group allows it") - needs a second test user.
 */
const MARK = `QA Auto API Supplier ${STAMP} Appr`;
const summary = async (api: any) => (await api.get(`${SUP}/summary`)).json();

// ======================================================================= approval flow
test.describe.serial('Supplier API: approval flow (Approved / On hold / Blocked)', () => {
  let l: any, id: number, base: any;
  const name = `${MARK} Flow`;
  const put = (api: any, status: number, over: object = {}) => api.send('PUT', `${SUP}/${id}`, supplierBody(l, name, { status, ...over }));
  const state = async (api: any) => (await (await api.get(`${SUP}/${id}`)).json());

  test.beforeAll(async ({ api }) => { l = await lookups(api); base = await summary(api); const r = await api.post(SUP, supplierBody(l, name)); id = (await r.json()).id; });
  test.afterAll(async ({ api }) => { await retireAll(api, l, MARK); });

  test('a new supplier is On hold (status 2), approvalStatus agrees', async ({ api }) => {
    const s = await state(api);
    expect(s).toMatchObject({ status: ONHOLD, approvalStatus: 2, statusName: 'OnHold' });
  });

  test('On hold -> Approved: saved, and the summary moves one from On hold to Approved', async ({ api }) => {
    const before = await summary(api);
    const res = await put(api, 1);
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await state(api)).toMatchObject({ status: 1, approvalStatus: 1, statusName: 'Approved' });
    const now = await summary(api);
    expect(now.approved - before.approved, 'approved').toBe(1);
    expect(now.onHold - before.onHold, 'on hold').toBe(-1);
    expect(now.active - before.active, 'active unchanged').toBe(0);
  });

  test('an Approved supplier shows in the active supplier lookup', async ({ api }) => {
    const found = rows(await (await api.get(`/suppliers?search=${encodeURIComponent(MARK)}&activeOnly=true&take=20`)).json());
    expect(found.map((s: any) => s.name)).toContain(name);
    expect(found.find((s: any) => s.name === name).approvalStatus).toBe(1);
  });

  test('Approved -> On hold is refused (INVALID_STATUS_CHANGE: On hold is only for new suppliers)', async ({ api }) => {
    const res = await put(api, ONHOLD);
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('INVALID_STATUS_CHANGE');
    expect((await state(api)).statusName).toBe('Approved');
  });

  test('an Approved supplier can be edited (name, email, legal name) and stays Approved', async ({ api }) => {
    const res = await put(api, 1, { name: `${name} edited`, email: 'qa.approved@example.com', legalName: `${name} edited LLC` });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await state(api)).toMatchObject({ name: `${name} edited`, email: 'qa.approved@example.com', statusName: 'Approved' });
  });

  test('Approved -> Blocked: the summary moves one from Approved to Blocked', async ({ api }) => {
    const before = await summary(api);
    const res = await put(api, BLOCKED, { name: `${name} edited`, email: 'qa.approved@example.com' });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const now = await summary(api);
    expect(now.blocked - before.blocked, 'blocked').toBe(1);
    expect(now.approved - before.approved, 'approved').toBe(-1);
  });

  test('a Blocked supplier cannot be edited (SUPPLIER_BLOCKED) but can be Approved again', async ({ api }) => {
    const bad = await put(api, BLOCKED, { name: `${name} blocked edit`, email: 'qa.approved@example.com' });
    expect(bad.status()).toBe(400);
    expect(await bad.text()).toContain('SUPPLIER_BLOCKED');
    const res = await put(api, 1, { name: `${name} edited`, email: 'qa.approved@example.com' });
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

test.describe('Supplier API: status values that must be refused on edit (BUG if they save)', () => {
  let l: any, id: number;
  const name = `${MARK} Status edit`;
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = (await (await api.post(SUP, supplierBody(l, name))).json()).id; });
  test.afterAll(async ({ api }) => { await retireAll(api, l, MARK); });
  for (const bad of [0, 4, 99, -1]) {
    test(`edit to status ${bad} is refused and the supplier keeps its status`, async ({ api }) => {
      const res = await api.send('PUT', `${SUP}/${id}`, supplierBody(l, name, { status: bad }));
      const now = await (await api.get(`${SUP}/${id}`)).json();
      if (now.status !== ONHOLD) await api.send('PUT', `${SUP}/${id}`, supplierBody(l, name, { status: ONHOLD }));
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(now.status, `status ${bad} was accepted on edit (HTTP ${res.status()}), the supplier now has status ${now.status}`).toBe(ONHOLD);
    });
  }
});

// ======================================================================= second endpoint set
test.describe.serial('Supplier API: the second endpoint set (/suppliers/{id})', () => {
  let l: any, id: number;
  const name = `${MARK} Second`;
  const detail = async (api: any) => (await api.get(`/suppliers/${id}`)).json();
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = (await (await api.post(SUP, supplierBody(l, name))).json()).id; });
  test.afterAll(async ({ api }) => { await retireAll(api, l, MARK); });

  test('detail PUT /suppliers/{id}: name, legal name, email, phone and external code are saved', async ({ api }) => {
    const d = await detail(api);
    const res = await api.send('PUT', `/suppliers/${id}`, { ...d, name: `${name} v2`, legalName: 'QA Second LLC', email: 'qa.second@example.com', phone: '+971501112223', externalCode: 'EXT-QA-1' });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await detail(api)).toMatchObject({ name: `${name} v2`, legalName: 'QA Second LLC', email: 'qa.second@example.com', phone: '+971501112223', externalCode: 'EXT-QA-1' });
  });
  test('the first endpoint shows the same values', async ({ api }) => {
    expect(await (await api.get(`${SUP}/${id}`)).json()).toMatchObject({ name: `${name} v2`, email: 'qa.second@example.com', externalCode: 'EXT-QA-1' });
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
  test('the service catalog marks the types selected at creation (Hotel) as selected', async ({ api }) => {
    const cat = await (await api.get(`/suppliers/service-catalog?supplierId=${id}`)).json();
    const hotel = cat.flatMap((c: any) => c.types).find((t: any) => t.name === 'Hotel');
    expect(hotel.isSelected, 'Hotel selected').toBe(true);
  });
  test('unknown supplier on the detail PUT gives 404', async ({ api }) => {
    const d = await detail(api);
    expect((await api.send('PUT', '/suppliers/999999999', { ...d, id: 999999999 })).status()).toBe(404);
  });
});

test.describe('Supplier API: detail PUT input that must be refused (BUG if it saves)', () => {
  let l: any, id: number;
  const name = `${MARK} Detail neg`;
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = (await (await api.post(SUP, supplierBody(l, name))).json()).id; });
  test.afterAll(async ({ api }) => { await retireAll(api, l, MARK); });
  const cases: [string, string, any][] = [['an empty name', 'name', ''], ['a name of 151 characters', 'name', 'N'.repeat(151)], ['a name of only spaces', 'name', '   '], ['an email that is not an email', 'email', 'not-an-email'], ['a legal name of 300 characters', 'legalName', 'L'.repeat(300)], ['status 99', 'status', 99]];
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
  test.afterAll(async ({ api }) => { await retireAll(api, l, MARK); });
  const make = (n: string, code: string, over: object = {}) => ({ code, name: `${MARK} ${n}`, legalName: `${MARK} ${n} LLC`, externalCode: '', email: 'qa.api.supplier@example.com', phone: '', status: ONHOLD, approvalStatus: 2, isActive: true, cityId: l.cityId, supplierTypeId: '1', supplierProducts: '1', ...over });

  // 7 Dec build (PAPI-63 fix): the Code is no longer required - the system always gives its own code
  test('without a Code the create is accepted and the system gives the code', async ({ api }) => {
    const res = await api.post('/suppliers', make('nocode', '', { code: undefined }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const row = (await allSuppliers(api)).find((s: any) => s.name === `${MARK} nocode`);
    expect(row?.code, 'system code').toMatch(/^[A-Z]{3}-\d+$/);
  });
  test('with a new unique Code the supplier is created On hold and shows in the list', async ({ api }) => {
    const code = `QAAPI-${STAMP}`;
    const res = await api.post('/suppliers', make('unique', code));
    test.info().annotations.push({ type: 'POST /suppliers', description: `HTTP ${res.status()} ${(await res.text()).slice(0, 200)}` });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const row = (await allSuppliers(api)).find((s: any) => s.name === `${MARK} unique`);
    expect(row, 'in the list').toBeTruthy();
    expect(row.status).toBe(ONHOLD);
  });
  // FINDING candidate: the Code must be unique (rule) - an existing code is refused
  test('an EXISTING Code is refused (rule: the code must be unique)', async ({ api }) => {
    const existing = (await allSuppliers(api)).find((s: any) => s.code === 'DXB-001')?.code ?? (await allSuppliers(api))[0].code;
    const before = (await allSuppliers(api)).length;
    const res = await api.post('/suppliers', make('dupcode', existing));
    const after = await allSuppliers(api);
    const twins = after.filter((s: any) => s.code === existing);
    await retireAll(api, l, `${MARK} dupcode`);
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    expect(twins.length, `suppliers with code ${existing} after the create (HTTP ${res.status()}, ${after.length - before} added)`).toBe(1);
  });
  // FINDING 1 Dec: the Code is REQUIRED (400 without it) but then IGNORED - the supplier gets the next system code (DXB-nnn), whatever was sent.
  test('a Code that is sent is ignored - the system code is used (rule: code is system-generated)', async ({ api }) => {
    const code = `QAAPI2-${STAMP}`;
    await api.post('/suppliers', make('twice a', code));
    await api.post('/suppliers', make('twice b', code));
    const mine = (await allSuppliers(api)).filter((s: any) => String(s.name).startsWith(`${MARK} twice`));
    expect(new Set(mine.map((s: any) => s.code)).size, 'codes are unique').toBe(mine.length);   // unique: passes
    expect(mine.map((s: any) => s.code), `the sent code ${code} must not be used`).not.toContain(code);
    for (const s of mine) expect(s.code).toMatch(/^[A-Z]{3}-\d+$/);
  });
  test('a Code of 200 characters or with symbols is refused cleanly (never a server error)', async ({ api }) => {
    const codes: number[] = [];
    for (const code of ['C'.repeat(200), '!!@@##', '  ', "x'; DROP TABLE Suppliers;--"]) codes.push((await api.post('/suppliers', make(`code ${codes.length}`, code))).status());
    expect(codes.filter(c => c >= 500), codes.join(',')).toEqual([]);
  });
});

// ======================================================================= contacts through the second endpoint
test.describe.serial('Supplier API: contacts through /suppliers/{id}/contacts', () => {
  let l: any, id: number, role: any;
  const name = `${MARK} Contacts2`;
  const C = () => `/suppliers/${id}/contacts`;
  const contact = (over: object = {}) => ({ id: 0, supplierId: id, contactTypeId: role.id, name: 'QA Auto API Second Contact', designation: 'Manager', email: `qa.c2.${STAMP.toLowerCase()}@example.com`, mobile: '', phone: '', fax: '', department: '', isPrimaryContact: true, isActive: true, ...over });
  const list = async (api: any) => rows(await (await api.get(C())).json());

  test.beforeAll(async ({ api }) => {
    l = await lookups(api);
    const RN = 'QA Auto API Contact role';
    const find = async () => rows(await (await api.get(`/core/application/contacttypes?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(RN)}`)).json()).find((r: any) => r.name === RN);
    role = await find(); if (!role) { await api.post('/core/application/contacttypes', { name: RN, isActive: true }); role = await find(); }
    id = (await (await api.post(SUP, supplierBody(l, name))).json()).id;
  });
  test.afterAll(async ({ api }) => { await retireAll(api, l, MARK); });

  test('add a primary contact (through the first endpoint) and list it through the second', async ({ api }) => {
    const res = await api.post(`${SUP}/${id}/contacts`, { name: 'QA Auto API Second Contact', contactTypeId: role.id, designation: 'Manager', email: `qa.c2.${STAMP.toLowerCase()}@example.com`, isPrimaryContact: true, isActive: true });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const c = (await list(api)).find((x: any) => x.name === 'QA Auto API Second Contact');
    expect(c).toBeTruthy();
    expect(c).toMatchObject({ isPrimaryContact: true, isActive: true });
  });
  test('the first endpoint lists the same contact', async ({ api }) => {
    const l1 = rows(await (await api.get(`${SUP}/${id}/contacts?page=1&pageSize=50`)).json());
    expect(l1.map((c: any) => c.name)).toContain('QA Auto API Second Contact');
  });
  test('edit the contact', async ({ api }) => {
    const c = (await list(api)).find((x: any) => x.name === 'QA Auto API Second Contact');
    const res = await api.send('PUT', `${C()}/${c.id}`, contact({ id: c.id, designation: 'Director' }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api)).find((x: any) => x.id === c.id).designation).toBe('Director');
  });
  test('the activeOnly filter hides inactive contacts', async ({ api }) => {
    await api.post(`${SUP}/${id}/contacts`, { name: 'QA Auto API Second Contact B', contactTypeId: role.id, email: 'qa.c2b@example.com', isPrimaryContact: false, isActive: true });
    const b = (await list(api)).find((x: any) => x.name === 'QA Auto API Second Contact B');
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
  const RN = 'QA Auto API Contact role';
  const role = rows(await (await api.get(`/core/application/contacttypes?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(RN)}`)).json()).find((r: any) => r.name === RN);
  const name = `${MARK} Contacts2 own`;
  try {
    const id = (await (await api.post(SUP, supplierBody(l, name))).json()).id;
    const res = await api.post(`/suppliers/${id}/contacts`, { id: 0, supplierId: id, contactTypeId: role.id, name: 'QA Second Create', designation: '', email: 'qa.second.create@example.com', mobile: '', phone: '', fax: '', department: '', isPrimaryContact: true, isActive: true });
    expect(res.status(), `HTTP ${res.status()}: ${(await res.text()).slice(0, 140)}`).toBeLessThan(300);
  } finally { await retireAll(api, l, name); }
});

// FINDING 1 Dec: through /suppliers/{id}/contacts the ONLY (primary) contact can be made non-primary (204); the first endpoint refuses it (PRIMARY_CONTACT_REQUIRED).
test('Supplier API: the only primary contact cannot be made non-primary through /suppliers/{id}/contacts (BUG: 204)', async ({ api }) => {
  const l = await lookups(api);
  const RN = 'QA Auto API Contact role';
  const role = rows(await (await api.get(`/core/application/contacttypes?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(RN)}`)).json()).find((r: any) => r.name === RN);
  const name = `${MARK} Primary2`;
  try {
    const id = (await (await api.post(SUP, supplierBody(l, name))).json()).id;
    await api.post(`${SUP}/${id}/contacts`, { name: 'QA Only Primary', contactTypeId: role.id, email: 'qa.only.primary@example.com', isPrimaryContact: true, isActive: true });
    const c = rows(await (await api.get(`/suppliers/${id}/contacts`)).json())[0];
    const res = await api.send('PUT', `/suppliers/${id}/contacts/${c.id}`, { ...c, isPrimaryContact: false });
    expect(res.status(), 'HTTP status of making the only primary contact non-primary').toBe(400);
  } finally { await retireAll(api, l, name); }
});
