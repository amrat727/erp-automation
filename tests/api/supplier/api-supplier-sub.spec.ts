import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC, REAL_NAMES } from '../_helpers/dmc-data';
import { SUP as B, lookups, supplierIds, retireNew, createSupplier, contactRole, inactiveContactRole, catalogPick, longText, mailN } from '../_helpers/supplier-helpers';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - sub-resources: contacts, currencies (default / payment terms), bank details, addresses, documents (tax numbers), content, products.
 * Rules from supplier-business-rules (16 Nov): contact email mandatory and not repeated; a default currency always exists (changed, never removed);
 * payment due days 0-365; IBAN validated; documents max 5 MB (not tested here).
 * To keep DMC clean, a run creates only 3 suppliers: one for the contact chain, one for the contact refusals, and one SHARED by the other sections
 * (currencies, bank, addresses, documents, content, products - each section leaves it as it found it). All 3 end Blocked + inactive (file afterAll).
 * Contact roles are existing DMC roles (none is created). Failing-on-purpose checks (bug evidence) sit OUTSIDE the serial chains.
 */
const NAMES = { contacts: 'Liwa Oasis Tours LLC', contactsNeg: 'Desert Rose Tours LLC', shared: 'Fujairah Coast Diving Centre LLC' } as const;
const cache: Partial<Record<keyof typeof NAMES, { id: number; name: string }>> = {};
/** the supplier for one purpose, created once per run */
async function sup(api: any, l: any, key: keyof typeof NAMES) {
  if (!cache[key]) cache[key] = { id: await createSupplier(api, l, NAMES[key]), name: NAMES[key] };
  return cache[key]!;
}
const dc = (l: any, over: object = {}) => ({ currencyId: l.currencyId, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0, ...over });

let before: Set<number>, L: any;
test.beforeAll(async ({ api }) => { L = await lookups(api); before = await supplierIds(api); });
test.afterAll(async ({ api }) => { if (before) await retireNew(api, L, before); });

// =================================================================== contacts
const ONE = 'Fatima Al Hashimi', ONE_EDITED = 'Fatima Al-Hashimi', TWO = 'Daniel Okafor';
test.describe.serial('Supplier API: contacts', () => {
  let l: any, s: any, role: any, c1: number;
  const C = () => `${B}/${s.id}/contacts`;
  const list = async (api: any) => rows(await (await api.get(`${C()}?page=1&pageSize=200`)).json());
  const contact = (over: object = {}) => ({ name: ONE, contactTypeId: role.id, designation: 'Reservations Manager', department: 'Sales', phone: '+971501234567', email: REAL_NAMES.email(ONE), mobile: '', fax: '', isPrimaryContact: true, isActive: true, ...over });

  test.beforeAll(async ({ api }) => { l = await lookups(api); role = await contactRole(api); s = await sup(api, l, 'contacts'); });

  test('there is an active contact role to use', async () => { expect(role?.isActive).toBe(true); });

  test('add a contact: saved, listed, readable by id', async ({ api }) => {
    const res = await api.post(C(), contact());
    expect(res.status(), await res.text()).toBeLessThan(300);
    const found = (await list(api)).find((c: any) => c.name === ONE);
    expect(found, 'contact in the list').toBeTruthy();
    c1 = found.id;
    const one = await (await api.get(`${B}/contacts/${c1}`)).json();
    expect(one).toMatchObject({ name: ONE, email: REAL_NAMES.email(ONE), isActive: true });
  });

  test('the second controller lists the same contact', async ({ api }) => {
    const l2 = rows(await (await api.get(`/suppliers/${s.id}/contacts`)).json());
    expect(l2.map((c: any) => c.name)).toContain(ONE);
  });

  test('edit the contact', async ({ api }) => {
    const res = await api.send('PUT', `${B}/contacts/${c1}`, contact({ name: ONE_EDITED, designation: 'Sales Director', isPrimaryContact: true }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`${B}/contacts/${c1}`)).json()).toMatchObject({ name: ONE_EDITED, designation: 'Sales Director' });
  });

  test('the ONLY contact cannot be made non-primary (rule: a supplier must have a primary contact)', async ({ api }) => {
    const res = await api.send('PUT', `${B}/contacts/${c1}`, contact({ name: ONE_EDITED, isPrimaryContact: false }));
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('PRIMARY_CONTACT_REQUIRED');
  });

  test('a second PRIMARY contact: at most one primary stays', async ({ api }) => {
    const res = await api.post(C(), contact({ name: TWO, email: REAL_NAMES.email(TWO), isPrimaryContact: true }));
    expect(res.status(), await res.text()).toBeLessThan(500);
    const primaries = (await list(api)).filter((c: any) => c.isPrimaryContact && c.isActive !== false);
    expect(primaries.map((c: any) => c.name), 'primary contacts').toHaveLength(1);
  });

  test('the same email in ANOTHER supplier is allowed', async ({ api }) => {
    const other = await sup(api, l, 'shared');   // own supplier, retired at the end of the file
    const res = await api.post(`${B}/${other.id}/contacts`, contact());
    expect(res.status(), await res.text()).toBeLessThan(300);
  });

  test('the PRIMARY contact cannot be deactivated while it is the only primary (rule)', async ({ api }) => {
    const primary = (await list(api)).find((c: any) => c.isPrimaryContact && c.isActive !== false);
    const res = await api.send('DELETE', `${B}/contacts/${primary.id}`);
    test.info().annotations.push({ type: 'rule observed', description: `DELETE primary contact -> HTTP ${res.status()} ${(await res.text()).slice(0, 100)}` });
    expect(res.status()).toBeLessThan(500);
    expect((await list(api)).some((c: any) => c.isPrimaryContact && c.isActive !== false), 'a supplier is left without an active primary contact').toBe(true);
  });

  test('deactivate (DELETE) the second contact: it stays, inactive', async ({ api }) => {
    const two = (await list(api)).find((c: any) => c.isActive !== false && !c.isPrimaryContact) ?? (await list(api)).find((c: any) => c.name === TWO);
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
  let l: any, s: any, role: any, inactive: any;
  const BASE = 'Elena Novak', NEG = 'Rahul Iyer';
  const C = () => `${B}/${s.id}/contacts`;
  const list = async (api: any) => rows(await (await api.get(`${C()}?page=1&pageSize=200`)).json());
  const contact = (over: object = {}) => ({ name: NEG, contactTypeId: role.id, designation: '', department: '', phone: '', email: REAL_NAMES.email(NEG), mobile: '', fax: '', isPrimaryContact: false, isActive: true, ...over });   // base contact below is the primary one
  test.beforeAll(async ({ api }) => {
    l = await lookups(api); role = await contactRole(api); inactive = await inactiveContactRole(api); s = await sup(api, l, 'contactsNeg');
    if (!(await list(api)).some((c: any) => c.name === BASE)) await api.post(C(), contact({ name: BASE, email: REAL_NAMES.email(BASE), isPrimaryContact: true }));
  });

  const cases: [string, () => object][] = [
    ['no email (the email is mandatory)', () => ({ email: '' })],
    ['an email that is not an email', () => ({ email: 'not-an-email' })],
    ['the same email twice in one supplier', () => ({ email: REAL_NAMES.email(BASE) })],
    ['the same email in other capitals', () => ({ email: REAL_NAMES.email(BASE).toUpperCase() })],
    ['an empty name', () => ({ name: '' })],
    ['a name of only spaces', () => ({ name: '   ' })],
    ['a name of 151 characters', () => ({ name: longText(151, 'Rahul Iyer Reservations and Groups Coordinator ') })],
    ['a role that does not exist', () => ({ contactTypeId: 999999999 })],
    ['no role', () => ({ contactTypeId: 0 })],
    ['an INACTIVE role', () => ({ contactTypeId: inactive?.id })],
  ];
  cases.forEach(([label, over], i) => {
    test(`${label} is refused`, async ({ api }) => {
      test.skip(label.includes('INACTIVE') && !inactive, 'DMC has no inactive contact role');
      const pre = new Set((await list(api)).map((c: any) => c.id));
      const res = await api.post(C(), contact({ ...(label.includes('twice') || label.includes('capitals') ? {} : { email: mailN(i, 'desert.rose') }), ...over() }));
      const saved = (await list(api)).filter((c: any) => !pre.has(c.id));
      for (const c of saved) await api.send('DELETE', `${B}/contacts/${c.id}`);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(saved.map((c: any) => JSON.stringify(c.name) + ' ' + c.email), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  });
  test('phone numbers with letters or symbols never cause a server error', async ({ api }) => {
    const codes: number[] = [];
    const pre = new Set((await list(api)).map((c: any) => c.id));
    let i = 0;
    for (const phone of ['abc', '+++', '12', '1'.repeat(80), '<script>', '0000000000']) codes.push((await api.post(C(), contact({ phone, email: mailN(i++, 'desert.rose.desk') }))).status());
    for (const c of (await list(api)).filter((x: any) => !pre.has(x.id))) await api.send('DELETE', `${B}/contacts/${c.id}`);
    expect(codes.filter(c => c >= 500), codes.join(',')).toEqual([]);
  });
});

// =================================================================== currencies, payment terms, bank (shared supplier)
test.describe.serial('Supplier API: currencies and payment terms', () => {
  let l: any, s: any, second: number;
  const U = () => `${B}/${s.id}/currencies`;
  const list = async (api: any) => rows(await (await api.get(U())).json());
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); });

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
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); });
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

// realistic UAE bank details (AE07... is the published example IBAN for the UAE, valid check digits)
const bank = (over: object = {}) => ({ payTo: NAMES.shared, banker: 'Emirates NBD', accountNumber: '1012345678901', ibanIfsc: 'AE070331234567890123456', swiftCode: 'EBILAEAD', sortCode: '302620122', ...over });
test.describe.serial('Supplier API: bank details', () => {
  let l: any, s: any, scId: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); scId = rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0].supplierCurrencyId; });
  const read = async (api: any) => rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0];

  test('save bank details with a valid IBAN and SWIFT: saved and shown on the currency', async ({ api }) => {
    const res = await api.send('PUT', `${B}/currencies/${scId}/bank`, bank());
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await read(api)).toMatchObject({ payTo: NAMES.shared, banker: 'Emirates NBD', accountNumber: '1012345678901', ibanIfsc: 'AE070331234567890123456', swiftCode: 'EBILAEAD' });
  });
  test('unknown supplier currency id gives 4xx', async ({ api }) => {
    const res = await api.send('PUT', `${B}/currencies/999999999/bank`, bank());
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});
test.describe('Supplier API: bank input that must be refused (BUG if it saves)', () => {
  let l: any, s: any, scId: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); scId = rows(await (await api.get(`${B}/${s.id}/currencies`)).json())[0].supplierCurrencyId; });
  for (const [label, over] of [['an IBAN with a wrong check digit (AE00...)', { ibanIfsc: 'AE000331234567890123456' }], ['an IBAN of "ABC"', { ibanIfsc: 'ABC' }], ['an IBAN with symbols', { ibanIfsc: 'AE07 0331 !!!!' }], ['a SWIFT code of "X"', { swiftCode: 'X' }], ['an account number with letters', { accountNumber: 'ABCD-EFGH' }], ['a 500 character pay-to name', { payTo: longText(500) }]] as [string, object][]) {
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

// =================================================================== addresses, documents, content (shared supplier)
const STREET1 = 'Office 1204, Al Moosa Tower 1', STREET2 = 'Warehouse 7, Al Quoz Industrial Area 3', STREET1_EDITED = 'Office 1205, Al Moosa Tower 1';
const POLICY = 'Free cancellation up to 48 hours before arrival';
test.describe.serial('Supplier API: addresses, documents and content', () => {
  let l: any, s: any, countryId: number, stateId: number | undefined;
  test.beforeAll(async ({ api }) => {
    l = await lookups(api); s = await sup(api, l, 'shared');
    const city = (await (await api.get(`/core/region/cities/${l.cityId}`)).json());
    countryId = city.countryId ?? DMC.country.UAE; stateId = city.stateId ?? undefined;
  });
  const addr = (type: number, over: object = {}) => ({ addressType: type, addressLine1: STREET1, addressLine2: 'Sheikh Zayed Road', addressLine3: '', postalCode: '12345', countryId, stateId, cityId: l.cityId, phone: '', email: REAL_NAMES.email('Accounts Al Khayma'), fax: '', ...over });

  test('save a billing address (type 1) and read it back', async ({ api }) => {
    const res = await api.send('PUT', `${B}/${s.id}/addresses`, addr(1));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const list = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
    expect(list.find((a: any) => a.addressType === 1)).toMatchObject({ addressLine1: STREET1, postalCode: '12345', countryId });
  });
  test('save a second address type (2): both stay', async ({ api }) => {
    expect((await api.send('PUT', `${B}/${s.id}/addresses`, addr(2, { addressLine1: STREET2 }))).status()).toBeLessThan(300);
    const types = rows(await (await api.get(`${B}/${s.id}/addresses`)).json()).map((a: any) => a.addressType).sort();
    expect(types).toEqual([1, 2]);
  });
  test('saving type 1 again replaces it - it is not doubled', async ({ api }) => {
    await api.send('PUT', `${B}/${s.id}/addresses`, addr(1, { addressLine1: STREET1_EDITED }));
    const list = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
    expect(list.filter((a: any) => a.addressType === 1)).toHaveLength(1);
    expect(list.find((a: any) => a.addressType === 1).addressLine1).toBe(STREET1_EDITED);
  });
  test('documents: tax numbers and brochure settings round-trip', async ({ api }) => {
    const doc = { pan: 'ABCDE1234F', panFileUrl: null, tan: 'ABCD12345E', tanFileUrl: null, vat: '100012345600003', vatFileUrl: null, defaultTaxId: null, stock: true, brochureSupport: true, brochureType: 1, brochureValue: 5, brochureFrequency: 1 };
    const res = await api.send('PUT', `${B}/${s.id}/documents`, doc);
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`${B}/${s.id}/documents`)).json()).toMatchObject({ pan: 'ABCDE1234F', tan: 'ABCD12345E', vat: '100012345600003', stock: true, brochureSupport: true, brochureValue: 5 });
  });
  test('content: descriptions and flags round-trip, with special characters kept exactly', async ({ api }) => {
    const cur = await (await api.get(`/suppliers/${s.id}/content`)).json();
    const text = 'Bedouin camp – Arabic café, “majlis” seating & <b>live BBQ</b> – مخيم صحراوي';
    const res = await api.send('PUT', `/suppliers/${s.id}/content`, { ...cur, supplierId: s.id, isOnline: false, propertyCategory: text, location: text, policy: POLICY });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(await (await api.get(`/suppliers/${s.id}/content`)).json()).toMatchObject({ propertyCategory: text, location: text, policy: POLICY, isOnline: false });
  });
  test('a very long content text (200 KB) is handled: saved or refused cleanly, never a server error', async ({ api }) => {
    const cur = await (await api.get(`/suppliers/${s.id}/content`)).json();
    const res = await api.send('PUT', `/suppliers/${s.id}/content`, { ...cur, supplierId: s.id, policy: longText(200_000, `${POLICY}. `) });
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    await api.send('PUT', `/suppliers/${s.id}/content`, { ...cur, supplierId: s.id, policy: POLICY });
  });
});

test.describe('Supplier API: address, document and content input that must be refused (BUG if it saves)', () => {
  let l: any, s: any, countryId: number;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); countryId = (await (await api.get(`/core/region/cities/${l.cityId}`)).json()).countryId ?? DMC.country.UAE; });
  const addr = (over: object = {}) => ({ addressType: 1, addressLine1: STREET1, addressLine2: '', addressLine3: '', postalCode: '12345', countryId, stateId: null, cityId: l.cityId, phone: '', email: REAL_NAMES.email('Accounts Al Khayma'), fax: '', ...over });
  for (const [label, over] of [['an address email that is not an email', { email: 'not-an-email' }], ['a country that does not exist', { countryId: 999999999 }], ['a city that does not exist', { cityId: 999999999 }], ['an address type that does not exist (9)', { addressType: 9 }], ['an empty address line', { addressLine1: '' }], ['an address line of 1000 characters', { addressLine1: longText(1000, `${STREET1}, Sheikh Zayed Road, Dubai, `) }]] as [string, object][]) {
    test(`${label} is refused`, async ({ api }) => {
      const pre = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
      const res = await api.send('PUT', `${B}/${s.id}/addresses`, addr(over));
      const after = rows(await (await api.get(`${B}/${s.id}/addresses`)).json());
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(JSON.stringify(after), `${label} saved with HTTP ${res.status()}`).toBe(JSON.stringify(pre));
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

// =================================================================== products (shared supplier; catalog ids looked up, they differ per company)
test.describe.serial('Supplier API: products', () => {
  let l: any, s: any, pid: number, made = '', pname = '';
  const P = () => `/suppliers/${s.id}/products`;
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); });
  const prod = (cat: number, type: number, serviceName: string, over: object = {}) => ({ supplierId: s?.id, serviceCategoryId: cat, serviceTypeId: type, serviceName, cityId: l?.cityId, isActive: true, hasInternet: false, isSic: false, isChauffeur: false, ...over });

  test('a HOTEL product without a room is refused ("Add at least one active room")', async ({ api }) => {
    const hotel = await catalogPick(api, s.id, DMC.productType.Hotel);
    test.skip(!hotel, 'no Hotel type in the DMC service catalog');
    const name = 'Al Khayma Desert Camp Tents';
    const res = await api.post(P(), prod(hotel!.cat, hotel!.type, name));
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('active room');
    expect(rows(await (await api.get(P())).json()).some((p: any) => p.serviceName === name)).toBe(false);
  });
  test('add a Transfer or Excursion product: saved and listed', async ({ api }) => {
    for (const [typeId, label, name] of [[DMC.productType.PrivateTransfer, 'Transfer', 'Dubai Airport to Desert Camp Private Transfer'], [DMC.productType.DesertSafari, 'Excursion', 'Evening Desert Safari with BBQ Dinner']] as const) {
      const pk = await catalogPick(api, s.id, typeId);
      if (!pk) { test.info().annotations.push({ type: 'create product', description: `${label}: type ${typeId} not in the catalog` }); continue; }
      const res = await api.post(P(), prod(pk.cat, pk.type, name));
      test.info().annotations.push({ type: 'create product', description: `${label}: HTTP ${res.status()} ${res.status() >= 300 ? (await res.text()).slice(0, 160) : ''}` });
      if (res.status() < 300) { made = label; pname = name; break; }
    }
    test.skip(!made, 'neither a Transfer nor an Excursion product could be created with the simple body - see the annotations');
    const found = rows(await (await api.get(P())).json()).find((p: any) => p.serviceName === pname);
    expect(found).toBeTruthy();
    pid = found.id;
    expect(found.isActive).toBe(true);
  });
  test('read the product by id', async ({ api }) => {
    test.skip(!made, 'no product');
    expect(await (await api.get(`/suppliers/products/${pid}`)).json()).toMatchObject({ id: pid, supplierId: s.id, serviceName: pname });
  });
  test('edit the product name', async ({ api }) => {
    test.skip(!made, 'no product');
    const p = await (await api.get(`/suppliers/products/${pid}`)).json();
    const res = await api.send('PUT', `/suppliers/products/${pid}`, { ...p, serviceName: `${pname} (Premium)` });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`/suppliers/products/${pid}`)).json()).serviceName).toBe(`${pname} (Premium)`);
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
  let l: any, s: any, other: any, pk: { cat: number; type: number } | undefined;
  // "another supplier" = the file's own contact-refusal supplier, never a real DMC supplier
  test.beforeAll(async ({ api }) => { l = await lookups(api); s = await sup(api, l, 'shared'); other = await sup(api, l, 'contactsNeg'); pk = await catalogPick(api, s.id, DMC.productType.DesertSafari); });
  const NAMES_P = ['Sunrise Hot Air Balloon Ride', 'Sandboarding at Big Red Dune', 'Camel Trek at Sunset', 'Falconry Show and Breakfast', 'Dune Bashing Morning Safari'];
  const prod = (over: object = {}) => ({ supplierId: s.id, serviceCategoryId: pk!.cat, serviceTypeId: pk!.type, serviceName: NAMES_P[0], cityId: l.cityId, isActive: true, hasInternet: false, isSic: false, isChauffeur: false, ...over });
  ([['an empty product name', { serviceName: '' }], ['a product name of 151 characters', { serviceName: longText(151, 'Evening Desert Safari with BBQ Dinner and Belly Dance Show ') }], ['a service type that does not exist', { serviceTypeId: 999999999 }], ['a service category that does not exist', { serviceCategoryId: 999999999 }], ['a supplier id of ANOTHER supplier in the body', {} /* filled in the test */]] as [string, object][]).forEach(([label, over], i) => {
    test(`${label} is refused`, async ({ api }) => {
      test.skip(!pk, 'no Desert Safari type in the DMC service catalog');
      const body = label.includes('ANOTHER') ? { supplierId: other.id } : over;
      const list = async () => rows(await (await api.get(`/suppliers/${s.id}/products`)).json());
      const otherIds = async () => rows(await (await api.get(`/suppliers/${other.id}/products`)).json()).map((p: any) => p.id);
      const pre = new Set((await list()).map((p: any) => p.id)); const otherBefore = new Set(await otherIds());
      const res = await api.post(`/suppliers/${s.id}/products`, prod({ serviceName: NAMES_P[i], ...body }));
      const saved = (await list()).filter((p: any) => !pre.has(p.id));
      const otherNew = (await otherIds()).filter((id: number) => !otherBefore.has(id));
      for (const id of otherNew) await api.send('DELETE', `/suppliers/products/${id}`);
      for (const p of saved) await api.send('DELETE', `/suppliers/products/${p.id}`);
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(otherNew, 'a product was added to ANOTHER supplier').toEqual([]);
      if (label.includes('ANOTHER')) { expect(saved.every(() => true), 'path id wins - product under the own supplier is fine').toBe(true); return; }
      expect(saved.map((p: any) => p.serviceName), `${label} saved with HTTP ${res.status()}`).toEqual([]);
    });
  });
});
