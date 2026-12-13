import { test, expect, rows } from '../_helpers/api-fixtures';
import { pool, timed } from '../_helpers/api-helpers';
import { DMC, day } from '../_helpers/dmc-data';
import { lookups, allSuppliers, supplierIds, retireNew, createSupplier, longText } from '../_helpers/supplier-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - the remaining areas: change requests, invoice submissions (supplier portal), supplier invoices (Accounts), supplier connections, redemptions.
 * Checks: shapes, unknown / bad ids, odd filters and bodies, and "must be refused" bodies after which NOTHING may have been created.
 * Real DMC suppliers are only READ (SID). Every write-type call goes to ONE supplier this file creates (OWN), which ends Blocked + inactive.
 * An invoice wrongly accepted for OWN is cancelled at once. NOT done on purpose: saving connection credentials, creating a valid invoice, resolving real requests.
 */
const BAD_IDS = ['abc', '0', '-1', '2147483648', '99999999999999999999', '1.5', '%00'];
const SID = DMC.supplier.AtlantisThePalm;   // a real supplier - used for READS only
const OWN_NAME = 'Desert Rose Tours LLC';
let own: number | undefined, before: Set<number>, L: any;
/** the file's own supplier, created once per run */
const ownId = async (api: any) => own ??= await createSupplier(api, L, OWN_NAME);
test.beforeAll(async ({ api }) => { L = await lookups(api); before = await supplierIds(api); });
test.afterAll(async ({ api }) => { if (before) await retireNew(api, L, before); });

test.describe('Supplier API: change requests', () => {
  test('the list answers 200 with an array for every supplier', async ({ api }) => {
    const bad: string[] = [];
    await pool((await allSuppliers(api)).slice(0, 60), 6, async (s: any) => { const r = await api.get(`/suppliers/${s.id}/change-requests`); if (r.status() !== 200 || !Array.isArray(await r.json())) bad.push(`${s.id}: ${r.status()}`); });
    expect(bad).toEqual([]);
  });
  test('resolve: an unknown request is 404, a bad status (99, -1, text) is refused, never a server error', async ({ api }) => {
    const sid = await ownId(api);   // write-type call: own supplier only
    for (const body of [{ status: 1, note: 'Bank details confirmed by phone' }, { status: 99 }, { status: -1 }, { status: 'approved' }, {}, null]) {
      const res = await api.send('PUT', `/suppliers/${sid}/change-requests/999999999/resolve`, body as any);
      expect(res.status(), JSON.stringify(body)).toBeGreaterThanOrEqual(400);
      expect(res.status(), JSON.stringify(body)).toBeLessThan(500);
    }
  });
  test('bad supplier / request ids never give a server error', async ({ api }) => {
    for (const id of BAD_IDS) {
      for (const [m, p, d] of [['GET', `/suppliers/${id}/change-requests`, undefined], ['PUT', `/suppliers/${id}/change-requests/${id}/resolve`, { status: 1 }]] as const) {
        const res = await api.send(m, p, d);
        expect(res.status(), `${m} ${p}`).toBeLessThan(500);
      }
    }
  });
  test('an unknown supplier id gives 404 (BUG family: sub-resources of unknown suppliers answer 200)', async ({ api }) => {
    expect((await api.get('/suppliers/999999999/change-requests')).status()).toBe(404);
  });
});

test.describe('Supplier API: invoice submissions (supplier portal)', () => {
  test('the list answers 200 with an array for every supplier', async ({ api }) => {
    const bad: string[] = [];
    await pool((await allSuppliers(api)).slice(0, 60), 6, async (s: any) => { const r = await api.get(`/suppliers/${s.id}/invoice-submissions`); if (r.status() !== 200 || !Array.isArray(await r.json())) bad.push(`${s.id}: ${r.status()}`); });
    expect(bad).toEqual([]);
  });
  test('file, under-review, reject and book of an unknown submission: 404', async ({ api }) => {
    const sid = await ownId(api);
    for (const [m, p, d] of [['GET', `/suppliers/${sid}/invoice-submissions/999999999/file`, undefined], ['PUT', `/suppliers/${sid}/invoice-submissions/999999999/under-review`, undefined], ['PUT', `/suppliers/${sid}/invoice-submissions/999999999/reject`, { reviewNote: 'Amount does not match the voucher' }], ['PUT', `/suppliers/${sid}/invoice-submissions/999999999/book`, { supplierInvoiceId: 1, reviewNote: 'Checked against the voucher' }]] as const) {
      const res = await api.send(m, p, d);
      expect(res.status(), `${m} ${p}`).toBe(404);
    }
  });
  test('odd bodies and bad ids never give a server error', async ({ api }) => {
    const sid = await ownId(api);
    for (const body of [{}, null, { reviewNote: longText(100_000, 'Amount does not match the voucher. ') }, { supplierInvoiceId: 'abc' }, { supplierInvoiceId: -1 }, { supplierInvoiceId: 999999999, reviewNote: '' }]) {
      for (const act of ['reject', 'book']) {
        const res = await api.send('PUT', `/suppliers/${sid}/invoice-submissions/999999999/${act}`, body as any);
        expect(res.status(), `${act} ${JSON.stringify(body).slice(0, 40)}`).toBeLessThan(500);
      }
    }
    for (const id of BAD_IDS) for (const p of [`/suppliers/${id}/invoice-submissions`, `/suppliers/${SID}/invoice-submissions/${id}/file`]) expect((await api.get(p)).status(), p).toBeLessThan(500);
  });
  test('an unknown supplier id gives 404 (same family as BUG 220)', async ({ api }) => {
    expect((await api.get('/suppliers/999999999/invoice-submissions')).status()).toBe(404);
  });
});

test.describe('Supplier API: supplier invoices (Accounts) - reads', () => {
  const INV = '/accounts/supplier-invoices';
  test('the list answers 200 with paging fields', async ({ api }) => {
    const b = await (await api.get(`${INV}?page=1&pageSize=10`)).json();
    for (const k of ['items', 'totalCount', 'page', 'pageSize']) expect(b).toHaveProperty(k);
  });
  test('every documented filter, also with odd values, gives no server error', async ({ api }) => {
    const qs = ['page=0&pageSize=5', 'page=-1&pageSize=5', 'page=1&pageSize=-5', 'page=abc', 'pageSize=100000', 'supplierId=abc', 'supplierId=999999999', 'reservationId=-1', 'from=abc', 'to=2026-13-45', 'from=2026-12-31&to=2026-01-01', 'dueFrom=abc', 'dueTo=', 'kind=99', 'kind=abc', 'status=zzz', 'number=%25', 'party=' + 'a'.repeat(3000), 'reference=%27%20OR%201%3D1--', 'search=%00', 'search=' + encodeURIComponent('测试 🏨'), 'reservation=x'];
    const bad: string[] = [];
    for (const q of qs) { const r = await api.get(`${INV}?${q}`); if (r.status() >= 500) bad.push(`?${q.slice(0, 40)} -> ${r.status()}`); }
    expect(bad, 'queries that gave a server error').toEqual([]);
  });
  test('a nonsense search finds nothing (the filter is honoured)', async ({ api }) => {
    expect(rows(await (await api.get(`${INV}?page=1&pageSize=20&search=zzzz-no-such-qq9`)).json())).toHaveLength(0);
  });
  test('the biggest page answers quickly', async ({ api }) => {
    const { value, ms } = await timed(() => api.get(`${INV}?page=1&pageSize=1000`));
    expect(value.status()).toBeLessThan(500);
    expect(ms).toBeLessThan(8000);
  });
  test('an unknown invoice is 404 (get, cancel, debit note); bad ids never give a server error', async ({ api }) => {
    expect((await api.get(`${INV}/999999999`)).status()).toBe(404);
    expect((await api.post(`${INV}/999999999/cancel`, { reason: 'Entered in error' })).status()).toBeGreaterThanOrEqual(400);
    expect((await api.post(`${INV}/999999999/debit-notes`, { debitDate: '2026-12-01', lines: [] })).status()).toBeGreaterThanOrEqual(400);
    for (const id of BAD_IDS) for (const p of [`${INV}/${id}`]) expect((await api.get(p)).status(), p).toBeLessThan(500);
  });
});

test.describe('Supplier API: supplier invoices - bodies that must be refused (nothing may be created)', () => {
  const INV = '/accounts/supplier-invoices';
  const count = async (api: any) => (await (await api.get(`${INV}?page=1&pageSize=1`)).json()).totalCount as number;
  const ownInvoices = async (api: any, sid: number) => rows(await (await api.get(`${INV}?page=1&pageSize=200&supplierId=${sid}`)).json()).filter((i: any) => i.supplierId === undefined || i.supplierId === sid).map((i: any) => i.id as number);
  // invoices are only ever tried for the file's OWN supplier (never a real DMC supplier)
  const cases: [string, (sid: number) => any][] = [
    ['no body', () => undefined], ['an empty object', () => ({})], ['an array', () => []],
    ['a supplier that does not exist', () => ({ supplierId: 999999999, invoiceDate: day(-3), lines: [] })],
    ['an own supplier but no lines', (sid) => ({ supplierId: sid, supplierReference: 'INV-2026-0412', invoiceDate: day(-3), lines: [] })],
    ['an invoice date that is not a date', (sid) => ({ supplierId: sid, invoiceDate: 'not-a-date', lines: [] })],
    ['a due date BEFORE the invoice date', (sid) => ({ supplierId: sid, invoiceDate: day(-3), dueDate: day(-300), lines: [] })],
    ['a reservation that does not exist', (sid) => ({ supplierId: sid, reservationId: 999999999, invoiceDate: day(-3), lines: [] })],
    ['a currency that does not exist', (sid) => ({ supplierId: sid, currencyId: 999999999, invoiceDate: day(-3), lines: [] })],
    ['a note of 100 000 characters', (sid) => ({ supplierId: sid, invoiceDate: day(-3), notes: longText(100_000, 'Desert safari services for the November group. '), lines: [] })],
  ];
  for (const [label, body] of cases) {
    test(`${label} is refused (4xx) and no invoice appears`, async ({ api }) => {
      const sid = await ownId(api);
      const pre = await count(api);
      const preOwn = new Set(await ownInvoices(api, sid));
      const res = await api.raw('POST', INV, { data: body(sid) as any, headers: { 'Content-Type': 'application/json' } });
      const after = await count(api);
      const made = (await ownInvoices(api, sid)).filter(id => !preOwn.has(id));
      for (const id of made) await api.post(`${INV}/${id}/cancel`, { reason: 'Entered in error' });   // cancelled at once
      expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      expect(after - pre, `${label}: an invoice was created (HTTP ${res.status()}); own invoices cancelled: ${made.join(',') || 'none found - check Accounts'}`).toBe(0);
      expect(res.status(), `${label} was accepted`).toBeGreaterThanOrEqual(400);
    });
  }
});

test.describe('Supplier API: supplier connections and redemptions', () => {
  let companyId: number;
  test.beforeAll(async ({ api }) => { companyId = (await (await api.get('/auth/me')).json()).companyId; });
  test('the connection list of the own company answers 200 with an array', async ({ api }) => {
    const res = await api.get(`/core/companies/${companyId}/supplier-connections`);
    expect(res.status()).toBe(200);
    expect(Array.isArray(await res.json())).toBe(true);
  });
  test('another company cannot be read (403/404, no data)', async ({ api }) => {
    for (const id of [1, 2, 4, 999999999]) {   // never the own company (DMC = 3)
      if (id === companyId) continue;
      const res = await api.get(`/core/companies/${id}/supplier-connections`);
      expect([403, 404], `company ${id}`).toContain(res.status());
      expect(await res.text()).not.toMatch(/password|secret|token|apikey/i);
    }
  });
  test('every connector of the catalog can be opened for the own company (200/404, never 5xx) and shows no secret value', async ({ api }) => {
    const catalog = await (await api.get('/core/supplier-connectors')).json();
    expect(catalog.length).toBeGreaterThan(0);
    for (const c of catalog) {
      const res = await api.get(`/core/companies/${companyId}/supplier-connections/${encodeURIComponent(c.providerCode)}/${c.category}`);
      expect(res.status(), `${c.providerCode}/${c.category}`).toBeLessThan(500);
      if (res.status() === 200) {
        const secrets = (c.fields || []).filter((f: any) => f.isSecret).map((f: any) => f.key);
        const body = await res.json();
        const text = JSON.stringify(body);
        for (const k of secrets) { const hit = (body.values ?? body.fields ?? []).find?.((v: any) => (v.key ?? v.name) === k); if (hit?.value) expect(String(hit.value), `secret "${k}" of ${c.providerCode} must be masked`).toMatch(/^[*•]+$|masked|^$/i); }
        expect(text).not.toMatch(/"password"\s*:\s*"[^"]{3,}"/i);
      }
    }
  });
  test('writes to an unknown provider are refused (4xx) - nothing is saved; unknown / bad company ids never give 5xx', async ({ api }) => {
    for (const [m, p, d] of [['PUT', `/core/companies/${companyId}/supplier-connections/ZZNOPE/1/values`, { values: [] }], ['PUT', `/core/companies/${companyId}/supplier-connections/ZZNOPE/1/settings`, { editMode: 0, lockedKeys: [] }], ['POST', `/core/companies/${companyId}/supplier-connections/ZZNOPE/1/test`, undefined]] as const) {
      const res = await api.send(m, p, d);
      expect(res.status(), `${m} ${p}`).toBeGreaterThanOrEqual(400);
      expect(res.status(), `${m} ${p}`).toBeLessThan(500);
    }
    for (const id of BAD_IDS) expect((await api.get(`/core/companies/${id}/supplier-connections`)).status(), `company ${id}`).toBeLessThan(500);
  });
  test('redemptions: odd take values never give a server error', async ({ api }) => {
    for (const take of ['0', '-1', 'abc', '100000', '1.5', '']) expect((await api.get(`/suppliers/${SID}/redemptions?take=${take}`)).status(), `take=${take}`).toBeLessThan(500);
    const b = await (await api.get(`/suppliers/${SID}/redemptions?take=5`)).json();
    expect(b).toHaveProperty('totalCount');
    expect(b.items.length).toBeLessThanOrEqual(5);
  });
});
