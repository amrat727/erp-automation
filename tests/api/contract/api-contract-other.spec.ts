import { test, expect, rows } from '../_helpers/api-fixtures';
import { C, contractBody, CONTRACTS, base, makeContract, retireAll, isRefused, ensureOwnSupplier, ref } from '../_helpers/contract-helpers';
import { DMC } from '../_helpers/dmc-data';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Contract API (company DMC) - reads / odd input (read-only), allotments, promotions, rate quote, bulk preview, Excel template.
 * Records only on the test's OWN supplier "Sahara Nights Desert Camp LLC" (On hold, Excursion) and its product "Overnight Desert Camp with BBQ Dinner":
 * allotment "Sahara Nights Desert Camp Winter 2027 Allotment", promotion "Early Bird 15%". Allotments and promotions are switched off at the end
 * (Draft, never Approved); contracts end Draft + inactive. Real DMC contracts, allotments and promotions are only read.
 * SAFETY: bulk actions are only called with preview=true; no real contract is touched.
 */
const made: number[] = [];
const allots: number[] = [];
const promos: number[] = [];
const ALLOT = '/suppliers/services/allotments', PROMO = '/suppliers/services/promotions';
test.beforeAll(async ({ api }) => { await ensureOwnSupplier(api); });
test.afterAll(async ({ api }) => {
  await retireAll(api, made);
  // own supplier only: anything still active (also from an earlier run) is switched off
  if (C.supplier) {
    for (const a of rows(await (await api.get(`${base()}/allotments`)).json())) if (a.isActive && !allots.includes(a.id)) allots.push(a.id);
    for (const p of rows(await (await api.get(`${base()}/promotions`)).json())) if (p.isActive && !promos.includes(p.id)) promos.push(p.id);
  }
  for (const id of allots) await api.raw('POST', `${ALLOT}/${id}/deactivate`);
  for (const id of promos) await api.raw('POST', `${PROMO}/${id}/deactivate`);
});
const NAMES: Record<string, string> = { Allotment: 'Sahara Nights Desert Camp Winter 2027 Allotment', AllotBad: 'Sahara Nights Desert Camp Winter 2027 Allotment', Promotion: 'Early Bird 15%', PromoSt: 'Early Bird 15%', PromoBad: 'Early Bird 15%' };
const nm = (tag: string) => `${NAMES[tag] ?? tag} ${ref()}`;
const digits = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };

// ============================================================ part 1: read-only
const ODD: [string, string][] = [
  ['page 0', 'Page=0&PageSize=5'], ['negative page', 'Page=-1&PageSize=5'], ['text page', 'Page=abc&PageSize=5'], ['page size 0', 'Page=1&PageSize=0'], ['negative page size', 'Page=1&PageSize=-5'], ['page size 100000', 'Page=1&PageSize=100000'], ['no paging', ''],
  ['status text', 'Status=abc'], ['status 99', 'Status=99'], ['Active text', 'Active=maybe'], ['supplier text', 'SupplierId=abc'], ['supplier that does not exist', 'SupplierId=999999999'], ['service type 99', 'ServiceTypeId=99'],
  ['ValidToBefore garbage', 'ValidToBefore=abc'], ['ExpiringInDays -5', 'ExpiringInDays=-5'], ['ExpiringInDays huge', 'ExpiringInDays=99999999999'], ['ExpiringInDays 30', 'ExpiringInDays=30'],
  ['search 5000 chars', 'Search=' + 'a'.repeat(5000)], ['search sql', 'Search=' + encodeURIComponent("x' OR '1'='1")], ['search percent', 'Search=%25'], ['search null byte', 'Search=%00'], ['search unicode', 'Search=' + encodeURIComponent('测试 اختبار 🏨')], ['search html', 'Search=' + encodeURIComponent('<script>')],
];
test.describe('Contract API edge: the contract list', () => {
  for (const [label, q] of ODD) {
    test(`${label} -> no server error, valid JSON`, async ({ api }) => {
      const res = await api.get(`${CONTRACTS}?${q}`);
      expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
      if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
    });
  }
  test('paging: pages do not overlap and add up to the total', async ({ api }) => {
    const first = await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000`)).json();
    const seen = new Set<number>(); let total = 0;
    for (let p = 1; p <= 40; p++) { const l = rows(await (await api.get(`${CONTRACTS}?Page=${p}&PageSize=9`)).json()); if (!l.length) break; for (const c of l) { expect(seen.has(c.id), 'contract ' + c.id + ' twice').toBe(false); seen.add(c.id); total++; } }
    expect(total).toBe(first.totalCount);
  });
  test('filters: Active and Status return only matching rows', async ({ api }) => {
    for (const a of [true, false]) { const l = rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000&Active=${a}`)).json()); expect(l.every((c: any) => c.isActive === a), 'Active=' + a).toBe(true); }
    for (const s of [0, 2]) { const l = rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000&Status=${s}`)).json()); expect(l.every((c: any) => c.status === s), 'Status=' + s).toBe(true); }
  });
  test('filter by supplier returns only that supplier', async ({ api }) => {
    await makeContract(api, 'findme', {}, made);     // the own supplier has at least one contract
    const l = rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000&SupplierId=${C.supplier}`)).json());
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((c: any) => c.supplierId === C.supplier)).toBe(true);
  });
  test('search finds a contract by its name', async ({ api }) => {
    const m = await makeContract(api, 'findme', {}, made);
    const l = rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=50&Search=${encodeURIComponent(m.body.contractName)}`)).json());
    expect(l.some((c: any) => c.id === m.id), 'Search by name').toBe(true);
  });
});

test.describe('Contract API edge: unknown and malformed ids', () => {
  const GETS = [`${CONTRACTS}/`, `${ALLOT}/`, `${PROMO}/`];
  for (const g of GETS) {
    test(`GET ${g}{id}: an id that does not exist -> 404`, async ({ api }) => { const r = await api.get(`${g}999999999`); expect(r.status(), 'HTTP ' + r.status()).toBe(404); });
    test(`GET ${g}{id}: 0, -1, text, huge -> 4xx, never 500`, async ({ api }) => {
      for (const bad of ['0', '-1', 'abc', '99999999999999999999']) { const r = await api.get(`${g}${bad}`); expect(r.status(), `id ${bad}`).toBeLessThan(500); expect(isRefused(r.status()), `id ${bad}: ${r.status()}`).toBe(true); }
    });
  }
  test('writes on ids that do not exist -> 404', async ({ api }) => {
    const calls: [string, string, any?][] = [
      ['PUT', `${CONTRACTS}/999999999`, { ...contractBody('x'), id: 999999999 }], ['DELETE', `${CONTRACTS}/999999999`], ['POST', `${CONTRACTS}/999999999/activate`], ['PUT', `${CONTRACTS}/999999999/status`, { status: 0 }], ['POST', `${CONTRACTS}/999999999/copy`, { shiftYears: 1, upliftPercent: 0 }],
      ['PUT', `${ALLOT}/999999999`, { ...allotBody('x'), id: 999999999 }], ['POST', `${ALLOT}/999999999/activate`], ['POST', `${ALLOT}/999999999/deactivate`], ['POST', `${ALLOT}/999999999/release`],
      ['PUT', `${PROMO}/999999999`, { ...promoBody('x'), id: 999999999 }], ['POST', `${PROMO}/999999999/activate`], ['POST', `${PROMO}/999999999/deactivate`], ['PUT', `${PROMO}/999999999/status`, { status: 0 }],
    ];
    const bad: string[] = [];
    for (const [m, p, d] of calls) { const r = await api.raw(m, p, d ? { data: d } : {}); if (r.status() !== 404) bad.push(`${m} ${p.replace(/^.*services/, '')} -> ${r.status()}`); }
    expect(bad, 'must all be 404').toEqual([]);
  });
  test('lists for a supplier / service type that does not exist', async ({ api }) => {
    const bad: string[] = [];
    for (const kind of ['contracts', 'allotments', 'promotions']) for (const [l, p] of [['supplier', `/suppliers/999999999/service-types/${C.stype}/${kind}`], ['service type', `/suppliers/${C.supplier}/service-types/999999999/${kind}`]]) {
      const r = await api.get(p); if (r.status() !== 404) bad.push(`${kind} unknown ${l} -> ${r.status()}`);
    }
    expect(bad, 'unknown parents must be 404 (same as PAPI-44 / PAPI-80)').toEqual([]);
  });
  test('upload template and operations dashboards answer without a 500', async ({ api }) => {
    for (const p of [`${base()}/contracts/upload-template`, '/dashboard/ops/contracts', '/dashboard/ops/allotments', '/core/product/allotments', '/contracted/packages', '/contracted/grid/types', '/contracted/grid/cities', '/contracted/grid/partners']) {
      const r = await api.get(p); expect(r.status(), `${p}: HTTP ${r.status()}`).toBeLessThan(500);
    }
  });
  test('contract upload: a text file and no file are refused', async ({ api }) => {
    const bad = await api.raw('POST', `${base()}/contracts/upload`, { multipart: { file: { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('not excel') } } });
    const t = await bad.text();
    expect(isRefused(bad.status()) || /error|isn.t|invalid/i.test(t), `HTTP ${bad.status()} ${t.slice(0, 160)}`).toBe(true);
    expect((await api.raw('POST', `${base()}/contracts/upload`, { multipart: { note: 'x' } })).status()).toBeLessThan(500);
  });
  test('bulk: preview with unknown ids and odd actions never gives a 500 and changes nothing', async ({ api }) => {
    for (const data of [{ ids: [999999999], action: 0, options: {}, preview: true }, { ids: [], action: 1, options: {}, preview: true }, { ids: null, action: 2, options: {}, preview: true }, { ids: [999999999], action: 99, options: {}, preview: true }, { ids: [999999999], action: 3, options: { shiftYears: 1, upliftPercent: 5 }, preview: true }, { ids: [999999999], action: 4, options: {}, preview: true }]) {
      const r = await api.raw('POST', `${CONTRACTS}/bulk`, { data }); expect(r.status(), JSON.stringify(data)).toBeLessThan(500);
    }
  });
  test('rate quote: bad input is refused, never a 500', async ({ api }) => {
    for (const data of [{}, { supplierProductId: 999999999, checkIn: '2027-02-01', nights: 1, rooms: 1, adults: 1 }, { supplierProductId: C.product, checkIn: 'abc', nights: 1, rooms: 1, adults: 1 }, { supplierProductId: C.product, checkIn: '2027-02-01', nights: 0, rooms: 1, adults: 1 }, { supplierProductId: C.product, checkIn: '2027-02-01', nights: -3, rooms: 1, adults: 1 }, { supplierProductId: C.product, checkIn: '2027-02-01', nights: 1, rooms: 0, adults: 0 }, { supplierProductId: C.product, checkIn: '2027-02-01', nights: 99999, rooms: 99999, adults: 99999 }, { supplierProductId: C.product, checkIn: '2027-02-01', nights: 1, rooms: 1, adults: 1, childAges: [-1, 99] }]) {
      const r = await api.raw('POST', `${base()}/rate-quote`, { data }); expect(r.status(), JSON.stringify(data)).toBeLessThan(500);
    }
  });
});

// ============================================================ part 2: allotments
const allotBody = (name: string, over: object = {}) => ({
  supplierId: C.supplier, serviceTypeId: C.stype, allotmentName: name, allotmentCode: `AKW${digits(4)}`, allotmentType: 0, unitName: 'Tent', supplierProductId: C.product, rooms: [], serviceContractId: null,
  validFrom: '2027-01-01', validTo: '2027-12-31', isPooled: false, pooledUnits: 0, releaseDays: 0, autoRelease: false, notifyByEmail: false, isActive: true, remarks: null, blocks: [], days: [], ...over,
});
const RATE = () => ({ seasonName: 'Full Year 2027', fromDate: '2027-01-01', toDate: '2027-12-31', supplierProductId: C.product, occupancyCode: 'Single', costPrice: 350, markupType: 0, markupValue: 0, minPax: 0, maxPax: 0, minNights: 0, maxNights: 0, sortOrder: 0 });
let cover: number;
test.describe.serial('Contract API: allotments', () => {
  let id: number, name: string;
  test.beforeAll(async ({ api }) => { const m = await makeContract(api, 'cover', { rates: [RATE()] }, made); cover = m.id!; });
  test('create, list, read back', async ({ api }) => {
    name = nm('Allotment');
    const r = await api.raw('POST', `${base()}/allotments`, { data: allotBody(name, { serviceContractId: cover }) }); const t = await r.text();
    expect(r.status(), t).toBeLessThan(300);
    id = idOf(t)!; expect(id).toBeGreaterThan(0); allots.push(id);
    expect(rows(await (await api.get(`${base()}/allotments`)).json()).some((a: any) => a.id === id)).toBe(true);
    expect(await (await api.get(`${ALLOT}/${id}`)).json()).toMatchObject({ id, allotmentName: name, validFrom: '2027-01-01', validTo: '2027-12-31' });
  });
  test('edit is saved', async ({ api }) => {
    const d = await (await api.get(`${ALLOT}/${id}`)).json();
    const r = await api.raw('PUT', `${ALLOT}/${id}`, { data: { ...d, remarks: 'Release unsold tents 3 days before arrival', releaseDays: 3 } });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`${ALLOT}/${id}`)).json()).toMatchObject({ remarks: 'Release unsold tents 3 days before arrival', releaseDays: 3 });
  });
  test('deactivate and activate, release answers without a 500', async ({ api }) => {
    expect((await api.raw('POST', `${ALLOT}/${id}/deactivate`)).status()).toBeLessThan(300);
    expect((await (await api.get(`${ALLOT}/${id}`)).json()).isActive).toBe(false);
    expect((await api.raw('POST', `${ALLOT}/${id}/activate`)).status()).toBeLessThan(300);
    expect((await api.raw('POST', `${ALLOT}/${id}/release`)).status()).toBeLessThan(500);
    await api.raw('POST', `${ALLOT}/${id}/deactivate`);
  });
});
test.describe('Contract API: allotment input that must be refused', () => {
  const cases: [string, object][] = [
    ['empty name', { allotmentName: '' }], ['name of only spaces', { allotmentName: '   ' }], ['name of 300 characters', { allotmentName: 'A'.repeat(300) }],
    ['valid to before valid from', { validFrom: '2027-12-31', validTo: '2027-01-01' }], ['valid from not a date', { validFrom: 'abc' }],
    ['allotment type 99', { allotmentType: 99 }], ['pooled units -1', { isPooled: true, pooledUnits: -1 }], ['release days -1', { releaseDays: -1 }], ['release days 100000', { releaseDays: 100000 }],
    ['product that does not exist', { supplierProductId: 999999999 }], ['contract that does not exist', { serviceContractId: 999999999 }],
    ['a block with -5 units', { blocks: [{ fromDate: '2027-01-01', toDate: '2027-01-31', validDays: { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true }, maxUnits: -5, bookBefore: 0, isOnRequest: false, isBlocked: false }] }],
  ];
  for (const [label, over] of cases) {
    test(`allotment create refused: ${label}`, async ({ api }) => {
      const r = await api.raw('POST', `${base()}/allotments`, { data: allotBody(nm('AllotBad'), over) }); const t = await r.text(); const id = idOf(t);
      if (id) { allots.push(id); await api.raw('POST', `${ALLOT}/${id}/deactivate`); }
      expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
    });
  }
});

// ============================================================ part 3: promotions
const DISC = (over: object = {}) => ({ fromDate: '2027-01-01', toDate: '2027-12-31', marketId: null, supplierProductId: null, bookBefore: 0, sortOrder: 0, discountType: 0, discountValue: 15, minPax: 0, maxPax: 0, mealPlanCode: null, ...over });
const promoBody = (name: string, over: object = {}) => ({
  supplierId: C.supplier, serviceTypeId: C.stype, promotionName: name, promotionCode: `EB${digits(5)}`, currencyId: DMC.currency.AED, hasDiscount: true, hasStayPay: false, hasMealUpgrade: false, hasServiceUpgrade: false, hasFoc: false,
  sellFrom: '2027-01-01', sellTo: '2027-12-31', bookBefore: 0, bookBeforeUnit: 0, validDays: { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true },
  minNights: 1, maxNights: 10, isCombinable: false, isCumulative: false, combinableWithIds: [], rateFor: 0, status: 0, isActive: true, contractIds: [], productIds: [], blackouts: [], discounts: [DISC()], stayPays: [], upgrades: [], focs: [], ...over,
});
test.describe.serial('Contract API: promotions', () => {
  let id: number, name: string;
  test('create, list, read back, always saved as Draft', async ({ api }) => {
    name = nm('Promotion');
    const r = await api.raw('POST', `${base()}/promotions`, { data: promoBody(name, { status: 2 }) }); const t = await r.text();
    expect(r.status(), t).toBeLessThan(300);
    id = idOf(t)!; expect(id).toBeGreaterThan(0); promos.push(id);
    expect(rows(await (await api.get(`${base()}/promotions`)).json()).some((p: any) => p.id === id)).toBe(true);
    const d = await (await api.get(`${PROMO}/${id}`)).json();
    expect(d).toMatchObject({ id, promotionName: name });
    expect(d.status, 'a promotion created with status Approved must not be Approved').not.toBe(2);
  });
  test('edit is saved', async ({ api }) => {
    const d = await (await api.get(`${PROMO}/${id}`)).json();
    const r = await api.raw('PUT', `${PROMO}/${id}`, { data: { ...d, remarks: 'Valid for bookings made 60 days before arrival', maxNights: 14 } });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`${PROMO}/${id}`)).json()).toMatchObject({ remarks: 'Valid for bookings made 60 days before arrival', maxNights: 14 });
  });
  test('status: Approved is refused (supplier On hold), value 99 is refused, deactivate / activate work', async ({ api }) => {
    expect(isRefused((await api.raw('PUT', `${PROMO}/${id}/status`, { data: { status: 2 } })).status()), 'approve').toBe(true);
    expect(isRefused((await api.raw('PUT', `${PROMO}/${id}/status`, { data: { status: 99 } })).status()), 'status 99').toBe(true);
    expect((await api.raw('POST', `${PROMO}/${id}/deactivate`)).status()).toBeLessThan(300);
    expect((await (await api.get(`${PROMO}/${id}`)).json()).isActive).toBe(false);
    expect((await api.raw('POST', `${PROMO}/${id}/activate`)).status()).toBeLessThan(300);
    await api.raw('POST', `${PROMO}/${id}/deactivate`);
  });
});
test.describe('Contract API: promotion status on create', () => {
  test('a status sent on create (99, Approved) is never stored as sent', async ({ api }) => {
    for (const status of [99, 2]) {
      const r = await api.raw('POST', `${base()}/promotions`, { data: promoBody(nm('PromoSt'), { status }) }); const t = await r.text(); const id = idOf(t);
      if (id) { promos.push(id); const d = await (await api.get(`${PROMO}/${id}`)).json(); await api.raw('POST', `${PROMO}/${id}/deactivate`); expect([0, 1], 'status stored for ' + status).toContain(d.status); }
      else expect(isRefused(r.status())).toBe(true);
    }
  });
});
test.describe('Contract API: promotion input that must be refused', () => {
    const cases: [string, object][] = [
    ['empty name', { promotionName: '' }], ['name of only spaces', { promotionName: '   ' }], ['name of 300 characters', { promotionName: 'P'.repeat(300) }],
    ['sell to before sell from', { sellFrom: '2027-06-01', sellTo: '2027-01-01' }], ['sell from not a date', { sellFrom: 'abc' }],
    ['min nights above max nights', { minNights: 10, maxNights: 2 }], ['min nights -1', { minNights: -1 }], ['book before -1', { bookBefore: -1 }],
    ['currency that does not exist', { currencyId: 999999999 }], ['rate for 99', { rateFor: 99 }], ['contract that does not exist', { contractIds: [999999999] }], ['product that does not exist', { productIds: [999999999] }], ['combinable with a promotion that does not exist', { isCombinable: true, combinableWithIds: [999999999] }],
    ['a discount of -10', { discounts: [DISC({ discountValue: -10 })] }], ['a discount with dates the wrong way round', { discounts: [DISC({ fromDate: '2027-12-31', toDate: '2027-01-01' })] }], ['a discount for a product that does not exist', { discounts: [DISC({ supplierProductId: 999999999 })] }], ['a discount of 150 percent', { discounts: [DISC({ discountValue: 150 })] }],
  ];
  for (const [label, over] of cases) {
    test(`promotion create refused: ${label}`, async ({ api }) => {
      const r = await api.raw('POST', `${base()}/promotions`, { data: promoBody(nm('PromoBad'), over) }); const t = await r.text(); const id = idOf(t);
      if (id) { promos.push(id); await api.raw('POST', `${PROMO}/${id}/deactivate`); }
      expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
    });
  }
});
