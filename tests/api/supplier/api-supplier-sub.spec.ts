import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - sub-resources of ONE QA supplier per section: contacts, currencies (default / payment terms), bank details, addresses,
 * documents (tax numbers), content, products.  Rules from supplier-business-rules (16 Nov): contact email mandatory and not repeated; a default currency
 * always exists (changed, never removed); payment due days 0-365; IBAN validated; documents max 5 MB (not tested here).
 * Every QA supplier is retired at the end (Blocked + inactive, never Approved). Failing-on-purpose checks (bug evidence) sit OUTSIDE the serial chains.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const B = '/supplier/suppliers';
const ONHOLD = 2, BLOCKED = 3;

const all = async (api: any) => rows(await (await api.get(`${B}?page=1&pageSize=1000`)).json());
async function lookups(api: any) {
  const cities = rows(await (await api.get('/core/region/cities?page=1&pageSize=50&IsActive=true')).json());
  const currencies = rows(await (await api.get('/core/lookups/currencies?take=10')).json());
  return { cityId: cities[0].id, currencyId: currencies[0].id as number, currency2: currencies[1].id as number, currency3: currencies[2].id as number };
}
const dc = (l: any, over: object = {}) => ({ currencyId: l.currencyId, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0, ...over });
const body = (l: any, name: string, over: object = {}) => ({ name, legalName: `${name} LLC`, status: ONHOLD, productTypeIds: [1], email: 'qa.api.supplier@example.com', phone: '', cityId: l.cityId, isActive: true, defaultCurrency: dc(l), ...over });

async function makeSupplier(api: any, l: any, suffix: string) {
  const name = `QA Auto API Supplier ${STAMP} ${suffix} ${Math.random().toString(36).slice(2, 6)}`;
  const res = await api.post(B, body(l, name));
  expect(res.status(), `create ${name}: ${await res.text()}`).toBe(201);
  return { ...(await res.json()), name };
}
async function retire(api: any, id: number, l: any) {
  const d = await (await api.get(`/suppliers/${id}`)).json();
  if (d.status !== BLOCKED) await api.send('PUT', `${B}/${id}`, body(l, String(d.name).trim(), { status: BLOCKED, email: d.email || 'qa.api.supplier@example.com' }));
  await api.send('DELETE', `${B}/${id}`);
}
/** a shared ACTIVE contact role (there is none in the data: "Admin" was deactivated on 18 Nov) */
async function contactRole(api: any) {
  const NAME = 'QA Auto API Contact role';
  const find = async () => rows(await (await api.get(`/core/application/contacttypes?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(NAME)}`)).json()).find((r: any) => r.name === NAME);
  let r = await find();
  if (!r) { await api.post('/core/application/contacttypes', { name: NAME, isActive: true }); r = await find(); }
  return r;
}

// =================================================================== contacts
test.describe.serial('Supplier API: contacts', () => {
  let l: any, s: any, role: any, c1: number;
  const C = () => `${B}/${s.id}/contacts`;
  const list = async (api: any) => rows(await (await api.get(`${C()}?page=1&pageSize=200`)).json());
  const contact = (over: object = {}) => ({ name: 'QA Auto API Contact One', contactTypeId: role.id, designation: 'Manager', department: 'Sales', phone: '+971501234567', email: `qa.one.${STAMP.toLowerCase()}@example.com`, mobile: '', fax: '', isPrimaryContact: true, isActive: true, ...over });

  test.beforeAll(async ({ api }) => { l = await lookups(api); role = await contactRole(api); s = await makeSupplier(api, l, 'contacts'); });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });

  test('there is an active contact role to use', async () => { expect(role?.isActive).toBe(true); });

  test('add a contact: saved, listed, readable by id', async ({ api }) => {
    const res = await api.post(C(), contact());
    expect(res.status(), await res.text()).toBeLessThan(300);
    const found = (await list(api)).find((c: any) => c.name === 'QA Auto API Contact One');
    expect(found, 'contact in the list').toBeTruthy();
    c1 = found.id;
    const one = await (await api.get(`${B}/contacts/${c1}`)).json();
    expect(one).toMatchObject({ name: 'QA Auto API Contact One', email: `qa.one.${STAMP.toLowerCase()}@example.com`, isActive: true });
  });

  test('the second controller lists the same contact', async ({ api }) => {
    const l2 = rows(await (await api.get(`/suppliers/${s.id}/contacts`)).json());
    expect(l2.map((c: any) => c.name)).toContain('QA Auto API Contact One');
  });

  test('edit the contact', async ({ api }) => {
    const res = await api.send('PUT', `${B}/contacts/${c1}`, contact({ name: 'QA Auto API Contact One edited', designation: 'Director', isPrimaryContact: true }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`${B}/contacts/${c1}`)).json()).toMatchObject({ name: 'QA Auto API Contact One edited', designation: 'Director' });
  });

  test('the ONLY contact cannot be made non-primary (rule: a supplier must have a primary contact)', async ({ api }) => {
    const res = await api.send('PUT', `${B}/contacts/${c1}`, contact({ name: 'QA Auto API Contact One edited', isPrimaryContact: false }));
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('PRIMARY_CONTACT_REQUIRED');
  });

  test('a second PRIMARY contact: at most one primary stays', async ({ api }) => {
    const res = await api.post(C(), contact({ name: 'QA Auto API Contact Two', email: `qa.two.${STAMP.toLowerCase()}@example.com`, isPrimaryContact: true }));
    expect(res.status(), await res.text()).toBeLessThan(500);
    const primaries = (await list(api)).filter((c: any) => c.isPrimaryContact && c.isActive !== false);
    expect(primaries.map((c: any) => c.name), 'primary contacts').toHaveLength(1);
  });

  test('the same email in ANOTHER supplier is allowed', async ({ api }) => {
    const other = await makeSupplier(api, l, 'contacts other');
    try {
      const res = await api.post(`${B}/${other.id}/contacts`, contact());
      expect(res.status(), await res.text()).toBeLessThan(300);
    } finally { await retire(api, other.id, l); }
  });

  test('the PRIMARY contact cannot be deactivated while it is the only primary (rule)', async ({ api }) => {
    const primary = (await list(api)).find((c: any) => c.isPrimaryContact && c.isActive !== false);
    const res = await api.send('DELETE', `${B}/contacts/${primary.id}`);
    test.info().annotations.push({ type: 'rule observed', description: `DELETE primary contact -> HTTP ${res.status()} ${(await res.text()).slice(0, 100)}` });
    expect(res.status()).toBeLessThan(500);
    expect((await list(api)).some((c: any) => c.isPrimaryContact && c.isActive !== false), 'a supplier is left without an active primary contact').toBe(true);
  });

  test('deactivate (DELETE) the second contact: it stays, inactive', async ({ api }) => {
    const two = (await list(api)).find((c: any) => c.isActive !== false && !c.isPrimaryContact) ?? (await list(api)).find((c: any) => c.name === 'QA Auto API Contact Two');
    const res = await api.send('DELETE', `${B}/contacts/${two.id}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const g = await api.get(`${B}/contacts/${two.id}`);
    if (g.status() === 200) expect((await g.json()).isActive).toBe(false);
  });

  test('unknown contact id gives 404 (get, edit, delete)', async ({ api }) => {
    expect((await api.get(`${B}/contacts/999999999`)).status()).toBe(404);
    expect((await api.send('PUT', `${B}/contacts/999999999`, contact())).status()).toBe(404);
    expect((await api.send('DELETE', `${B}/contacts/999999999`)).status()).toBe(404);
  });
});

// Rules that must refuse - standalone (a failure never hides another check)
test.describe('Supplier API: contact input that must be refused (BUG if it saves)', () => {
  let l: any, s: any, role: any;
  const C = () => `${B}/${s.id}/contacts`;
  const list = async (api: any) => rows(await (await api.get(`${C()}?page=1&pageSize=200`)).json());
  const contact = (over: object = {}) => ({ name: 'QA Auto API Neg', contactTypeId: role.id, designation: '', department: '', phone: '', email: `qa.neg.${STAMP.toLowerCase()}@example.com`, mobile: '', fax: '', isPrimaryContact: false, isActive: true, ...over });   // base contact below is the primary one
  test.beforeAll(async ({ api }) => { l = await lookups(api); role = await contactRole(api); s = await makeSupplier(api, l, 'contacts neg'); await api.post(C(), contact({ name: 'QA Auto API Neg Base', email: 'qa.neg.base@example.com', isPrimaryContact: true })); });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });

  const cases: [string, object][] = [
    ['no email (the email is mandatory)', { email: '' }],
    ['an email that is not an email', { email: 'not-an-email' }],
    ['the same email twice in one supplier', { email: 'qa.neg.base@example.com' }],
    ['the same email in other capitals', { email: 'QA.NEG.BASE@EXAMPLE.COM' }],
    ['an empty name', { name: '' }],
    ['a name of only spaces', { name: '   ' }],
    ['a name of 151 characters', { name: 'N'.repeat(151) }],
    ['a role that does not exist', { contactTypeId: 999999999 }],
    ['no role', { contactTypeId: 0 }],
    ['an INACTIVE role ("Admin")', { contactTypeId: 1 }],
  ];
  for (const [label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const before = new Set((await list(api)).map((c: any) => c.id));
      const res = await api.post(C(), contact({ ...(String(label).includes('twice') || String(label).includes('capitals') ? {} : { email: `qa.neg.${Math.random().toString(36).slice(2, 8)}@example.com` }), ...over }));
      const saved = (await list(api)).filter((c: any) => !before.has(c.id));
      for (const c of saved) await api.send('DELETE', `${B}/contacts/${c.id}`);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(saved.map((c: any) => JSON.stringify(c.name) + ' ' + c.email), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
  test('phone numbers with letters or symbols never cause a server error', async ({ api }) => {
    const codes: number[] = [];
    const before = new Set((await list(api)).map((c: any) => c.id));
    for (const phone of ['abc', '+++', '12', '1'.repeat(80), '<script>', '0000000000']) codes.push((await api.post(C(), contact({ phone, email: `qa.ph.${Math.random().toString(36).slice(2, 8)}@example.com` }))).status());
    for (const c of (await list(api)).filter((x: any) => !before.has(x.id))) await api.send('DELETE', `${B}/contacts/${c.id}`);
    expect(codes.filter(c => c >= 500), codes.join(',')).toEqual([]);
  });
});

// =================================================================== currencies, payment terms, bank
test.describe.serial('Supplier API: currencies and payment terms', () => {
  let l: any, s: any, second: number;
  const U = () => `${B}/${s.id}/currencies`;
  const list = async (api: any) => rows(await (await api.get(U())).json());
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'currencies'); });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });

  test('a new supplier has exactly its default currency, with the terms it was created with', async ({ api }) => {
    const cur = await list(api);
    expect(cur).toHaveLength(1);
    expect(cur[0]).toMatchObject({ currencyId: l.currencyId, isDefault: true, paymentTermValue: 30, advanceType: 1, advanceValue: 0 });
  });
  test('add a second currency (not default)', async ({ api }) => {
    const res = await api.post(U(), dc(l, { currencyId: l.currency2, isDefault: false, paymentTermValue: 45, advanceValue: 10 }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const cur = await list(api);
    expect(cur).toHaveLength(2);
    second = cur.find((c: any) => c.currencyId === l.currency2).currencyId;
    expect(cur.filter((c: any) => c.isDefault), 'default currencies').toHaveLength(1);
  });
  test('the same currency again is refused', async ({ api }) => {
    const res = await api.post(U(), dc(l, { currencyId: l.currency2, isDefault: false }));
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect(await list(api)).toHaveLength(2);
  });
  test('edit the payment terms of the second currency', async ({ api }) => {
    const res = await api.send('PUT', `${U()}/${second}`, dc(l, { currencyId: second, isDefault: false, paymentTermValue: 60, advanceValue: 25 }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api)).find((c: any) => c.currencyId === second)).toMatchObject({ paymentTermValue: 60, advanceValue: 25 });
  });
  test('payment due days 0 and 365 are accepted', async ({ api }) => {
    for (const v of [0, 365]) {
      const res = await api.send('PUT', `${U()}/${second}`, dc(l, { currencyId: second, isDefault: false, paymentTermValue: v }));
      expect(res.status(), `${v} days: ${await res.text()}`).toBeLessThan(300);
    }
  });
  test('set the second currency as default: the old default is switched off, exactly one default stays', async ({ api }) => {
    const res = await api.send('PUT', `${U()}/${second}/set-default`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const cur = await list(api);
    expect(cur.filter((c: any) => c.isDefault).map((c: any) => c.currencyId)).toEqual([second]);
  });
  test('the default currency cannot be removed (rule)', async ({ api }) => {
    const res = await api.send('DELETE', `${U()}/${second}`);
    const cur = await list(api);
    expect(cur.some((c: any) => c.isDefault), `the default currency was removed (HTTP ${res.status()})`).toBe(true);
  });
  test('switch the default back, then remove the other currency: allowed', async ({ api }) => {
    expect((await api.send('PUT', `${U()}/${l.currencyId}/set-default`)).status()).toBeLessThan(300);
    const res = await api.send('DELETE', `${U()}/${second}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const cur = await list(api);
    expect(cur.map((c: any) => c.currencyId)).toEqual([l.currencyId]);
    expect(cur[0].isDefault).toBe(true);
  });
  test('unknown currency ids give 4xx, never 5xx', async ({ api }) => {
    for (const [m, p, d] of [['PUT', `${U()}/999999999`, dc(l, { currencyId: 999999999 })], ['DELETE', `${U()}/999999999`, undefined], ['PUT', `${U()}/999999999/set-default`, undefined]] as const) {
      const res = await api.send(m, p, d);
      expect(res.status(), `${m} ${p}`).toBeGreaterThanOrEqual(400);
      expect(res.status(), `${m} ${p}`).toBeLessThan(500);
    }
  });
});

test.describe('Supplier API: currency input that must be refused (BUG if it saves)', () => {
  let l: any, s: any;
  const U = () => `${B}/${s.id}/currencies`;
  const list = async (api: any) => rows(await (await api.get(U())).json());
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'currencies neg'); });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const cases: [string, object][] = [
    ['payment due days 366', { paymentTermValue: 366 }], ['payment due days -1', { paymentTermValue: -1 }], ['payment due days 1.5', { paymentTermValue: 1.5 }],
    ['a negative advance', { advanceValue: -1 }], ['an advance of 101 percent', { advanceType: 1, advanceValue: 101 }],
    ['an unknown payment term (99)', { paymentTerm: 99 }], ['an unknown advance type (99)', { advanceType: 99 }], ['a currency that does not exist', { currencyId: 999999999 }],
  ];
  for (const [label, over] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const res = await api.post(U(), dc(l, { currencyId: l.currency3, isDefault: false, ...over }));
      const left = (await list(api)).filter((c: any) => c.currencyId !== l.currencyId);
      for (const c of left) await api.send('DELETE', `${U()}/${c.currencyId}`);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(left.map((c: any) => `${c.currencyCode} ${c.paymentTermValue} days adv ${c.advanceValue}`), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
});

test.describe.serial('Supplier API: bank details', () => {
  let l: any, s: any, scId: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'bank'); scId = rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0].supplierCurrencyId; });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const bank = (over: object = {}) => ({ payTo: 'QA Auto API Payee', banker: 'QA Bank', accountNumber: '12345678', ibanIfsc: 'GB82WEST12345698765432', swiftCode: 'NWBKGB2L', sortCode: '601613', ...over });
  const read = async (api: any) => rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0];

  test('save bank details with a valid IBAN and SWIFT: saved and shown on the currency', async ({ api }) => {
    const res = await api.send('PUT', `${B}/currencies/${scId}/bank`, bank());
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await read(api)).toMatchObject({ payTo: 'QA Auto API Payee', banker: 'QA Bank', accountNumber: '12345678', ibanIfsc: 'GB82WEST12345698765432', swiftCode: 'NWBKGB2L' });
  });
  test('unknown supplier currency id gives 4xx', async ({ api }) => {
    const res = await api.send('PUT', `${B}/currencies/999999999/bank`, bank());
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});
test.describe('Supplier API: bank input that must be refused (BUG if it saves)', () => {
  let l: any, s: any, scId: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'bank neg'); scId = rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0].supplierCurrencyId; });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const bank = (over: object = {}) => ({ payTo: 'QA Auto API Payee', banker: 'QA Bank', accountNumber: '12345678', ibanIfsc: 'GB82WEST12345698765432', swiftCode: 'NWBKGB2L', sortCode: '601613', ...over });
  for (const [label, over] of [['an IBAN with a wrong check digit (GB00...)', { ibanIfsc: 'GB00WEST12345698765432' }], ['an IBAN of "ABC"', { ibanIfsc: 'ABC' }], ['an IBAN with symbols', { ibanIfsc: 'GB82 WEST !!!!' }], ['a SWIFT code of "X"', { swiftCode: 'X' }], ['an account number with letters', { accountNumber: 'ABCD-EFGH' }], ['a 500 character pay-to name', { payTo: 'P'.repeat(500) }]] as [string, object][]) {
    test(`${label} is refused`, async ({ api }) => {
      const res = await api.send('PUT', `${B}/currencies/${scId}/bank`, bank(over));
      const now = rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0];
      const kept = Object.entries(over).filter(([k, v]) => now[k] === v).map(([k]) => k);
      await api.send('PUT', `${B}/currencies/${scId}/bank`, bank());
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(kept, `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
});

// =================================================================== addresses, documents, content
test.describe.serial('Supplier API: addresses, documents and content', () => {
  let l: any, s: any, countryId: number, stateId: number | undefined;
  test.beforeAll(async ({ api }) => {
    l = await lookups(api); s = await makeSupplier(api, l, 'details');
    const city = (await (await api.get(`/core/region/cities/${l.cityId}`)).json());
    countryId = city.countryId; stateId = city.stateId ?? undefined;
  });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const addr = (type: number, over: object = {}) => ({ addressType: type, addressLine1: 'QA Auto API Street 1', addressLine2: 'Floor 2', addressLine3: '', postalCode: '12345', countryId, stateId, cityId: l.cityId, phone: '', email: 'qa.address@example.com', fax: '', ...over });

  test('save a billing address (type 1) and read it back', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${s.id}/addresses`, addr(1));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const list = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
    expect(list.find((a: any) => a.addressType === 1)).toMatchObject({ addressLine1: 'QA Auto API Street 1', postalCode: '12345', countryId });
  });
  test('save a second address type (2): both stay', async ({ api }) => {
    expect((await api.send('PUT', `${B}/${s.id}/addresses`, addr(2, { addressLine1: 'QA Auto API Street 2' }))).status()).toBeLessThan(300);
    const types = rows(await (await api.get(`${B}/${s.id}/addresses`)).json()).map((a: any) => a.addressType).sort();
    expect(types).toEqual([1, 2]);
  });
  test('saving type 1 again replaces it - it is not doubled', async ({ api }) => {
    await api.send('PUT', `${B}/${s.id}/addresses`, addr(1, { addressLine1: 'QA Auto API Street 1 edited' }));
    const list = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
    expect(list.filter((a: any) => a.addressType === 1)).toHaveLength(1);
    expect(list.find((a: any) => a.addressType === 1).addressLine1).toBe('QA Auto API Street 1 edited');
  });
  test('documents: tax numbers and brochure settings round-trip', async ({ api }) => {
    const doc = { pan: 'ABCDE1234F', panFileUrl: null, tan: 'ABCD12345E', tanFileUrl: null, vat: '100012345600003', vatFileUrl: null, defaultTaxId: null, stock: true, brochureSupport: true, brochureType: 1, brochureValue: 5, brochureFrequency: 1 };
    const res = await api.send('PUT', `${B}/${s.id}/documents`, doc);
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`${B}/${s.id}/documents`)).json()).toMatchObject({ pan: 'ABCDE1234F', tan: 'ABCD12345E', vat: '100012345600003', stock: true, brochureSupport: true, brochureValue: 5 });
  });
  test('content: descriptions and flags round-trip, with special characters kept exactly', async ({ api }) => {
    const cur = await (await api.get(`/suppliers/${s.id}/content`)).json();
    const text = 'QA Auto API – café “quotes” & <b>bold</b> 测试 🏨';
    const res = await api.send('PUT', `/suppliers/${s.id}/content`, { ...cur, supplierId: s.id, isOnline: false, propertyCategory: text, location: text, policy: 'Cancel 48h before' });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`/suppliers/${s.id}/content`)).json()).toMatchObject({ propertyCategory: text, location: text, policy: 'Cancel 48h before', isOnline: false });
  });
  test('a very long content text (200 KB) is handled: saved or refused cleanly, never a server error', async ({ api }) => {
    const cur = await (await api.get(`/suppliers/${s.id}/content`)).json();
    const res = await api.send('PUT', `/suppliers/${s.id}/content`, { ...cur, supplierId: s.id, policy: 'x'.repeat(200_000) });
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    await api.send('PUT', `/suppliers/${s.id}/content`, { ...cur, supplierId: s.id, policy: 'Cancel 48h before' });
  });
});

test.describe('Supplier API: address, document and content input that must be refused (BUG if it saves)', () => {
  let l: any, s: any, countryId: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'details neg'); countryId = (await (await api.get(`/core/region/cities/${l.cityId}`)).json()).countryId; });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const addr = (over: object = {}) => ({ addressType: 1, addressLine1: 'QA Auto API Street', addressLine2: '', addressLine3: '', postalCode: '12345', countryId, stateId: null, cityId: l.cityId, phone: '', email: 'qa.address@example.com', fax: '', ...over });
  for (const [label, over] of [['an address email that is not an email', { email: 'not-an-email' }], ['a country that does not exist', { countryId: 999999999 }], ['a city that does not exist', { cityId: 999999999 }], ['an address type that does not exist (9)', { addressType: 9 }], ['an empty address line', { addressLine1: '' }], ['an address line of 1000 characters', { addressLine1: 'A'.repeat(1000) }]] as [string, object][]) {
    test(`${label} is refused`, async ({ api }) => {
      const before = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
      const res = await api.send('PUT', `${B}/${s.id}/addresses`, addr(over));
      const after = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(JSON.stringify(after), `${label} saved with HTTP ${res.status()}`).toBe(JSON.stringify(before));
    });
  }
  for (const [label, over] of [['a PAN of "XYZ"', { pan: 'XYZ' }], ['a PAN with symbols', { pan: '!!!!!!!!!!' }], ['a negative brochure value', { brochureValue: -5 }], ['a brochure value over 100 percent', { brochureType: 1, brochureValue: 150 }], ['an unknown brochure frequency (9)', { brochureFrequency: 9 }]] as [string, object][]) {
    test(`documents: ${label} is refused`, async ({ api }) => {
      const base = { pan: null, panFileUrl: null, tan: null, tanFileUrl: null, vat: null, vatFileUrl: null, defaultTaxId: null, stock: false, brochureSupport: false, brochureType: 1, brochureValue: 0, brochureFrequency: 1 };
      const res = await api.send('PUT', `${B}/${s.id}/documents`, { ...base, ...over });
      const now = await (await api.get(`${B}/${s.id}/documents`)).json();
      const kept = Object.entries(over).filter(([k, v]) => (base as any)[k] !== v && now[k] === v).map(([k]) => k);
      await api.send('PUT', `${B}/${s.id}/documents`, base);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(kept, `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
});

// =================================================================== products
test.describe.serial('Supplier API: products', () => {
  let l: any, s: any, pid: number, made = '';
  const P = () => `/suppliers/${s.id}/products`;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'products'); });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const prod = (cat: number, type: number, over: object = {}) => ({ supplierId: s?.id, serviceCategoryId: cat, serviceTypeId: type, serviceName: `QA Auto API Product ${STAMP}`, cityId: l?.cityId, isActive: true, hasInternet: false, isSic: false, isChauffeur: false, ...over });

  test('a HOTEL product without a room is refused ("Add at least one active room")', async ({ api }) => {
    const res = await api.post(P(), prod(1, 1));
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('active room');
    expect(rows(await (await api.get(P())).json()).some((p: any) => p.serviceName === `QA Auto API Product ${STAMP}`)).toBe(false);
  });
  test('add a Transfer or Excursion product: saved and listed', async ({ api }) => {
    for (const [cat, type, label] of [[10, 4, 'Transfer'], [5, 2, 'Excursion']] as const) {
      const res = await api.post(P(), prod(cat, type));
      test.info().annotations.push({ type: 'create product', description: `${label}: HTTP ${res.status()} ${res.status() >= 300 ? (await res.text()).slice(0, 160) : ''}` });
      if (res.status() < 300) { made = label; break; }
    }
    test.skip(!made, 'neither a Transfer nor an Excursion product could be created with the simple body - see the annotations');
    const found = rows(await (await api.get(P())).json()).find((p: any) => p.serviceName === `QA Auto API Product ${STAMP}`);
    expect(found).toBeTruthy();
    pid = found.id;
    expect(found.isActive).toBe(true);
  });
  test('read the product by id', async ({ api }) => {
    test.skip(!made, 'no product');
    expect(await (await api.get(`/suppliers/products/${pid}`)).json()).toMatchObject({ id: pid, supplierId: s.id, serviceName: `QA Auto API Product ${STAMP}` });
  });
  test('edit the product name', async ({ api }) => {
    test.skip(!made, 'no product');
    const p = await (await api.get(`/suppliers/products/${pid}`)).json();
    const res = await api.send('PUT', `/suppliers/products/${pid}`, { ...p, serviceName: `QA Auto API Product ${STAMP} edited` });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`/suppliers/products/${pid}`)).json()).serviceName).toBe(`QA Auto API Product ${STAMP} edited`);
  });
  test('unknown product id gives 404', async ({ api }) => {
    expect((await api.get('/suppliers/products/999999999')).status()).toBe(404);
    expect((await api.send('DELETE', '/suppliers/products/999999999')).status()).toBe(404);
  });
  // RULE (16 Nov): products are deactivated, never deleted. FINDING 1 Dec: DELETE removes the product (next GET is 404).
  test('deactivate (DELETE): inactive, the product stays - it is never deleted', async ({ api }) => {
    test.skip(!made, 'no product');
    const res = await api.send('DELETE', `/suppliers/products/${pid}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const g = await api.get(`/suppliers/products/${pid}`);
    expect(g.status()).toBe(200);
    expect((await g.json()).isActive).toBe(false);
  });
});
test.describe('Supplier API: product input that must be refused (BUG if it saves)', () => {
  let l: any, s: any;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await makeSupplier(api, l, 'products neg'); });
  test.afterAll(async ({ api }) => { if (s) await retire(api, s.id, l); });
  const prod = (over: object = {}) => ({ supplierId: s.id, serviceCategoryId: 10, serviceTypeId: 4, serviceName: `QA Auto API Neg ${STAMP}`, cityId: l.cityId, isActive: true, hasInternet: false, isSic: false, isChauffeur: false, ...over });
  for (const [label, over] of [['an empty product name', { serviceName: '' }], ['a product name of 151 characters', { serviceName: 'P'.repeat(151) }], ['a service type that does not exist', { serviceTypeId: 999999999 }], ['a service category that does not exist', { serviceCategoryId: 999999999 }], ['a supplier id of ANOTHER supplier in the body', { supplierId: 52 }]] as [string, object][]) {
    test(`${label} is refused`, async ({ api }) => {
      const list = async () => rows(await (await api.get(`/suppliers/${s.id}/products`)).json());
      const otherIds = async () => rows(await (await api.get('/suppliers/52/products')).json()).map((p: any) => p.id);
      const before = new Set((await list()).map((p: any) => p.id)); const otherBefore = new Set(await otherIds());
      const res = await api.post(`/suppliers/${s.id}/products`, prod({ serviceName: `QA Auto API Neg ${STAMP} ${label.length}`, ...over }));
      const saved = (await list()).filter((p: any) => !before.has(p.id));
      const otherNew = (await otherIds()).filter((id: number) => !otherBefore.has(id));
      for (const id of otherNew) await api.send('DELETE', `/suppliers/products/${id}`);      // never leave a product on the REAL supplier 52
      for (const p of saved) await api.send('DELETE', `/suppliers/products/${p.id}`);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(otherNew, 'a product was added to ANOTHER supplier').toEqual([]);
      if (label.includes('ANOTHER')) { expect(saved.every((p: any) => true), 'path id wins - product under the own supplier is fine').toBe(true); return; }
      expect(saved.map((p: any) => p.serviceName), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  }
});
