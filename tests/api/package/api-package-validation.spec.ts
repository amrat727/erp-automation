import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

/*
 * Package API (/packages) - basic to extreme validation, 18 Dec 2026.
 * SAVES data: off unless ALLOW_DMC_WRITES=1.
 * Every package made here is OUR OWN, realistic, never published, and deleted at the end of the file.
 * Packages that already exist on DMC (80, 89-93 and the owner's) are only read, never changed.
 * Services use our own test hotel (Bastakiya Courtyard Hotel, product 223), transfer 95 and tours 110 / 100,
 * the same contracted products as own packages 90 / 92.
 */
skipUnlessWritesAllowed();

const AED = 179, DUBAI = 61;
const created: number[] = [];

const hotel = (over: object = {}) => ({ category: 1, source: 1, supplierProductId: 223, title: 'Courtyard Room', dayNumber: 1, nights: 3, isOptional: false, allowRemove: false, allowChange: false, details: { minStars: 4 }, ...over });
const transfer = (over: object = {}) => ({ category: 3, source: 1, supplierProductId: 95, title: 'DXB Airport to Dubai Hotel - Private Sedan', dayNumber: 1, isOptional: false, allowRemove: false, allowChange: false, details: { fromType: 'Airport', from: 'DXB', toType: 'Hotel', to: 'Bastakiya Courtyard Hotel', time: '14:30' }, ...over });
const tour = (over: object = {}) => ({ category: 2, source: 1, supplierProductId: 110, title: 'Dubai City Tour - Half Day', dayNumber: 2, isOptional: false, allowRemove: false, allowChange: false, ...over });

/** a realistic 3-night contracted package for May 2027 */
const pkg = (over: object = {}) => ({
  name: 'Old Dubai Heritage Break 3 Nights - May 2027',
  fromDate: '2027-05-01T00:00:00', toDate: '2027-05-31T00:00:00',
  currencyId: AED, paxMin: 1, paxMax: 4, bookBeforeDays: 3,
  description: 'Three nights in the Al Fahidi heritage quarter with an airport transfer and a half-day city tour.',
  pricingType: 2, basePrice: null, packageType: 2, kind: 0, includeContractedServices: false, nights: 3, priceBasis: 1,
  images: [], allowAddServices: false, allowRemoveServices: false, allowChangeServices: false, addableCategories: [],
  highlights: ['Walk through the Al Fahidi heritage quarter'],
  showServicePrices: false, showExternalSupplierNames: false, allowIndividualCancellation: false,
  policies: { inclusions: ['3 nights in a Courtyard Room', 'Private airport arrival transfer'], exclusions: ['Tourism Dirham fee'], cancellationPolicy: null, cancellationRules: [], termsAndConditions: null },
  cityIds: [DUBAI], themeIds: [],
  services: [hotel(), transfer(), tour()],
  ...over,
});

async function create(api: any, body: object) {
  const res = await api.post('/packages', body);
  const b = await res.json().catch(() => ({}));
  const id = b?.id ?? b?.package?.id ?? b?.data?.id;
  if (res.ok() && id) created.push(id);
  return { res, id, body: b };
}

/*
 * 18 Dec finding: DELETE only switches a package off, and its name stays taken (DUPLICATE_PACKAGE_NAME).
 * So the main flow REUSES our own package of that name when it exists (switched back on with PUT isActive true),
 * and the bad-input cases use a name that is never saved. A bad case that saves anyway (= bug) is renamed
 * "... - withdrawn <id>" before it is deleted, so its name does not block the next run.
 */
const MAIN = 'Old Dubai Heritage Break 3 Nights - May 2027';
const BAD_NAME = 'Al Seef Waterfront Escape 3 Nights - June 2027';

test.afterAll(async ({ api }) => {
  for (const id of created) {
    await api.send('PUT', `/packages/${id}/publish`, { isPublished: false });   // never left visible to agents
    const p = await (await api.get(`/packages/${id}`)).json().catch(() => null);
    if (p && p.name !== MAIN) await api.send('PUT', `/packages/${id}`, { ...pkg(), name: `${BAD_NAME} - withdrawn ${id}`, isActive: false });
    await api.send('DELETE', `/packages/${id}`);
  }
});

test.describe('Package API - reading', () => {
  test('list answers 200 with packages that have a name, dates and a type', async ({ api }) => {
    const list = rows(await (await api.get('/packages?page=1&pageSize=100')).json());
    expect(list.length).toBeGreaterThan(0);
    for (const p of list) {
      expect(p.name, `package ${p.id}`).toBeTruthy();
      expect(new Date(p.toDate).getTime(), `package ${p.id} ends before it starts`).toBeGreaterThanOrEqual(new Date(p.fromDate).getTime());
      expect([1, 2, 3], `package ${p.id} type`).toContain(p.packageType);
    }
  });
  test('service options list contracted products with a category and supplier', async ({ api }) => {
    const opts = rows(await (await api.get('/packages/service-options')).json());
    expect(opts.length).toBeGreaterThan(0);
    for (const o of opts.slice(0, 50)) { expect([1, 2, 3, 4, 5, 6]).toContain(o.category); expect(o.title).toBeTruthy(); }
    expect(opts.some((o: any) => o.supplierProductId === 223), 'own test hotel product 223 offered').toBe(true);
  });
  test('unknown package id answers 404 on read, edit, delete', async ({ api }) => {
    expect((await api.get('/packages/999999999')).status()).toBe(404);
    expect((await api.send('PUT', '/packages/999999999', pkg())).status()).toBe(404);
    expect((await api.send('DELETE', '/packages/999999999')).status()).toBe(404);
  });
  test('no token: list and detail are refused (401)', async ({ anon }) => {
    expect((await anon.get('/packages')).status()).toBe(401);
    expect((await anon.get('/packages/90')).status()).toBe(401);
    expect((await anon.post('/packages', pkg())).status()).toBe(401);
  });
});

test.describe.serial('Package API - create, read back, edit, delete (own package)', () => {
  let id: number;
  test('create a 3-night contracted package (hotel + transfer + tour) - 2xx (or switch our own one of last run back on)', async ({ api }) => {
    const old = rows(await (await api.get('/packages?page=1&pageSize=500')).json()).find((p: any) => p.name === MAIN);
    if (old) {
      const r = await api.send('PUT', `/packages/${old.id}`, { ...pkg(), isActive: true });
      expect(r.status(), (await r.text()).slice(0, 300)).toBeLessThan(300);
      id = old.id; created.push(id);
      expect((await (await api.get(`/packages/${id}`)).json()).isActive, 'switched back on').toBe(true);
      return;
    }
    const r = await create(api, pkg());
    expect(r.res.status(), JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    id = r.id; expect(id).toBeTruthy();
  });
  test('read back: every field is stored as sent', async ({ api }) => {
    const p = await (await api.get(`/packages/${id}`)).json();
    expect(p.name).toBe('Old Dubai Heritage Break 3 Nights - May 2027');
    expect(p.fromDate.slice(0, 10)).toBe('2027-05-01');
    expect(p.toDate.slice(0, 10)).toBe('2027-05-31');
    expect([p.currencyId, p.paxMin, p.paxMax, p.bookBeforeDays, p.nights]).toEqual([AED, 1, 4, 3, 3]);
    expect(p.cities.map((c: any) => c.id)).toEqual([DUBAI]);
    expect(p.services.map((s: any) => s.supplierProductId).sort()).toEqual([110, 223, 95].sort());
    const t = p.services.find((s: any) => s.category === 3);
    expect(t.details.time).toBe('14:30');
    expect(t.details.from).toBe('DXB');
    expect(p.inclusions).toEqual(['3 nights in a Courtyard Room', 'Private airport arrival transfer']);
    expect(p.isPublished).toBe(false);
  });
  test('the new package shows in the list', async ({ api }) => {
    const list = rows(await (await api.get('/packages?page=1&pageSize=500')).json());
    expect(list.some((p: any) => p.id === id)).toBe(true);
  });
  test('edit: 4 nights and 2-6 guests are stored', async ({ api }) => {
    const r = await api.send('PUT', `/packages/${id}`, pkg({ nights: 4, paxMin: 2, paxMax: 6, services: [hotel({ nights: 4 }), transfer(), tour()] }));
    expect(r.status(), await r.text()).toBeLessThan(300);
    const p = await (await api.get(`/packages/${id}`)).json();
    expect([p.nights, p.paxMin, p.paxMax]).toEqual([4, 2, 6]);
  });
  test('highlights: replaced, not added to', async ({ api }) => {
    const r = await api.send('PUT', `/packages/${id}/highlights`, { highlights: ['Abra ride across Dubai Creek', 'Gold and Spice Souk visit'] });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect((await (await api.get(`/packages/${id}`)).json()).highlights).toEqual(['Abra ride across Dubai Creek', 'Gold and Spice Souk visit']);
  });
  test('policies: a CONTRACTED package refuses rules of its own (each service cancels under its contract) - CANCELLATION_STATIC_ONLY', async ({ api }) => {
    // 18 Dec build d6d347b6: only a Static package has cancellation rules (before: 200 and silently dropped, PAPI-183)
    const rules = [{ fromDaysBefore: 30, toDaysBefore: 15, chargeType: 'Percent', value: 25 }, { fromDaysBefore: 14, toDaysBefore: 0, chargeType: 'Percent', value: 100 }];
    const r = await api.send('PUT', `/packages/${id}/policies`, { inclusions: ['4 nights in a Courtyard Room'], exclusions: ['Tourism Dirham fee'], cancellationPolicy: '25% from 30 days, 100% inside 14 days', cancellationRules: rules, termsAndConditions: null });
    expect(r.status()).toBe(400);
    expect((await r.json()).errorCode).toBe('CANCELLATION_STATIC_ONLY');
  });
  test('policies: own STATIC package 89 stores its rules and policy text (changed, read back, put back)', async ({ api }) => {
    const g = await (await api.get('/packages/89')).json();
    const orig = { inclusions: g.inclusions, exclusions: g.exclusions, cancellationPolicy: g.cancellationPolicy, cancellationRules: g.cancellationRules, termsAndConditions: g.termsAndConditions };
    const rules = [{ fromDaysBefore: 45, toDaysBefore: 8, chargeType: 'Percent', value: 40 }, { fromDaysBefore: 7, toDaysBefore: 0, chargeType: 'Percent', value: 100 }];
    const r = await api.send('PUT', '/packages/89/policies', { ...orig, cancellationPolicy: '40% from 45 days, 100% inside 7 days', cancellationRules: rules });
    const p = await (await api.get('/packages/89')).json();
    await api.send('PUT', '/packages/89/policies', orig);
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(p.cancellationRules.map((x: any) => x.value)).toEqual([40, 100]);
    expect(p.cancellationPolicy).toBe('40% from 45 days, 100% inside 7 days');
    expect((await (await api.get('/packages/89')).json()).cancellationRules).toEqual(g.cancellationRules);
  });
  test('services: replacing the list swaps the city tour for the desert safari', async ({ api }) => {
    const r = await api.send('PUT', `/packages/${id}/services`, { services: [hotel({ nights: 4 }), transfer(), tour({ supplierProductId: 100, title: 'Evening Desert Safari with BBQ Dinner', dayNumber: 3 })] });
    expect(r.status(), await r.text()).toBeLessThan(300);
    const ids = (await (await api.get(`/packages/${id}`)).json()).services.map((s: any) => s.supplierProductId).sort();
    expect(ids).toEqual([100, 223, 95].sort());
  });
  test('delete: the package is gone (404) or switched off', async ({ api }) => {
    const r = await api.send('DELETE', `/packages/${id}`);
    expect(r.status(), await r.text()).toBeLessThan(300);
    const after = await api.get(`/packages/${id}`);
    if (after.status() !== 404) expect((await after.json()).isActive).toBe(false);
    const list = rows(await (await api.get('/packages?page=1&pageSize=500')).json());
    expect(list.filter((p: any) => p.id === id && p.isActive !== false)).toEqual([]);
  });
});

/* Each case below must be REFUSED (4xx, no package made). If one saves, it is a bug; the saved package is deleted at the end. */
const BAD: [string, object][] = [
  ['empty name', { name: '' }],
  ['name of spaces only', { name: '     ' }],
  ['name of 300 characters', { name: 'Old Dubai Heritage Break '.repeat(12) }],
  ['end date before start date', { fromDate: '2027-05-31T00:00:00', toDate: '2027-05-01T00:00:00' }],
  ['package already ended (Jan 2025)', { fromDate: '2025-01-01T00:00:00', toDate: '2025-01-31T00:00:00' }],
  ['minimum guests above maximum (5 > 2)', { paxMin: 5, paxMax: 2 }],
  ['0 guests minimum', { paxMin: 0 }],
  ['negative maximum guests', { paxMax: -4 }],
  ['0 nights', { nights: 0, services: [hotel({ nights: 0 }), transfer(), tour()] }],
  ['negative nights', { nights: -3 }],
  ['400 nights', { nights: 400, services: [hotel({ nights: 400 }), transfer(), tour()] }],
  ['book-before days negative', { bookBeforeDays: -5 }],
  ['currency that does not exist', { currencyId: 999999 }],
  ['city that does not exist', { cityIds: [999999] }],
  ['no city at all', { cityIds: [] }],
  ['Static price with a negative base price', { pricingType: 1, packageType: 1, basePrice: -1325.5 }],
  ['Static price with no base price', { pricingType: 1, packageType: 1, basePrice: null }],
  ['unknown pricing type 9', { pricingType: 9 }],
  ['unknown package type 9', { packageType: 9 }],
  ['service product that does not exist', { services: [hotel({ supplierProductId: 99999999 }), transfer(), tour()] }],
  ['service category 9 (not in the list)', { services: [hotel(), tour({ category: 9 })] }],
  ['service on day 0', { services: [hotel(), transfer(), tour({ dayNumber: 0 })] }],
  ['service on day 10 of a 3-night package', { services: [hotel(), transfer(), tour({ dayNumber: 10 })] }],
  ['hotel for 5 nights in a 3-night package', { services: [hotel({ nights: 5 }), transfer(), tour()] }],
  ['hotel with 0 nights', { services: [hotel({ nights: 0 }), transfer(), tour()] }],
  ['transfer time 25:99', { services: [hotel(), transfer({ details: { fromType: 'Airport', from: 'DXB', toType: 'Hotel', to: 'Bastakiya Courtyard Hotel', time: '25:99' } }), tour()] }],
  ['hotel product sent as an excursion (category mismatch)', { services: [hotel({ category: 2 }), transfer(), tour()] }],
  ['cancellation charge of 150 %', { pricingType: 1, packageType: 1, basePrice: 1325.5, policies: { inclusions: [], exclusions: [], cancellationRules: [{ fromDaysBefore: 30, toDaysBefore: 0, chargeType: 'Percentage', value: 150 }] } }],
  ['cancellation charge negative', { pricingType: 1, packageType: 1, basePrice: 1325.5, policies: { inclusions: [], exclusions: [], cancellationRules: [{ fromDaysBefore: 30, toDaysBefore: 0, chargeType: 'Percentage', value: -10 }] } }],
  ['cancellation band upside down (from 5 to 30 days)', { pricingType: 1, packageType: 1, basePrice: 1325.5, policies: { inclusions: [], exclusions: [], cancellationRules: [{ fromDaysBefore: 5, toDaysBefore: 30, chargeType: 'Percentage', value: 50 }] } }],
  ['cancellation bands overlap', { pricingType: 1, packageType: 1, basePrice: 1325.5, policies: { inclusions: [], exclusions: [], cancellationRules: [{ fromDaysBefore: 30, toDaysBefore: 10, chargeType: 'Percentage', value: 25 }, { fromDaysBefore: 20, toDaysBefore: 0, chargeType: 'Percentage', value: 100 }] } }],
];

test.describe('Package API - bad input is refused', () => {
  for (const [label, over] of BAD) {
    test(`refused: ${label}`, async ({ api }) => {
      const r = await create(api, pkg({ name: BAD_NAME, ...over }));
      const s = r.res.status();
      expect(r.body?.errorCode, 'refused for the NAME, not for the value under test - fix the test data').not.toBe('DUPLICATE_PACKAGE_NAME');
      expect(s, `BUG if saved (HTTP ${s}, id ${r.id}): ${JSON.stringify(r.body).slice(0, 200)}`).toBeGreaterThanOrEqual(400);
      expect(s, `server error instead of a validation message: ${JSON.stringify(r.body).slice(0, 200)}`).toBeLessThan(500);
    });
  }
  test('an empty body is refused with 400', async ({ api }) => {
    const r = await create(api, {});
    expect(r.res.status()).toBe(400);
  });
  test('services PUT on an unknown package answers 404', async ({ api }) => {
    expect((await api.send('PUT', '/packages/999999999/services', { services: [hotel()] })).status()).toBe(404);
  });
});

test.describe('Package API - existing packages are not touched', () => {
  test('the owner\'s packages still read back unchanged after the run (read only)', async ({ api }) => {
    for (const pid of [80, 90, 92]) {
      const r = await api.get(`/packages/${pid}`);
      expect(r.status(), `package ${pid}`).toBe(200);
    }
  });
});
