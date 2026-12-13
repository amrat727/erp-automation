import { test, expect, rows } from '../_helpers/api-fixtures';
import { C, CONTRACTS, base, contractBody, uniq, code, makeContract, retire, retireAll, allContracts, isRefused, ensureOwnSupplier } from '../_helpers/contract-helpers';
import { DMC } from '../_helpers/dmc-data';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Contract API (company DMC) - create / edit / status / copy / activate / deactivate on "Sahara Nights Desert Camp 2027 Contract - ..." records of the test's
 * OWN supplier "Sahara Nights Desert Camp LLC" (On hold, Excursion) and its own product "Overnight Desert Camp with BBQ Dinner". Real DMC contracts are never written.
 * Rules (product owner): Sell from MAY be earlier than Valid from (not a bug); the own supplier is On hold so contracts cannot be Approved;
 * records end Draft + inactive. Bug-evidence checks (input that must be refused) are outside the serial chain and clean up strays.
 */
const made: number[] = [];
test.beforeAll(async ({ api }) => { await ensureOwnSupplier(api); });
test.afterAll(async ({ api }) => { await retireAll(api, made); });

const rate = (over: object = {}) => ({ seasonName: 'Full Year 2027', fromDate: '2027-01-01', toDate: '2027-12-31', supplierProductId: C.product, occupancyCode: 'Single', costPrice: 350, markupType: 0, markupValue: 0, minPax: 0, maxPax: 0, minNights: 0, maxNights: 0, sortOrder: 0, ...over });

test.describe.serial('Contract API: create, edit, status, copy, deactivate', () => {
  let id: number, name: string, rv: string;
  test('create: 201 with the new id, shown in the list and in the supplier list', async ({ api }) => {
    const m = await makeContract(api, 'chain', {}, made);
    expect(m.res.status(), m.text).toBe(201);
    id = m.id!; name = m.body.contractName;
    expect(id).toBeGreaterThan(0);
    const row = (await allContracts(api)).find((c: any) => c.id === id);
    expect(row).toMatchObject({ contractName: name, supplierId: C.supplier, serviceTypeId: C.stype, status: 0, isActive: true, validFrom: '2027-01-01', validTo: '2027-12-31' });
    const per = rows(await (await api.get(`${base()}/contracts`)).json());
    expect(per.some((c: any) => c.id === id)).toBe(true);
  });
  test('GET one: all the sent fields come back', async ({ api }) => {
    const d = await (await api.get(`${CONTRACTS}/${id}`)).json();
    expect(d).toMatchObject({ id, contractName: name, currencyId: DMC.currency.AED, rateBasis: 0, priority: 1, validFrom: '2027-01-01', validTo: '2027-12-31', status: 0, hasCommission: false });
    expect(d.rowVersion).toBeTruthy(); rv = d.rowVersion;
  });
  test('sell from before valid from is allowed (product owner rule)', async ({ api }) => {
    const d = await (await api.get(`${CONTRACTS}/${id}`)).json();
    const res = await api.raw('PUT', `${CONTRACTS}/${id}`, { data: { ...d, sellFrom: '2026-12-01', sellTo: '2027-12-31' } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${CONTRACTS}/${id}`)).json()).sellFrom).toBe('2026-12-01');
  });
  test('edit: name, remarks, commission, inclusion are saved', async ({ api }) => {
    const d = await (await api.get(`${CONTRACTS}/${id}`)).json();
    const res = await api.raw('PUT', `${CONTRACTS}/${id}`, { data: { ...d, contractName: name + ' edited', remarks: 'Rates confirmed with the camp manager', hasCommission: true, commissionType: 0, commissionValue: 10, inclusion: 'BBQ dinner, camel ride and sandboarding' } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const n = await (await api.get(`${CONTRACTS}/${id}`)).json();
    expect(n).toMatchObject({ contractName: name + ' edited', remarks: 'Rates confirmed with the camp manager', hasCommission: true, commissionValue: 10, inclusion: 'BBQ dinner, camel ride and sandboarding' });
    name = name + ' edited';
  });
  test('stale row version: a save with the OLD version is refused (no silent overwrite)', async ({ api }) => {
    const cur = await (await api.get(`${CONTRACTS}/${id}`)).json();
    const res = await api.raw('PUT', `${CONTRACTS}/${id}`, { data: { ...cur, rowVersion: rv, remarks: 'Rates to be reconfirmed' } });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
    expect((await (await api.get(`${CONTRACTS}/${id}`)).json()).remarks).not.toBe('Rates to be reconfirmed');
  });
  test('status: Draft -> 1 -> Draft works, Approved is refused (supplier On hold), 4 cannot be set directly', async ({ api }) => {
    const put = (s: number) => api.raw('PUT', `${CONTRACTS}/${id}/status`, { data: { status: s } });
    expect((await put(1)).status()).toBe(204);
    const ap = await put(2);
    expect(isRefused(ap.status()), 'approve on an On hold supplier: ' + ap.status()).toBe(true);
    expect((await (await api.get(`${CONTRACTS}/${id}`)).json()).status).toBe(1);
    expect(isRefused((await put(4)).status())).toBe(true);
    expect((await put(0)).status()).toBe(204);
  });
  test('status values that do not exist are refused', async ({ api }) => {
    for (const s of [-1, 5, 99, 'x', null]) { const r = await api.raw('PUT', `${CONTRACTS}/${id}/status`, { data: { status: s } }); expect(isRefused(r.status()), `status ${s}: HTTP ${r.status()}`).toBe(true); }
  });
  test('copy: shift one year, the copy is Draft and keeps the source link', async ({ api }) => {
    const res = await api.raw('POST', `${CONTRACTS}/${id}/copy`, { data: { shiftYears: 1, upliftPercent: 10, contractName: name + ' copy' } });
    const t = await res.text();
    expect(res.status(), t).toBeLessThan(300);
    let cid: any; try { const j = JSON.parse(t); cid = typeof j === 'number' ? j : j.id; } catch { /* */ }
    expect(cid).toBeTruthy(); made.push(cid);
    const c = await (await api.get(`${CONTRACTS}/${cid}`)).json();
    expect(c).toMatchObject({ copiedFromContractId: id, status: 0, validFrom: '2028-01-01', validTo: '2028-12-31' });
  });
  test('copy with odd numbers never gives a 500', async ({ api }) => {
    for (const d of [{ shiftYears: 100, upliftPercent: 0 }, { shiftYears: 0, upliftPercent: -100 }, { shiftYears: 0, upliftPercent: -150 }, { shiftYears: 0, upliftPercent: 1000000 }, { shiftYears: -50, upliftPercent: 0 }]) {
      const r = await api.raw('POST', `${CONTRACTS}/${id}/copy`, { data: d }); const t = await r.text();
      try { const j = JSON.parse(t); if (typeof j === 'number') made.push(j); } catch { /* */ }
      expect(r.status(), JSON.stringify(d)).toBeLessThan(500);
    }
  });
  test('deactivate (DELETE) then activate again, ends inactive', async ({ api }) => {
    expect((await api.raw('DELETE', `${CONTRACTS}/${id}`)).status()).toBe(204);
    expect((await (await api.get(`${CONTRACTS}/${id}`)).json()).isActive).toBe(false);
    expect((await api.raw('POST', `${CONTRACTS}/${id}/activate`)).status()).toBe(204);
    expect((await (await api.get(`${CONTRACTS}/${id}`)).json()).isActive).toBe(true);
    await api.raw('DELETE', `${CONTRACTS}/${id}`);
    expect((await (await api.get(`${CONTRACTS}/${id}`)).json()).isActive).toBe(false);
  });
});

test.describe('Contract API: rates and policies', () => {
  test('a contract with a valid rate and a cancellation policy is saved and read back', async ({ api }) => {
    const ids: number[] = [];
    try {
      const m = await makeContract(api, 'rate', { rates: [rate()], cancellationPolicies: [{ daysFrom: 0, daysTo: 7, chargeType: 0, chargeValue: 100, isNoShow: false, sortOrder: 0 }] }, ids);
      expect(m.res.status(), m.text).toBe(201);
      const d = await (await api.get(`${CONTRACTS}/${m.id}`)).json();
      expect(d.rates.length).toBe(1);
      expect(d.rates[0]).toMatchObject({ costPrice: 350, supplierProductId: C.product });
      expect(d.cancellationPolicies.length).toBe(1);
    } finally { for (const i of ids) await retire(api, i); }
  });
  test('cancellation policy that must be refused: charge -5, days to before days from, percent over 100', async ({ api }) => {
    const fails: string[] = [];
    for (const [l, p] of [['charge -5', { daysFrom: 0, daysTo: 7, chargeType: 0, chargeValue: -5, isNoShow: false, sortOrder: 0 }], ['days reversed', { daysFrom: 10, daysTo: 2, chargeType: 0, chargeValue: 50, isNoShow: false, sortOrder: 0 }], ['150 percent', { daysFrom: 0, daysTo: 7, chargeType: 0, chargeValue: 150, isNoShow: false, sortOrder: 0 }]] as [string, any][]) {
      const ids: number[] = []; const m = await makeContract(api, 'canc', { cancellationPolicies: [p] }, ids);
      if (!isRefused(m.res.status())) fails.push(`${l} -> ${m.res.status()}`);
      for (const i of ids) await retire(api, i);
    }
    expect(fails).toEqual([]);
  });
});

test.describe('Contract API: input that must be refused (each check cleans up a stray contract)', () => {
  const cases: [string, object][] = [
    ['empty name', { contractName: '' }], ['name of only spaces', { contractName: '   ' }], ['name of 300 characters', { contractName: 'N'.repeat(300) }],
    ['code of 100 characters', { contractCode: 'C'.repeat(100) }],
    ['valid to before valid from', { validFrom: '2027-12-31', validTo: '2027-01-01' }], ['valid from not a date', { validFrom: 'abc' }], ['valid to 2027-13-45', { validTo: '2027-13-45' }],
    ['sell to before sell from', { sellFrom: '2027-06-01', sellTo: '2027-01-01' }],
    ['currency that does not exist', { currencyId: 999999999 }], ['rate basis 99', { rateBasis: 99 }],
    ['commission value -5', { hasCommission: true, commissionValue: -5 }], ['commission 150 %', { hasCommission: true, commissionType: 0, commissionValue: 150 }],
    ['tax percentage -1', { taxPercentage: -1 }], ['tax percentage 101', { taxPercentage: 101 }], ['single multiplier -1', { singleMultiplier: -1 }],
    ['book before -1', { bookBefore: -1 }], ['group from -1', { groupFrom: -1 }], ['priority -1', { priority: -1 }],
    ['meal price -1', { mealPrice: -1, isMealExcluded: true }], ['tourism fee -1', { tourismFeePerNight: -1 }],
    ['check-in time 25:99', { checkInTime: '25:99:00' }], ['time based without times', { isTimeBased: true }],
    ['rate with a negative cost', { rates: [rate({ costPrice: -5 })] }],
    ['rate season ends before it starts', { rates: [rate({ fromDate: '2027-06-01', toDate: '2027-01-01' })] }],
    ['rate max pax below min pax', { rates: [rate({ minPax: 5, maxPax: 2 })] }],
    ['rate max nights below min nights', { rates: [rate({ minNights: 5, maxNights: 2 })] }],
    ['rate for a product that does not exist', { rates: [rate({ supplierProductId: 999999999 })] }],
    ['market that does not exist', { marketIds: [999999999] }],
  ];
  for (const [label, over] of cases) {
    test(`create refused: ${label}`, async ({ api }) => {
      const ids: number[] = [];
      const m = await makeContract(api, 'bad', over, ids);
      try { expect(isRefused(m.res.status()), `HTTP ${m.res.status()} ${m.text.slice(0, 200)}`).toBe(true); } finally { for (const i of ids) await retire(api, i); }
    });
  }
  test('a status sent on create (Approved, 99) is ignored: the contract is always saved as Draft', async ({ api }) => {
    const ids: number[] = [];
    try { for (const status of [2, 99]) { const m = await makeContract(api, 'st', { status }, ids); if (m.id) expect((await (await api.get(`${CONTRACTS}/${m.id}`)).json()).status, 'status sent ' + status).toBe(0); } } finally { for (const i of ids) await retire(api, i); }
  });
  test('supplier or service type that does not exist: create is refused', async ({ api }) => {
    const fails: string[] = [];
    for (const [l, path] of [['supplier', `/suppliers/999999999/service-types/${C.stype}/contracts`], ['service type', `/suppliers/${C.supplier}/service-types/999999999/contracts`]]) {
      const r = await api.raw('POST', path, { data: contractBody(uniq('ghost'), { supplierId: l === 'supplier' ? 999999999 : C.supplier, serviceTypeId: l === 'service type' ? 999999999 : C.stype }) });
      const t = await r.text(); try { const j = JSON.parse(t); if (typeof j === 'number') await retire(api, j); } catch { /* */ }
      if (!isRefused(r.status())) fails.push(`${l} -> ${r.status()}`);
    }
    expect(fails).toEqual([]);
  });
  test('the same contract code twice for one supplier is refused', async ({ api }) => {
    const ids: number[] = []; const dup = code();
    try {
      const a = await makeContract(api, 'dup1', { contractCode: dup }, ids); const b = await makeContract(api, 'dup2', { contractCode: dup }, ids);
      expect(a.res.status()).toBe(201);
      expect(isRefused(b.res.status()), 'same code twice: HTTP ' + b.res.status()).toBe(true);
    } finally { for (const i of ids) await retire(api, i); }
  });
  test('a body that is not a contract never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"contractName":123}', '{"validFrom":5}']) {
      const r = await api.raw('POST', `${base()}/contracts`, { data: raw, headers: { 'content-type': 'application/json' } });
      expect(r.status(), `body ${raw}`).toBeLessThan(500);
    }
  });
});
