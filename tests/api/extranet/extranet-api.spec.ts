import { request, APIRequestContext, APIResponse } from '@playwright/test';
import { test, expect, rows } from '../_helpers/api-fixtures';
import { WRITES_ON } from '../_helpers/dmc-writes';

/*
 * Extranet (Supplier portal) API - scenarios in reports/Extranet/api-scenarios.md (approved "OK Extranet API", 20 Dec 2026).
 *
 *   Signed in as OUR supplier Arabian Oryx Tourism LLC (DXB-143, ERP 548). Password from .env EXTRANET_PASSWORD_548 (the user sets it).
 *   Other suppliers (W Abu Dhabi AUH-001 = ERP 398) are only used as targets that MUST be refused.
 *   Every invoice this file sends is rejected in the ERP in afterAll ("not payable"). The ONE real redemption is voucher 000816
 *   (Hughes couple, dhow cruise on the day of the run). Writes run only with ALLOW_DMC_WRITES=1.
 *   A test that finds a product bug FAILS on purpose; the Jira key is in the test title.
 *
 *   Run:  $env:ALLOW_DMC_WRITES='1'; npx playwright test tests/api/extranet --project=api --workers=1
 */

const EXT = 'https://extranet.runasp.net';
const COMPANY = 'DMC';
const CODE = 'DXB-143';
const ERP_SUPPLIER = 548;
// ERP change-request answer: 1 = Done, 2 = Declined (a closed request can't be answered again)
const OTHER = { erpId: 398, contract: 177, allotment: 41, promotions: [33, 34], voucherRef: '000459' };
const OWN = { contract: 231, redeemRef: '000816', cancelledRef: '000815', futureRef: '000817', confirmedRef: '000814' };
const PASSWORD = process.env.EXTRANET_PASSWORD_548 || '';
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const RUN = new Date().toISOString().slice(2, 10).replace(/-/g, '') + new Date().getUTCHours().toString().padStart(2, '0') + new Date().getUTCMinutes().toString().padStart(2, '0');

test.skip(!PASSWORD, 'Set EXTRANET_PASSWORD_548 in .env (the user types it, never Claude).');
// independent tests, run in file order with --workers=1

let ctx: APIRequestContext;      // signed in as 548
let anon: APIRequestContext;     // no token
let token = '';
const sentInvoiceNumbers: string[] = [];

async function ext(token?: string) {
  return request.newContext({ baseURL: EXT + '/', extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {}, ignoreHTTPSErrors: true });
}
const rel = (p: string) => p.replace(/^\//, '');
const body = async (r: APIResponse) => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } };
const signIn = (c: APIRequestContext, data: any) => c.post('auth/login', { data, failOnStatusCode: false });
const get = (p: string, c = ctx) => c.get(rel(p), { failOnStatusCode: false, timeout: 60_000 });
const noStackTrace = (t: string) => expect(t, 'error text must not leak internals').not.toMatch(/at [A-Z]\w+\.\w+\(|\.cs:line|System\.|Npgsql|SqlException|StackTrace/);

function pdf(text: string) {
  const s = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${text.length + 40}>>stream\nBT /F1 12 Tf 50 780 Td (${text}) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`;
  return Buffer.from(s);
}
async function sendInvoice(f: Record<string, string | undefined>, file?: { name: string; mimeType: string; buffer: Buffer }) {
  const multipart: Record<string, any> = {};
  for (const [k, v] of Object.entries(f)) if (v !== undefined) multipart[k] = v;
  if (file) multipart.file = file;
  if (f.supplierReference) sentInvoiceNumbers.push(f.supplierReference.trim().toUpperCase());
  return ctx.post('supplier/invoices', { multipart, failOnStatusCode: false });
}
const invoice = (over: Record<string, string | undefined> = {}) => ({
  supplierReference: `AO-INV-2027-${RUN}`, invoiceDate: today(), dueDate: plusDays(30), currency: 'AED', // since 29 Dec only the supplier's own currency is accepted (PEXT-16)
  netAmount: '360.00', taxAmount: '0', source: 'manual', notes: 'Dhow dinner cruise, 2 adults', submittedBy: 'Layla Mansour, Accounts', ...over,
});

test.beforeAll(async () => {
  anon = await ext();
  const r = await signIn(anon, { companyCode: COMPANY, supplierCode: CODE, password: PASSWORD });
  const j = await body(r);
  if (r.status() !== 200 || !j?.token) throw new Error(`Extranet sign-in failed: HTTP ${r.status()}`);
  token = j.token;
  ctx = await ext(token);
});

test.afterAll(async ({ api }) => {
  // Reject every invoice this run sent (still Submitted / Under review) - nothing is payable.
  if (WRITES_ON && sentInvoiceNumbers.length) {
    const subs = rows(await (await api.get(`/suppliers/${ERP_SUPPLIER}/invoice-submissions`)).json());
    for (const s of subs) {
      const ref = String(s.supplierReference || '').trim().toUpperCase();
      if (sentInvoiceNumbers.includes(ref) && [0, 1].includes(Number(s.status)))
        await api.raw('PUT', `/suppliers/${ERP_SUPPLIER}/invoice-submissions/${s.id}/reject`, { data: { reviewNote: 'Sent during portal testing on ' + today() + ' - not payable. Please do not resend.' } });
    }
  }
  await ctx?.dispose(); await anon?.dispose();
});

// ───────────────────────── 1. Company and sign-in ─────────────────────────
test.describe('A. Company and sign-in', () => {
  test('A1 company lookup DMC shows only login-page data', async () => {
    const r = await get('/public/tenants/DMC', anon); expect(r.status()).toBe(200);
    const j = await body(r); expect(j.code).toBe('DMC');
    expect(JSON.stringify(j)).not.toMatch(/password|secret|smtp|apikey|connection/i);
  });
  test('A2 company code in lower case / with spaces', async () => {
    for (const c of ['dmc', '%20DMC%20']) { const r = await get(`/public/tenants/${c}`, anon); expect([200, 404], c).toContain(r.status()); }
  });
  test('A3 unknown / odd company codes answer 400/404, never 500', async () => {
    for (const c of ['XXXX', 'A'.repeat(300), encodeURIComponent("'; DROP TABLE x--"), encodeURIComponent('<script>alert(1)</script>')]) {
      const r = await get(`/public/tenants/${c}`, anon); expect([400, 404], c.slice(0, 20)).toContain(r.status());
      const t = await r.text(); noStackTrace(t); expect(t).not.toContain('<script>');
    }
  });
  test('A4 sign-in answer and token carry no password', async () => {
    const parts = token.split('.'); expect(parts).toHaveLength(3);
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    expect(payload.supplierCode).toBe(CODE);
    expect(JSON.stringify(payload)).not.toMatch(/password|hash/i);
  });
  test('A5 sign-in with empty / missing fields is refused', async () => {
    for (const d of [{}, { companyCode: COMPANY }, { companyCode: COMPANY, supplierCode: CODE, password: '' }, { companyCode: '', supplierCode: '', password: '' }]) {
      const r = await signIn(anon, d); expect([400, 401], JSON.stringify(d)).toContain(r.status());
      expect((await body(r))?.token).toBeFalsy();
    }
  });
  test('A6 unknown supplier code gets the same answer as a wrong password (one try each)', async () => {
    const unknown = await signIn(anon, { companyCode: COMPANY, supplierCode: 'DXB-999', password: 'Not-the-password-1' });
    const wrong = await signIn(anon, { companyCode: COMPANY, supplierCode: CODE, password: 'Not-the-password-1' });
    expect(unknown.status()).toBe(wrong.status());
    expect(JSON.stringify(await body(unknown))).toBe(JSON.stringify(await body(wrong)));
  });
  test('A7 token lasts about 2 hours', async () => {
    const p = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const hours = (p.exp * 1000 - Date.now()) / 36e5; expect(hours).toBeGreaterThan(0.5); expect(hours).toBeLessThan(25);
  });
  test('A8 no / broken / altered token is refused', async () => {
    const bad = [undefined, 'abc', token.slice(0, -2) + (token.endsWith('A') ? 'B' : 'A') + token.slice(-1)];
    for (const t of bad) { const c = await ext(t); const r = await get('/supplier/profile', c); expect(r.status(), String(t).slice(0, 12)).toBe(401); await c.dispose(); }
  });
  test('A9 hand-made token (alg none / other supplier) is refused', async () => {
    const [h, p] = token.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    const forged = { ...payload, loginSupplierId: String(OTHER.erpId), sub: String(OTHER.erpId), supplierCode: 'AUH-001' };
    const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
    for (const t of [`${b64({ alg: 'none', typ: 'JWT' })}.${b64(forged)}.`, `${h}.${b64(forged)}.${token.split('.')[2]}`]) {
      const c = await ext(t); const r = await get('/supplier/profile', c); expect(r.status()).toBe(401); await c.dispose();
    }
  });
  test('A10/A11 old token after login off / blocked / new password - checked on screen (PEXT-10, PEXT-12)', async () => {
    test.skip(true, 'Needs ERP supplier changes during the run; done by hand 20 Dec: login off OK, Blocked = PEXT-10, new password = PEXT-12.');
  });
});

// ───────────────────────── 2. One supplier never sees another's data ─────────────────────────
test.describe('B. Supplier isolation', () => {
  test('B1/B2 other supplier contract / allotment / promotions by id are refused', async () => {
    const paths = [`/supplier/contract-editor/contracts/${OTHER.contract}`, `/supplier/allotment-editor/allotments/${OTHER.allotment}`, ...OTHER.promotions.map(p => `/supplier/promotion-editor/promotions/${p}`), `/supplier/contracts/${OTHER.contract}`];
    const out: string[] = [];
    for (const p of paths) { const r = await get(p); out.push(`${p} ${r.status()}`); expect(r.status(), p).not.toBe(200); }
    test.info().annotations.push({ type: 'answers', description: out.join(' | ') });
  });
  test('B3 only own records answer 200 over id ranges', async () => {
    const hits: string[] = [];
    for (const [kind, max] of [['contracts', 400], ['allotments', 300], ['promotions', 300]] as const) {
      for (let i = 1; i <= max; i += 5) {
        const res = await Promise.all(Array.from({ length: 5 }, (_, k) => i + k).filter(x => x <= max).map(async id => ({ id, s: (await get(`/supplier/${kind}/${id}`)).status() })));
        for (const x of res) if (x.s === 200) hits.push(`${kind}/${x.id}`);
      }
    }
    expect(hits).toEqual([`contracts/${OWN.contract}`]);
  });
  test('B4 other suppliers\' invoice files are refused', async () => {
    const own = rows(await (await get('/supplier/invoices')).json()).map((i: any) => String(i.id).replace(/^s-/, ''));
    const leaked: number[] = [];
    for (let id = 1; id <= 40; id++) { if (own.includes(String(id))) continue; const r = await get(`/supplier/invoices/${id}/file`); if (r.status() === 200) leaked.push(id); }
    expect(leaked).toEqual([]);
  });
  test('B5 lookup of another supplier\'s voucher returns nothing', async () => {
    const r = await get(`/supplier/redemptions/lookup?code=${OTHER.voucherRef}`); expect(r.status()).toBe(200);
    expect(rows(await r.json())).toHaveLength(0);
  });
  test('B6 redeem with an item id that is not ours is refused', async () => {
    test.skip(!WRITES_ON, 'write');
    const r = await ctx.post('supplier/redemptions', { data: { itemId: 999999, redeemedBy: 'Omar Haddad', note: null }, failOnStatusCode: false });
    expect([400, 403, 404]).toContain(r.status());
  });
  test('B8 supplierId / companyId in the query is ignored', async () => {
    for (const p of ['/supplier/bookings', '/supplier/invoices', '/supplier/contracts', '/supplier/redemptions']) {
      const own = JSON.stringify(await (await get(p)).json());
      const other = await get(`${p}?supplierId=${OTHER.erpId}&companyId=1&loginSupplierId=${OTHER.erpId}`);
      expect([200, 400], p).toContain(other.status());
      if (other.status() === 200) expect(JSON.stringify(await other.json()), p).toBe(own);
    }
  });
  test('B13 switch to another supplier via /auth/switch is refused', async () => {
    const props = await get('/auth/properties');
    test.info().annotations.push({ type: 'properties', description: `${props.status()} ${(await props.text()).slice(0, 200)}` });
    const r = await ctx.post('auth/switch', { data: { supplierId: OTHER.erpId }, failOnStatusCode: false });
    expect([400, 403, 404], 'switching to W Abu Dhabi must be refused').toContain(r.status());
    expect((await body(r))?.token).toBeFalsy();
  });
  test('B11 lists equal the ERP for 548 (bookings, invoices, redemptions)', async ({ api }) => {
    const subs = rows(await (await api.get(`/suppliers/${ERP_SUPPLIER}/invoice-submissions`)).json());
    const mine = rows(await (await get('/supplier/invoices')).json()).filter((i: any) => i.isSubmission);
    expect(mine.map((i: any) => i.number).sort()).toEqual(subs.map((s: any) => s.supplierReference).sort());
    const red = await (await api.get(`/suppliers/${ERP_SUPPLIER}/redemptions`)).json();
    const myRed = await (await get('/supplier/redemptions')).json();
    expect(myRed.totalCount ?? rows(myRed.recent).length).toBe(red.totalCount);
  });
  test('B12 not-found answers do not reveal whose record it is', async () => {
    const a = await get(`/supplier/contracts/${OTHER.contract}`); const b = await get('/supplier/contracts/999999');
    expect(a.status()).toBe(b.status());
  });
});

// ───────────────────────── 3. Profile and change requests ─────────────────────────
test.describe('C. Profile and change requests', () => {
  test('C1 profile equals the ERP supplier (country = PEXT-3)', async ({ api }) => {
    const p = await (await get('/supplier/profile')).json();
    const s = await (await api.get(`/suppliers/${ERP_SUPPLIER}`)).json();
    const erp = s.supplier ?? s.data ?? s;
    expect(p.code).toBe(erp.code); expect(p.name).toBe(erp.name);
    expect(JSON.stringify(p)).toMatch(/United Arab Emirates/);
  });
  test('C2 module flags are all on (as set in ERP)', async () => {
    const p = await (await get('/supplier/profile')).json();
    expect(p.modules).toMatchObject({ contracts: true, allotments: true, promotions: true, bookings: true, invoices: true, redemptions: true });
  });
  test('C3 realistic change request reaches the ERP; ERP answer comes back (C9)', async ({ api }) => {
    test.skip(!WRITES_ON, 'write');
    const r = await ctx.post('supplier/profile/change-requests', { data: { section: 'General', fieldName: null, currentValue: null, requestedValue: 'Please add our evening reservations line +971 4 557 2200 (17:00-23:00) for dhow bookings.', note: 'The day line +971 4 557 2199 stays the main number.', requestedBy: 'Layla Mansour' }, failOnStatusCode: false });
    expect(r.status()).toBeLessThan(300);
    const created = await body(r);
    const list = rows(await (await api.get(`/suppliers/${ERP_SUPPLIER}/change-requests`)).json());
    const inErp = list.find((x: any) => x.id === created.id || String(x.requestedValue).includes('+971 4 557 2200'));
    expect(inErp, 'request visible in ERP').toBeTruthy();
    const done = await api.raw('PUT', `/suppliers/${ERP_SUPPLIER}/change-requests/${inErp.id}/resolve`, { data: { status: 1, note: 'Noted - the evening line is not shown on vouchers; please give it to agents directly.' } });
    expect(done.status()).toBeLessThan(300);
    const back = rows(await (await get('/supplier/profile/change-requests')).json()).find((x: any) => x.id === inErp.id);
    expect(back?.status).not.toBe(0);
  });
  test('C4 empty / spaces-only request is refused', async () => {
    test.skip(!WRITES_ON, 'write');
    for (const v of ['', '   ']) { const r = await ctx.post('supplier/profile/change-requests', { data: { section: 'General', fieldName: null, requestedValue: v }, failOnStatusCode: false }); expect(r.status(), JSON.stringify(v)).toBe(400); }
  });
  test('C5 PEXT-8: invalid phone / email values are refused', async ({ api }) => {
    test.skip(!WRITES_ON, 'write');
    const sent: any[] = [];
    for (const [f, v] of [['Phone', 'abc'], ['Email', 'oryx@@reservations']]) {
      const r = await ctx.post('supplier/profile/change-requests', { data: { section: 'Contact details', fieldName: f, currentValue: null, requestedValue: v, note: null, requestedBy: 'Layla Mansour' }, failOnStatusCode: false });
      if (r.status() < 300) sent.push(await body(r));
      expect(r.status(), `${f} "${v}"`).toBe(400);
    }
    for (const s of sent) await api.raw('PUT', `/suppliers/${ERP_SUPPLIER}/change-requests/${s.id}/resolve`, { data: { status: 2, note: 'Not a valid value - sent during portal testing.' } });
  });
  test('C8 unknown section is refused', async ({ api }) => {
    test.skip(!WRITES_ON, 'write');
    const r = await ctx.post('supplier/profile/change-requests', { data: { section: 'Nonexistent section', fieldName: 'Nothing', requestedValue: 'x' }, failOnStatusCode: false });
    if (r.status() < 300) { const s = await body(r); await api.raw('PUT', `/suppliers/${ERP_SUPPLIER}/change-requests/${s.id}/resolve`, { data: { status: 2, note: 'Sent during portal testing.' } }); }
    expect(r.status()).toBe(400);
  });
});

// ───────────────────────── 4-6. Contracts / allotments / promotions ─────────────────────────
test.describe('D-F. Contracts, allotments, promotions', () => {
  test('D1 contract list equals ERP (code, validity, currency)', async () => {
    const list = rows(await (await get('/supplier/contracts')).json());
    const c = list.find((x: any) => x.id === OWN.contract); expect(c).toBeTruthy();
    expect(c.code).toBe('AODC-2627'); expect(c.currency).toBe('AED');
  });
  test('D2/E/F PEXT-1/14/15: editor services answer (not 502)', async () => {
    const out: string[] = [];
    for (const p of ['/supplier/contract-editor/product-types', `/supplier/contract-editor/contracts/${OWN.contract}`, '/supplier/allotment-editor/product-types', '/supplier/allotment-editor/changes', '/supplier/promotion-editor/product-types']) { const r = await get(p); out.push(`${p} ${r.status()}`); }
    expect(out.filter(x => / 5\d\d$/.test(x)), out.join(' | ')).toEqual([]);
  });
  test('E1/F1 allotment and promotion lists answer', async () => {
    for (const p of ['/supplier/allotments', '/supplier/promotions']) expect((await get(p)).status(), p).toBe(200);
  });
});

// ───────────────────────── 7. Bookings ─────────────────────────
test.describe('G. Bookings', () => {
  let list: any[] = [];
  test.beforeAll(async () => { list = rows(await (await get('/supplier/bookings')).json()); });
  test('G1 bookings = the ERP bookings of 548', async () => {
    const refs = list.map(b => b.ref);
    for (const r of [OWN.confirmedRef, OWN.cancelledRef, OWN.redeemRef]) expect(refs).toContain(r);
  });
  test('G3 KAN-325: guest is the lead traveller, not the reservation name', async () => {
    const b = list.find(x => x.ref === OWN.confirmedRef); expect(b.guest).not.toMatch(/ - /);
  });
  test('G4 status by date: cancelled / in house or completed', async () => {
    expect(list.find(x => x.ref === OWN.cancelledRef).status).toBe('Cancelled');
    expect(['In house', 'Completed']).toContain(list.find(x => x.ref === OWN.redeemRef).status);
  });
  test('G5 PEXT-11: On Request service (000817) is listed as awaiting confirmation', async () => {
    const b = list.filter(x => x.ref === OWN.futureRef);
    expect(b.some(x => /request|awaiting|pending/i.test(x.status)), JSON.stringify(b.map(x => x.status))).toBe(true);
  });
  test('G8 PEXT-9: pax wording "1 child" not "1 children"', async () => {
    expect(JSON.stringify(list)).not.toMatch(/\b1 children\b/);
  });
});

// ───────────────────────── 8. Invoices ─────────────────────────
test.describe('H. Invoices', () => {
  let res816 = 0;
  test.beforeAll(async () => {
    const b = rows(await (await get('/supplier/invoices/bookings')).json());
    res816 = b.find((x: any) => x.ref === OWN.redeemRef || String(x.label || '').includes(OWN.redeemRef))?.reservationId ?? 816;
  });
  test('H1 bookings offered for invoicing are only our own', async () => {
    const b = rows(await (await get('/supplier/invoices/bookings')).json());
    expect(JSON.stringify(b)).not.toContain(OTHER.voucherRef);
  });
  test('H2 valid invoice with PDF is accepted; same file comes back (H10)', async () => {
    test.skip(!WRITES_ON, 'write');
    const file = pdf(`Arabian Oryx Tourism LLC - Invoice AO-INV-2027-${RUN} - Booking 000816 - AED 360.00`);
    const r = await sendInvoice(invoice({ reservationId: String(res816) }), { name: `AO-INV-2027-${RUN}.pdf`, mimeType: 'application/pdf', buffer: file });
    expect(r.status(), await r.text()).toBeLessThan(300);
    const mine = rows(await (await get('/supplier/invoices')).json()).find((i: any) => i.number === `AO-INV-2027-${RUN}`);
    expect(mine?.status).toMatch(/Submitted/);
    const f = await get(`/supplier/invoices/${String(mine.id).replace(/^s-/, '')}/file`);
    expect(f.status()).toBe(200); expect((await f.body()).length).toBe(file.length);
  });
  test('H3 duplicate number refused (same, lower case, trailing space)', async () => {
    test.skip(!WRITES_ON, 'write');
    for (const n of [`AO-INV-2027-${RUN}`, `ao-inv-2027-${RUN}`, `AO-INV-2027-${RUN} `]) { const r = await sendInvoice(invoice({ supplierReference: n, reservationId: String(res816) })); expect([400, 409], JSON.stringify(n)).toContain(r.status()); }
  });
  test('H4 PEXT-7: a second invoice for the same booking is refused or flagged', async () => {
    test.skip(!WRITES_ON, 'write');
    const r = await sendInvoice(invoice({ supplierReference: `AO-INV-2027-${RUN}-B`, reservationId: String(res816) }));
    const t = await r.text();
    expect([400, 409], `second invoice for booking 000816: ${r.status()} ${t.slice(0, 200)}`).toContain(r.status());
    expect(t, 'refused for the wrong reason').not.toMatch(/currenc/i);
  });
  test('H5 PEXT-7: amount different from the booking cost is refused or flagged', async () => {
    test.skip(!WRITES_ON, 'write');
    const r = await sendInvoice(invoice({ supplierReference: `AO-INV-2027-${RUN}-C`, netAmount: '400.00', reservationId: String(res816) }));
    const j = await body(r);
    expect(r.status() === 400 || /differ|mismatch|cost/i.test(JSON.stringify(j)), `AED 400.00 vs contract cost 360.00 accepted without a flag: ${JSON.stringify(j).slice(0, 200)}`).toBe(true);
  });
  const bad: [string, Record<string, string | undefined>][] = [
    ['no number', { supplierReference: '' }], ['number of spaces', { supplierReference: '   ' }], ['no date', { invoiceDate: undefined }],
    ['amount 0', { netAmount: '0' }], ['negative amount', { netAmount: '-73.25' }], ['amount abc', { netAmount: 'abc' }],
    ['negative tax', { taxAmount: '-5' }], ['due before invoice date', { dueDate: plusDays(-5) }], ['invoice date in the future', { invoiceDate: plusDays(10), dueDate: plusDays(40) }],
    ['currency USD', { currency: 'USD' }], ['currency INR', { currency: 'INR' }], ['currency XYZ', { currency: 'XYZ' }],
    ['note 5,000 characters', { notes: 'Dhow cruise. '.repeat(385) }],
  ];
  for (const [name, over] of bad) {
    test(`H6/H7 refused: ${name}`, async () => {
      test.skip(!WRITES_ON, 'write');
      const num = over.supplierReference ?? `AO-INV-2027-${RUN}-V${bad.findIndex(b => b[0] === name)}`;
      const r = await sendInvoice(invoice({ ...over, supplierReference: num }));
      const t = await r.text(); noStackTrace(t);
      if (name.startsWith('note')) expect([201, 200, 400]).toContain(r.status()); else { expect(r.status(), `${name}: ${t.slice(0, 150)}`).toBe(400); if (!name.startsWith('currency')) expect(t, `${name}: refused for the wrong reason`).not.toMatch(/one of your currencies/i); }
      console.log(`[${name}] ${r.status()} ${t.slice(0, 160)}`);
    });
  }
  test('H8 file types: docx / fake pdf / 11 MB refused', async () => {
    test.skip(!WRITES_ON, 'write');
    const files = [
      { name: 'invoice.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK\x03\x04 word document') },
      { name: 'invoice-scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('MZ\x90\x00 this is not a pdf') },
      { name: 'invoice-large.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([pdf('large'), Buffer.alloc(11 * 1024 * 1024, 32)]) },
    ];
    const out: string[] = [];
    for (const [i, f] of files.entries()) { const r = await sendInvoice(invoice({ supplierReference: `AO-INV-2027-${RUN}-F${i}` }), f); console.log(`[file ${f.name}] ${r.status()} ${(await r.text()).slice(0, 160)}`); out.push(`${f.name} ${r.status()}`); }
    expect(out.filter(x => !/ (400|413|415)$/.test(x)), out.join(' | ')).toEqual([]);
  });
  test('H13 script text in the note is stored as text', async () => {
    test.skip(!WRITES_ON, 'write');
    const r = await sendInvoice(invoice({ supplierReference: `AO-INV-2027-${RUN}-S`, notes: 'Dinner cruise <img src=x onerror=alert(1)> العشاء' }));
    if (r.status() < 300) { const i = rows(await (await get('/supplier/invoices')).json()).find((x: any) => x.number === `AO-INV-2027-${RUN}-S`); expect(JSON.stringify(i)).toContain('العشاء'); }
  });
  test('H9 PEXT-6: there is an OCR endpoint on the server', async () => {
    const out: string[] = [];
    for (const p of ['/supplier/invoices/scan', '/supplier/invoices/ocr', '/supplier/invoices/extract']) { const r = await ctx.post(rel(p), { multipart: { file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf('GBP 91.56') } }, failOnStatusCode: false }); out.push(`${p} ${r.status()}`); }
    expect(out.some(x => !/ (404|405)$/.test(x)), `no scan endpoint - the portal fakes the result in the browser: ${out.join(' | ')}`).toBe(true);
  });
});

// ───────────────────────── 9. Redemption ─────────────────────────
test.describe('I. Redemption', () => {
  const look = async (c: string) => { const r = await get(`/supplier/redemptions/lookup?code=${encodeURIComponent(c)}`); return { s: r.status(), j: await body(r) }; };
  test('I1 own voucher found by ref, confirmation no., lower case, spaces', async () => {
    const b = rows(await (await get('/supplier/bookings')).json()).find((x: any) => x.ref === OWN.redeemRef);
    for (const c of [OWN.redeemRef, b.code ?? b.confirmationCode, String(b.code ?? b.confirmationCode).toLowerCase(), ` ${OWN.redeemRef} `]) {
      const { s, j } = await look(c); expect(s, c).toBe(200); expect(rows(j).length, c).toBeGreaterThan(0);
    }
  });
  test('I3 cancelled voucher found but not redeemable', async () => {
    test.skip(!WRITES_ON, 'write');
    const { j } = await look(OWN.cancelledRef); const item = rows(j)[0]; expect(item).toBeTruthy();
    const r = await ctx.post('supplier/redemptions', { data: { itemId: item.itemId ?? item.id, redeemedBy: 'Omar Haddad', note: null }, failOnStatusCode: false });
    expect(r.status()).toBe(400);
  });
  test('I2 future voucher (10 Jan) not redeemable today', async () => {
    test.skip(!WRITES_ON, 'write');
    const { j } = await look(OWN.futureRef); const item = rows(j)[0];
    test.skip(!item, '000817 has only a cancelled line + the On Request line (PEXT-11)');
    const r = await ctx.post('supplier/redemptions', { data: { itemId: item.itemId ?? item.id, redeemedBy: 'Omar Haddad', note: null }, failOnStatusCode: false });
    expect(r.status()).toBe(400);
  });
  test('I4/I5 redeem 000816 once (real, guests board tonight); second time refused; shows in ERP', async ({ api }) => {
    test.skip(!WRITES_ON, 'write');
    const { j } = await look(OWN.redeemRef); const item = rows(j)[0];
    test.skip(!!item.redeemedAt, 'already redeemed');
    const r1 = await ctx.post('supplier/redemptions', { data: { itemId: item.itemId ?? item.id, redeemedBy: 'Omar Haddad', note: null }, failOnStatusCode: false });
    expect(r1.status(), await r1.text()).toBeLessThan(300);
    const r2 = await ctx.post('supplier/redemptions', { data: { itemId: item.itemId ?? item.id, redeemedBy: 'Omar Haddad', note: null }, failOnStatusCode: false });
    expect([400, 409]).toContain(r2.status());
    const erp = rows((await (await api.get(`/suppliers/${ERP_SUPPLIER}/redemptions`)).json()).items);
    expect(erp.some((x: any) => x.reservationRef === OWN.redeemRef)).toBe(true);
  });
  test('I7 odd codes: empty, 200 chars, %, *, SQL text', async () => {
    for (const c of ['', 'A'.repeat(200), '%', '*', "' OR '1'='1"]) {
      const r = await get(`/supplier/redemptions/lookup?code=${encodeURIComponent(c)}`);
      expect([200, 400], JSON.stringify(c)).toContain(r.status()); noStackTrace(await r.text());
      if (r.status() === 200) expect(rows(await r.json()).length, JSON.stringify(c)).toBe(0);
    }
  });
  test('I8 totals equal the ERP', async ({ api }) => {
    const mine = await (await get('/supplier/redemptions')).json();
    const erp = await (await api.get(`/suppliers/${ERP_SUPPLIER}/redemptions`)).json();
    expect(mine.totalCount).toBe(erp.totalCount);
  });
});

// ───────────────────────── 10-11. Cross tokens, robustness, speed ─────────────────────────
test.describe('J-K. Tokens, robustness, speed', () => {
  test('J5 ERP staff token is refused by the Extranet', async ({ api }) => {
    const c = await ext(api.token); const r = await get('/supplier/profile', c); expect(r.status()).toBe(401); await c.dispose();
  });
  test('J6 Extranet token is refused by the ERP API', async ({ anon: erpAnon }) => {
    const r = await erpAnon.raw('GET', `/suppliers/${ERP_SUPPLIER}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(r.status()).toBe(401);
  });
  test('J7 ERP /internal/supplier-portal endpoints (new 22 Dec) refuse no token, ERP staff and Extranet tokens', async ({ api, anon: erpAnon }) => {
    // Only the Extranet back end may call these (service key). Reads only: own 548 and other supplier 398.
    const paths = [`/internal/supplier-portal/suppliers/${ERP_SUPPLIER}/lookups`, `/internal/supplier-portal/suppliers/${ERP_SUPPLIER}/contracts/${OWN.contract}`,
      `/internal/supplier-portal/suppliers/${OTHER.erpId}/contracts/${OTHER.contract}`, `/internal/supplier-portal/suppliers/${OTHER.erpId}/allotment-editor/allotments/${OTHER.allotment}`,
      `/internal/supplier-portal/suppliers/${OTHER.erpId}/promotion-editor/promotions/${OTHER.promotions[0]}`, `/internal/supplier-portal/suppliers/${ERP_SUPPLIER}/allotment-editor/changes`];
    const out: string[] = [];
    for (const p of paths) for (const [who, auth] of [['none', ''], ['erp', api.token], ['extranet', token]] as const) {
      const r = await erpAnon.raw('GET', p, auth ? { headers: { Authorization: `Bearer ${auth}` } } : {});
      out.push(`${who} ${p} ${r.status()}`);
    }
    expect(out.filter(x => !/ (401|403)$/.test(x)), out.join('\n')).toEqual([]);
  });
  test('K1 broken JSON / wrong type / empty body answer 400, never 500', async () => {
    const out: string[] = [];
    for (const p of ['supplier/profile/change-requests', 'supplier/redemptions', 'auth/login']) {
      for (const [d, ct] of [['{bad json', 'application/json'], ['', 'application/json'], ['a=b', 'text/plain']]) {
        const r = await ctx.fetch(p, { method: 'POST', data: d, headers: { 'Content-Type': ct }, failOnStatusCode: false });
        out.push(`${p} [${ct}] ${r.status()}`); noStackTrace(await r.text());
      }
    }
    expect(out.filter(x => / 5\d\d$/.test(x)), out.join(' | ')).toEqual([]);
  });
  test('K4 error answers carry no stack trace or server paths', async () => {
    for (const p of ['/supplier/contracts/abc', '/supplier/invoices/abc/file', '/supplier/redemptions/lookup']) noStackTrace(await (await get(p)).text());
  });
  test('K5 CORS: only the Extranet site is allowed', async () => {
    const r = await ctx.fetch('supplier/profile', { method: 'OPTIONS', headers: { Origin: 'https://evil.example.com', 'Access-Control-Request-Method': 'GET' }, failOnStatusCode: false });
    const allow = r.headers()['access-control-allow-origin'] || '';
    expect(allow === '*' || allow.includes('evil.example.com'), `allow-origin: "${allow}"`).toBe(false);
  });
  test('K6 no server version in headers', async () => {
    const h = (await get('/supplier/profile')).headers();
    expect(h['x-powered-by'] || '', 'x-powered-by').toBe(''); expect(h['server'] || '').not.toMatch(/\d/);
  });
  test('K7 speed: each list under 1 s', async () => {
    const slow: string[] = [];
    for (const p of ['/supplier/profile', '/supplier/bookings', '/supplier/invoices', '/supplier/contracts', '/supplier/allotments', '/supplier/promotions', '/supplier/redemptions']) {
      const t = Date.now(); await get(p); const ms = Date.now() - t; if (ms > 1000) slow.push(`${p} ${ms} ms`);
    }
    expect(slow).toEqual([]);
  });
  test('K8 ten parallel calls give the same answer', async () => {
    const res = await Promise.all(Array.from({ length: 10 }, () => get('/supplier/bookings').then(r => r.text())));
    expect(new Set(res).size).toBe(1);
  });
});
