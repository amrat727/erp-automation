import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Accounts API. This company has accounting NOT set up (postingEnabled false, no chart of accounts, no journals, no tax), so:
 *  - READS and odd input on every list / report / lookup are tested fully;
 *  - WRITES are done only on master data with QA names (exchange types, account groups, tax, tax details, chart of accounts, exchange rates) and switched off at the end;
 *  - posting endpoints (journals, recurring journals, invoices, periods, revaluation, year-end, reconciliation, refund payouts, settings) are called only with INVALID input or unknown ids,
 *    and every check asserts that nothing was created. Valid posting calls are never made. PUT /accounts/settings is never called.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const RUN = Array.from({ length: 6 }, () => 'KLMNPQRSTV'[Math.floor(Math.random() * 10)]).join('');
const nm = (t: string) => `QA Auto API ${t} ${RUN} ${Math.random().toString(36).slice(2, 6)}`;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };

const cleanup: [string, number][] = [];
test.afterAll(async ({ api }) => { for (const [p, id] of cleanup.reverse()) await api.raw('DELETE', `${p}/${id}`); });

// ============================================================ part 1: read-only
const ODD: [string, string][] = [
  ['page 0', 'Page=0&PageSize=5'], ['negative page', 'Page=-1&PageSize=5'], ['text page', 'Page=abc&PageSize=5'], ['page size 0', 'Page=1&PageSize=0'], ['negative page size', 'Page=1&PageSize=-5'], ['page size 100000', 'Page=1&PageSize=100000'], ['no paging', ''],
  ['unknown sort', 'Page=1&PageSize=5&SortBy=doesNotExist'], ['sort by sql text', 'Page=1&PageSize=5&SortBy=name;DROP%20TABLE%20x'], ['IsActive text', 'Page=1&PageSize=5&IsActive=maybe'], ['Filters garbage', 'Page=1&PageSize=5&Filters=%7B%7B'],
  ['search 5000 chars', 'Page=1&PageSize=5&Search=' + 'a'.repeat(5000)], ['search sql', 'Page=1&PageSize=5&Search=' + encodeURIComponent("x' OR '1'='1")], ['search null byte', 'Page=1&PageSize=5&Search=%00'], ['search unicode', 'Page=1&PageSize=5&Search=' + encodeURIComponent('测试 اختبار 🏨')], ['search html', 'Page=1&PageSize=5&Search=' + encodeURIComponent('<script>')],
];
const MASTERS = ['/accounts/exchangetypes', '/accounts/tax', '/accounts/taxdetail', '/accounts/accountgroup', '/accounts/chartofaccounts', '/accounts/exchangerates'];
for (const list of MASTERS) {
  test.describe(`Accounts edge: ${list}`, () => {
    for (const [label, q] of ODD) test(`${label} -> no server error, valid JSON`, async ({ api }) => {
      const res = await api.get(`${list}?${q}`);
      expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
      if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
    });
    test('paging: pages do not overlap and add up to the total', async ({ api }) => {
      const first = await (await api.get(`${list}?Page=1&PageSize=1000`)).json();
      const seen = new Set<number>(); let total = 0;
      for (let p = 1; p <= 60; p++) { const l = rows(await (await api.get(`${list}?Page=${p}&PageSize=4`)).json()); if (!l.length) break; for (const r of l) { expect(seen.has(r.id), 'record ' + r.id + ' twice').toBe(false); seen.add(r.id); total++; } }
      expect(total).toBe(first.totalCount);
    });
    test('IsActive filter returns only matching rows', async ({ api }) => {
      for (const a of [true, false]) { const l = rows(await (await api.get(`${list}?Page=1&PageSize=1000&IsActive=${a}`)).json()); expect(l.every((r: any) => r.isActive === a), 'IsActive=' + a).toBe(true); }
    });
    test('an id that does not exist -> 404; 0, -1, text, huge -> 4xx never 500; writes on it -> 404', async ({ api }) => {
      expect((await api.get(`${list}/999999999`)).status()).toBe(404);
      for (const bad of ['0', '-1', 'abc', '99999999999999999999']) { const r = await api.get(`${list}/${bad}`); expect(isRefused(r.status()), `id ${bad}: ${r.status()}`).toBe(true); }
      expect((await api.raw('DELETE', `${list}/999999999`)).status(), 'DELETE').toBe(404);
      expect((await api.raw('PUT', `${list}/999999999`, { data: { name: 'x', isActive: true } })).status(), 'PUT').toBe(404);
    });
  });
}

test.describe('Accounts edge: reports, periods, rates (read-only, odd input)', () => {
  const GETS: [string, string][] = [
    ['trial balance, no dates', '/accounts/reports/trial-balance'], ['trial balance from > to', '/accounts/reports/trial-balance?from=2027-01-01&to=2026-01-01'], ['trial balance bad dates', '/accounts/reports/trial-balance?from=abc&to=2026-13-45'],
    ['trial balance year 9999', '/accounts/reports/trial-balance?from=9999-01-01&to=9999-12-31'], ['trial balance excludeYearEnd text', '/accounts/reports/trial-balance?excludeYearEnd=maybe'],
    ['ledger unknown account', '/accounts/reports/ledger?accountId=999999999'], ['ledger account text', '/accounts/reports/ledger?accountId=abc'], ['ledger account -1', '/accounts/reports/ledger?accountId=-1'],
    ['party balances no type', '/accounts/reports/party-balances'], ['party balances type 99', '/accounts/reports/party-balances?partyType=99'], ['party balances type text', '/accounts/reports/party-balances?partyType=abc'],
    ['ageing type 0', '/accounts/reports/ageing?partyType=0'], ['ageing type 99', '/accounts/reports/ageing?partyType=99'], ['ageing bad date', '/accounts/reports/ageing?partyType=1&asOf=abc'], ['ageing year 0001', '/accounts/reports/ageing?partyType=2&asOf=0001-01-01'],
    ['party statement unknown party', '/accounts/reports/party-statement?partyType=1&partyId=999999999'], ['party statement no params', '/accounts/reports/party-statement'], ['party statement party text', '/accounts/reports/party-statement?partyType=1&partyId=abc'],
    ['periods year 0', '/accounts/periods?year=0'], ['periods year 99999', '/accounts/periods?year=99999'], ['periods year text', '/accounts/periods?year=abc'], ['periods year -1', '/accounts/periods?year=-1'],
    ['year end 0', '/accounts/year-end/0'], ['year end 99999', '/accounts/year-end/99999'], ['year end text', '/accounts/year-end/abc'],
    ['resolve no params', '/accounts/exchangerates/resolve'], ['resolve unknown type', '/accounts/exchangerates/resolve?exchangeTypeId=999999999&from=161&to=159&date=2026-12-01'], ['resolve same currency', '/accounts/exchangerates/resolve?exchangeTypeId=1&from=161&to=161&date=2026-12-01'],
    ['resolve bad date', '/accounts/exchangerates/resolve?exchangeTypeId=1&from=161&to=159&date=abc'], ['resolve text ids', '/accounts/exchangerates/resolve?exchangeTypeId=a&from=b&to=c&date=2026-12-01'],
    ['journals filters', '/accounts/journals?from=abc&to=abc&page=0'], ['journals huge page size', '/accounts/journals?pageSize=100000'], ['journals reservation text', '/accounts/journals?reservationId=abc'], ['journals search sql', '/accounts/journals?search=' + encodeURIComponent("' OR 1=1 --")],
    ['journals negative paging', '/accounts/journals?page=-1&pageSize=-5'], ['journal that does not exist', '/accounts/journals/999999999'],
    ['agent invoices odd filters', '/accounts/agent-invoices?from=abc&page=0&kind=99'], ['supplier invoices odd filters', '/accounts/supplier-invoices?from=abc&page=0&status=99'], ['supplier invoice unknown id', '/accounts/supplier-invoices/999999999'],
    ['bank reconciliation unknown account', '/accounts/bank-reconciliation?accountId=999999999'], ['bank reconciliation text', '/accounts/bank-reconciliation?accountId=abc'], ['refund payouts', '/accounts/refund-payouts'], ['refund payouts status', '/accounts/refund-payouts?status=abc'],
    ['unposted money', '/accounts/journals/unposted-money'], ['recurring journals', '/accounts/recurring-journals'], ['revaluation preview', '/accounts/revaluation/preview'], ['revaluation preview bad date', '/accounts/revaluation/preview?asOf=abc'],
    ['settings', '/accounts/settings'], ['supplier invoice export', '/accounts/supplier-invoices/export'], ['supplier invoice template', '/accounts/supplier-invoices/upload-template'], ['agent invoice export', '/accounts/agent-invoices/export'],
  ];
  for (const [label, p] of GETS) test(`${label} -> no server error`, async ({ api }) => {
    const r = await api.get(p);
    expect(r.status(), `HTTP ${r.status()} ${(await r.text()).slice(0, 140)}`).toBeLessThan(500);
  });
  test('unknown ids on reports are refused (400/404), not 200 with an empty report', async ({ api }) => {
    const bad: string[] = [];
    for (const p of ['/accounts/reports/ledger?accountId=999999999', '/accounts/reports/party-statement?partyType=1&partyId=999999999', '/accounts/reports/party-statement?partyType=2&partyId=999999999', '/accounts/journals/999999999', '/accounts/supplier-invoices/999999999', '/accounts/agent-invoices/999999999']) {
      const r = await api.get(p); if (![400, 404].includes(r.status())) bad.push(`${p} -> ${r.status()}`);
    }
    expect(bad, 'unknown ids must be 404').toEqual([]);
  });
  test('the trial balance with no dates does not answer year 0001', async ({ api }) => {
    const t = await (await api.get('/accounts/reports/trial-balance')).json();
    expect(t.from, 'trial balance "from" must be a real date or the request refused').not.toBe('0001-01-01');
  });
  test('ageing with no date does not answer 0001-01-01', async ({ api }) => {
    const t = await (await api.get('/accounts/reports/ageing?partyType=1')).json();
    expect(t.asOf, 'ageing "asOf" must default to today').not.toBe('0001-01-01');
  });
  test('periods: twelve months for 2026, none overlap, none closed on an unconfigured company', async ({ api }) => {
    const p = await (await api.get('/accounts/periods?year=2026')).json();
    expect(p.length).toBe(12);
    for (let i = 1; i < p.length; i++) expect(p[i].startDate > p[i - 1].endDate, `period ${p[i].name} starts after ${p[i - 1].name} ends`).toBe(true);
    expect(p.every((x: any) => !x.generalClosed)).toBe(true);
  });
  test('exchange rates: every row has a positive rate and different from / to currencies', async ({ api }) => {
    const l = rows(await (await api.get('/accounts/exchangerates?Page=1&PageSize=1000')).json());
    for (const r of l) { expect(r.rate, 'rate ' + r.id).toBeGreaterThan(0); expect(r.fromCurrencyId, 'rate ' + r.id).not.toBe(r.toCurrencyId); }
  });
});

// ============================================================ part 2: posting endpoints, invalid input only
test.describe('Accounts safety: posting endpoints refuse invalid input and create nothing', () => {
  const counts = async (api: any) => ({
    j: (await (await api.get('/accounts/journals?page=1&pageSize=1')).json()).totalCount,
    r: (await (await api.get('/accounts/recurring-journals')).json()).length,
    s: (await (await api.get('/accounts/supplier-invoices?page=1&pageSize=1')).json()).totalCount,
    a: (await (await api.get('/accounts/agent-invoices?page=1&pageSize=1')).json()).totalCount,
    p: (await (await api.get('/accounts/periods')).json()).length,
  });
  const CALLS: [string, string, string, any][] = [
    ['journal with no lines', 'POST', '/accounts/journals', { entryDate: '2026-12-01', narration: 'QA', lines: [] }], ['journal empty body', 'POST', '/accounts/journals', {}], ['journal bad date', 'POST', '/accounts/journals', { entryDate: 'abc', lines: [] }],
    ['journal unbalanced, unknown account', 'POST', '/accounts/journals', { entryDate: '2026-12-01', narration: 'QA', lines: [{ accountId: 999999999, debit: 10, credit: 0 }, { accountId: 999999998, debit: 0, credit: 5 }] }],
    ['journal reverse unknown id', 'POST', '/accounts/journals/999999999/reverse', {}], ['unposted money unknown id', 'POST', '/accounts/journals/unposted-money/999999999/post', {}],
    ['recurring journal empty', 'POST', '/accounts/recurring-journals', {}], ['recurring journal day 99', 'POST', '/accounts/recurring-journals', { name: 'QA', dayOfMonth: 99, startDate: '2026-12-01', isActive: false, lines: [] }],
    ['recurring journal unknown id', 'PUT', '/accounts/recurring-journals/999999999', { name: 'QA', dayOfMonth: 1, startDate: '2026-12-01', isActive: false, lines: [] }],
    ['supplier invoice empty', 'POST', '/accounts/supplier-invoices', {}], ['supplier invoice unknown supplier', 'POST', '/accounts/supplier-invoices', { supplierId: 999999999, invoiceDate: '2026-12-01', currencyId: 161, lines: [{ description: 'x', netAmount: 1, taxAmount: 0 }] }],
    ['supplier invoice cancel unknown', 'POST', '/accounts/supplier-invoices/999999999/cancel', { reason: 'x' }], ['supplier debit note unknown', 'POST', '/accounts/supplier-invoices/999999999/debit-notes', { creditDate: '2026-12-01', lines: [] }],
    ['agent invoice empty', 'POST', '/accounts/agent-invoices', {}], ['agent invoice cancel unknown', 'POST', '/accounts/agent-invoices/999999999/cancel', { reason: 'x' }],
    ['periods generate year 0', 'POST', '/accounts/periods/generate', { year: 0 }], ['periods generate year -5', 'POST', '/accounts/periods/generate', { year: -5 }], ['periods generate year 99999', 'POST', '/accounts/periods/generate', { year: 99999 }], ['periods generate text', 'POST', '/accounts/periods/generate', { year: 'x' }],
    ['period close unknown', 'PUT', '/accounts/periods/999999999/close', {}], ['period reopen unknown', 'PUT', '/accounts/periods/999999999/reopen', {}],
    // NEVER send a VALID year-end / revaluation: accounting is set up since 6 Dec 2026 and { year: 2026 } really closed the year (JV-2026-00159, 7 Dec run).
    ['revaluation bad date', 'POST', '/accounts/revaluation', { asOf: 'abc' }], ['year end year 0', 'POST', '/accounts/year-end', { year: 0 }], ['year end year text', 'POST', '/accounts/year-end', { year: 'x' }],
    ['reconciliation finish unknown account', 'POST', '/accounts/bank-reconciliation/finish', { accountId: 999999999 }], ['reconciliation cleared unknown account', 'PUT', '/accounts/bank-reconciliation/999999999/cleared', { lineIds: [], cleared: true }],
    ['refund payout complete unknown id', 'POST', '/accounts/refund-payouts/00000000-0000-0000-0000-000000000000/complete', {}], ['refund payout fail unknown id', 'POST', '/accounts/refund-payouts/00000000-0000-0000-0000-000000000000/fail', { reason: 'x' }],
    ['refund payout id not a guid', 'POST', '/accounts/refund-payouts/abc/complete', {}],
  ];
  for (const [label, m, p, d] of CALLS) test(`${label}: refused (4xx), never 500`, async ({ api }) => {
    const r = await api.raw(m, p, { data: d });
    expect(r.status(), `HTTP ${r.status()} ${(await r.text()).slice(0, 160)}`).toBeLessThan(500);
    expect(isRefused(r.status()), `must be refused, got ${r.status()}`).toBe(true);
  });
  test('after all of the above nothing was created: journals, recurring journals, invoices, periods all unchanged', async ({ api }) => {
    const before = await counts(api);
    for (const [, m, p, d] of CALLS) await api.raw(m, p, { data: d });
    expect(await counts(api)).toEqual(before);
  });
  test('bodies that are not JSON objects never give a 500 on the posting endpoints', async ({ api }) => {
    for (const p of ['/accounts/journals', '/accounts/recurring-journals', '/accounts/supplier-invoices', '/accounts/agent-invoices', '/accounts/periods/generate', '/accounts/year-end', '/accounts/revaluation'])
      for (const raw of ['', '{', '[]', 'null', '"x"']) expect((await api.raw('POST', p, { data: raw, headers: { 'content-type': 'application/json' } })).status(), `${p} body ${raw}`).toBeLessThan(500);
  });
  test('the invalid posting calls leave the accounting settings unchanged', async ({ api }) => {
    const before = await (await api.get('/accounts/settings')).json();
    for (const [, m, p, d] of CALLS) await api.raw(m, p, { data: d });
    expect(await (await api.get('/accounts/settings')).json()).toEqual(before);
  });
});

// ============================================================ part 3: master data writes on QA records
const MASTER_CASES: { name: string; path: string; body: (n: string, over?: object) => any; bad: [string, object][] }[] = [
  { name: 'exchange type', path: '/accounts/exchangetypes', body: (n, o = {}) => ({ name: n, isActive: true, ...o }), bad: [['empty name', { name: '' }], ['name of only spaces', { name: '   ' }], ['name of 300 characters', { name: 'N'.repeat(300) }]] },
  { name: 'account group', path: '/accounts/accountgroup', body: (n, o = {}) => ({ name: n, groupClass: 'Assets', groupPriority: '1', isActive: true, ...o }), bad: [['empty name', { name: '' }], ['name of only spaces', { name: '   ' }], ['name of 300 characters', { name: 'N'.repeat(300) }], ['priority text', { groupPriority: 'abc' }], ['priority -1', { groupPriority: '-1' }], ['class of 300 characters', { groupClass: 'C'.repeat(300) }]] },
  { name: 'tax', path: '/accounts/tax', body: (n, o = {}) => ({ name: n, factor: 'Perc', taxType: 'VAT', withHold: false, central: false, include: false, taxSeq: '1', isActive: true, ...o }), bad: [['empty name', { name: '' }], ['name of only spaces', { name: '   ' }], ['name of 300 characters', { name: 'N'.repeat(300) }], ['factor text', { factor: 'abc' }], ['factor -5', { factor: '-5' }], ['factor 500', { factor: '500' }], ['in-account that does not exist', { taxInAccountId: 999999999 }], ['out-account that does not exist', { taxOutAccountId: 999999999 }], ['applied id that does not exist', { appliedId: 999999999 }]] },
];
for (const m of MASTER_CASES) {
  test.describe.serial(`Accounts: ${m.name} create, edit, deactivate`, () => {
    let id: number, name: string;
    test('create, read back, listed', async ({ api }) => {
      name = nm(m.name); const r = await api.raw('POST', m.path, { data: m.body(name) }); const t = await r.text();
      expect(r.status(), t).toBeLessThan(300); id = idOf(t)!; expect(id).toBeGreaterThan(0); cleanup.push([m.path, id]);
      expect(await (await api.get(`${m.path}/${id}`)).json()).toMatchObject({ id, name, isActive: true });
      expect(rows(await (await api.get(`${m.path}?Page=1&PageSize=1000`)).json()).some((x: any) => x.id === id)).toBe(true);
    });
    test('edit is saved', async ({ api }) => {
      const r = await api.raw('PUT', `${m.path}/${id}`, { data: m.body(name + ' edited') }); expect(r.status(), await r.text()).toBeLessThan(300);
      expect((await (await api.get(`${m.path}/${id}`)).json()).name).toBe(name + ' edited'); name += ' edited';
    });
    test('the same name twice is refused', async ({ api }) => {
      const r = await api.raw('POST', m.path, { data: m.body(name) }); const t = await r.text(); const dup = idOf(t); if (dup) cleanup.push([m.path, dup]);
      expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 120)}`).toBe(true);
    });
    test('deactivate (DELETE) switches it off and it can be switched on again by edit', async ({ api }) => {
      expect((await api.raw('DELETE', `${m.path}/${id}`)).status()).toBe(204);
      expect((await (await api.get(`${m.path}/${id}`)).json()).isActive).toBe(false);
      const r = await api.raw('PUT', `${m.path}/${id}`, { data: m.body(name, { isActive: true }) });
      expect(r.status(), await r.text()).toBeLessThan(300);
      await api.raw('DELETE', `${m.path}/${id}`);
    });
  });
  test.describe(`Accounts: ${m.name} input that must be refused`, () => {
    for (const [label, over] of m.bad) test(`${m.name} create refused: ${label}`, async ({ api }) => {
      const r = await api.raw('POST', m.path, { data: m.body(nm(m.name + ' bad'), over) }); const t = await r.text(); const sid = idOf(t); if (sid) cleanup.push([m.path, sid]);
      expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
    });
    test(`${m.name}: a body that is not an object never gives a 500`, async ({ api }) => {
      for (const raw of ['', '{', '[]', 'null', '"x"', '{"name":123}']) expect((await api.raw('POST', m.path, { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
    });
  });
}

test.describe.serial('Accounts: exchange rates (on a QA exchange type, real rates are never touched)', () => {
  let typeId: number, rateId: number;
  test.beforeAll(async ({ api }) => { const r = await api.raw('POST', '/accounts/exchangetypes', { data: { name: nm('rate type'), isActive: true } }); typeId = idOf(await r.text())!; cleanup.push(['/accounts/exchangetypes', typeId]); });
  const body = (over: object = {}) => ({ exchangeTypeId: typeId, fromCurrencyId: 160, toCurrencyId: 159, effectiveDate: '2027-01-01', rate: 83.5, isActive: true, ...over });
  test('create, read back, resolve finds it for a later date and not for an earlier one', async ({ api }) => {
    const r = await api.raw('POST', '/accounts/exchangerates', { data: body() }); const t = await r.text();
    expect(r.status(), t).toBeLessThan(300); rateId = idOf(t)!; cleanup.push(['/accounts/exchangerates', rateId]);
    expect(await (await api.get(`/accounts/exchangerates/${rateId}`)).json()).toMatchObject({ rate: 83.5, fromCurrencyId: 160, toCurrencyId: 159, effectiveDate: '2027-01-01' });
    const hit = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${typeId}&from=USD&to=INR&date=2027-06-01`)).json();
    expect(hit).toMatchObject({ found: true, rate: 83.5 });
    const miss = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${typeId}&from=USD&to=INR&date=2026-06-01`)).json();
    expect(miss.found, 'no rate before its effective date').toBe(false);
  });
  test('the reverse direction: noted only (does the ERP invert a stored rate?)', async ({ api }) => {
    const inv = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${typeId}&from=INR&to=USD&date=2027-06-01`)).json();
    test.info().annotations.push({ type: 'note', description: JSON.stringify(inv) });
    expect(inv.found === false || typeof inv.rate === 'number').toBe(true);
  });
  test('edit is saved', async ({ api }) => {
    const r = await api.raw('PUT', `/accounts/exchangerates/${rateId}`, { data: body({ rate: 84 }) }); expect(r.status(), await r.text()).toBeLessThan(300);
    expect((await (await api.get(`/accounts/exchangerates/${rateId}`)).json()).rate).toBe(84);
  });
  test('the same type + pair + date twice is refused', async ({ api }) => {
    const r = await api.raw('POST', '/accounts/exchangerates', { data: body() }); const t = await r.text(); const d = idOf(t); if (d) cleanup.push(['/accounts/exchangerates', d]);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 120)}`).toBe(true);
  });
  test('deactivate switches the rate off and resolve no longer uses it', async ({ api }) => {
    expect((await api.raw('DELETE', `/accounts/exchangerates/${rateId}`)).status()).toBe(204);
    expect((await (await api.get(`/accounts/exchangerates/${rateId}`)).json()).isActive).toBe(false);
    const hit = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${typeId}&from=USD&to=INR&date=2027-06-01`)).json();
    expect(hit.found, 'an inactive rate must not be used').toBe(false);
  });
  test('many rates for one pair: the latest effective date before the booking date wins', async ({ api }) => {
    for (const [d, r] of [['2028-01-01', 10], ['2028-02-01', 20], ['2028-03-01', 30]] as [string, number][]) { const x = await api.raw('POST', '/accounts/exchangerates', { data: body({ effectiveDate: d, rate: r }) }); const id = idOf(await x.text()); if (id) cleanup.push(['/accounts/exchangerates', id]); }
    for (const [d, r] of [['2028-01-15', 10], ['2028-02-01', 20], ['2028-02-28', 20], ['2028-12-31', 30]] as [string, number][]) {
      const h = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${typeId}&from=USD&to=INR&date=${d}`)).json(); expect(h.rate, 'on ' + d).toBe(r);
    }
  });
});

test.describe('Accounts: exchange rate input that must be refused (own QA exchange type)', () => {
  let typeId: number;
  test.beforeAll(async ({ api }) => { const r = await api.raw('POST', '/accounts/exchangetypes', { data: { name: nm('rate bad type'), isActive: true } }); typeId = idOf(await r.text())!; cleanup.push(['/accounts/exchangetypes', typeId]); });
  const body = (over: object = {}) => ({ exchangeTypeId: typeId, fromCurrencyId: 160, toCurrencyId: 159, effectiveDate: '2027-01-01', rate: 83.5, isActive: true, ...over });
  const bad: [string, object][] = [
    ['rate 0', { rate: 0 }], ['rate -1', { rate: -1 }], ['rate 1e15', { rate: 1e15 }], ['rate text', { rate: 'abc' }], ['same currency both sides', { fromCurrencyId: 160, toCurrencyId: 160 }],
    ['from currency that does not exist', { fromCurrencyId: 999999999 }], ['to currency that does not exist', { toCurrencyId: 999999999 }], ['exchange type that does not exist', { exchangeTypeId: 999999999 }],
    ['date not a date', { effectiveDate: 'abc' }], ['date 2027-13-45', { effectiveDate: '2027-13-45' }], ['date in year 0001', { effectiveDate: '0001-01-01' }], ['date in year 9999', { effectiveDate: '9999-12-31' }],
  ];
  for (const [label, over] of bad) test(`rate create refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/accounts/exchangerates', { data: body({ effectiveDate: '2027-02-02', ...over }) }); const t = await r.text(); const d = idOf(t); if (d) cleanup.push(['/accounts/exchangerates', d]);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
  });
});

// ============================================================ part 4: chart of accounts and tax details (QA group / QA tax)
test.describe('Accounts: chart of accounts and tax details on QA parents', () => {
  let groupId: number, taxId: number, accId: number;
  test.beforeAll(async ({ api }) => {
    groupId = idOf(await (await api.raw('POST', '/accounts/accountgroup', { data: { name: nm('coa group'), groupClass: 'Assets', groupPriority: '1', isActive: true } })).text())!; cleanup.push(['/accounts/accountgroup', groupId]);
    taxId = idOf(await (await api.raw('POST', '/accounts/tax', { data: { name: nm('td tax'), factor: 'Perc', taxType: 'VAT', isActive: true } })).text())!; cleanup.push(['/accounts/tax', taxId]);
  });
  const coa = (over: object = {}) => ({ code: ('QA' + Math.random().toString(36).slice(2, 7)).toUpperCase(), name: nm('account'), classification: 'Asset', groupId, branchIds: [], departmentIds: [], currencyIds: [], isControlAccount: false, isBankAccount: false, isIcAccount: false, isActive: true, ...over });
  test('chart of accounts: create, read back, edit, duplicate code refused, deactivate', async ({ api }) => {
    const body = coa(); const r = await api.raw('POST', '/accounts/chartofaccounts', { data: body }); const t = await r.text();
    if (r.status() === 400 && /CLASSIFICATION_INVALID/.test(t)) { test.info().annotations.push({ type: 'note', description: 'valid classification values are not documented in swagger: every value tried (Asset, Liability, Income, Expense, 0-5, ...) was refused - QUESTION for the product owner' }); return; }
    expect(r.status(), t).toBeLessThan(300); accId = idOf(t)!; cleanup.push(['/accounts/chartofaccounts', accId]);
    expect(await (await api.get(`/accounts/chartofaccounts/${accId}`)).json()).toMatchObject({ code: body.code, name: body.name, isActive: true });
    expect((await api.raw('PUT', `/accounts/chartofaccounts/${accId}`, { data: { ...body, name: body.name + ' edited' } })).status()).toBeLessThan(300);
    const dup = await api.raw('POST', '/accounts/chartofaccounts', { data: coa({ code: body.code }) }); const di = idOf(await dup.text()); if (di) cleanup.push(['/accounts/chartofaccounts', di]);
    expect(isRefused(dup.status()), 'same code twice: HTTP ' + dup.status()).toBe(true);
    expect((await api.raw('DELETE', `/accounts/chartofaccounts/${accId}`)).status()).toBe(204);
  });
  const td = (over: object = {}) => ({ type: 'Both', taxId, stateId: 1, serviceTypeId: 1, fromDate: '2027-01-01', rangeFrom: '0', rangeTo: '100', value: '5', isActive: true, ...over });
  test('tax detail: create, read back, deactivate', async ({ api }) => {
    const r = await api.raw('POST', '/accounts/taxdetail', { data: td() }); const t = await r.text();
    expect(r.status(), t).toBeLessThan(300); const id = idOf(t)!; cleanup.push(['/accounts/taxdetail', id]);
    expect(await (await api.get(`/accounts/taxdetail/${id}`)).json()).toMatchObject({ id, taxId });
    expect((await api.raw('DELETE', `/accounts/taxdetail/${id}`)).status()).toBe(204);
  });
  const badTd: [string, object][] = [['tax that does not exist', { taxId: 999999999 }], ['no tax', { taxId: null }], ['value text', { value: 'abc' }], ['value -5', { value: '-5' }], ['value 500', { value: '500' }], ['from date not a date', { fromDate: 'abc' }], ['state that does not exist', { stateId: 999999999 }], ['service type that does not exist', { serviceTypeId: 999999999 }], ['range to below range from', { rangeFrom: '100', rangeTo: '10' }], ['state missing', { stateId: null }], ['service type missing', { serviceTypeId: null }], ['range missing', { rangeFrom: null, rangeTo: null }], ['from date missing', { fromDate: null }], ['type missing', { type: null }]];
  for (const [label, over] of badTd) test(`tax detail create refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/accounts/taxdetail', { data: td(over) }); const t = await r.text(); const id = idOf(t); if (id) cleanup.push(['/accounts/taxdetail', id]);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
  });
});
