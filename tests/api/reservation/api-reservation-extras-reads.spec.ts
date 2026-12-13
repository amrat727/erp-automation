import { test, expect, rows } from '../_helpers/api-fixtures';

/*
 * Reservation API - READ-ONLY checks on the company's existing reservations (safe for DMC, which has real data).
 * Only GET calls: no quote, reservation, line, traveller, receipt, document render, payment link or e-mail is made.
 * The write checks stay in api-reservation-extras.spec.ts, which needs a test company (it makes QA records and posts receipts).
 */
const U = 999999999;
const isRefused = (s: number) => s >= 400 && s < 500;
const note = (d: string) => test.info().annotations.push({ type: 'note', description: d });
const json = async (r: any) => { try { return await r.json(); } catch { return null; } };

let real: any[] = [];
test.beforeAll(async ({ api }) => {
  real = rows(await (await api.get('/reservations?Page=1&PageSize=50')).json()).slice(0, 6);
});

test.describe('Reservation reads: existing reservations (GET only)', () => {
  test('there are reservations to read', async () => {
    expect(real.length, 'no reservation found - nothing to check').toBeGreaterThan(0);
    note('checked: ' + real.map(r => r.ref ?? r.id).join(', '));
  });

  test('detail, itinerary, transactions and statement answer 200 for every reservation', async ({ api }) => {
    const bad: string[] = [];
    for (const r of real) for (const p of ['', '/itinerary', '/transactions', '/statement']) {
      const s = (await api.get(`/reservations/${r.id}${p}`)).status(); if (s !== 200) bad.push(`GET /reservations/${r.id}${p} -> ${s}`);
    }
    expect(bad).toEqual([]);
  });

  test('transactions: known type 1-4, and every voided one has a reason', async ({ api }) => {
    const bad: string[] = [];
    for (const r of real) for (const t of (await json(await api.get(`/reservations/${r.id}/transactions`))) || []) {
      if (![1, 2, 3, 4].includes(t.type)) bad.push(`${r.id}/${t.id}: type ${t.type}`);
      if (t.isVoided && !String(t.voidReason ?? '').trim()) bad.push(`${r.id}/${t.id}: voided without a reason`);
    }
    expect(bad).toEqual([]);
  });

  test('documents list: every type has key / label / available, and an unavailable type gives its reason', async ({ api }) => {
    const bad: string[] = [];
    for (const r of real) {
      const d = await (await api.get(`/reservations/${r.id}/documents`)).json();
      if (d.reservationId !== r.id) bad.push(`${r.id}: reservationId ${d.reservationId}`);
      const keys = d.types.map((t: any) => t.key);
      for (const k of ['itinerary', 'confirmation', 'statement', 'invoice-agent', 'receipt', 'voucher']) if (!keys.includes(k)) bad.push(`${r.id}: no ${k}`);
      for (const t of d.types) { if (typeof t.available !== 'boolean') bad.push(`${r.id} ${t.key}: available not true/false`); if (!t.available && !t.reason) bad.push(`${r.id} ${t.key}: unavailable without a reason`); }
    }
    expect(bad).toEqual([]);
  });

  test('e-mail log: a list for every reservation (read only)', async ({ api }) => {
    for (const r of real) { const x = await api.get(`/reservations/${r.id}/documents/emails`); expect(x.status(), String(r.id)).toBe(200); expect(Array.isArray(await x.json())).toBe(true); }
  });

  test('payment link (GET only): amount is a number, never negative, and online payment is true/false', async ({ api }) => {
    const bad: string[] = [];
    for (const r of real) {
      const res = await api.get(`/reservations/${r.id}/payment-link`); const p = await json(res);
      if (res.status() !== 200) { bad.push(`${r.id}: HTTP ${res.status()}`); continue; }
      if (Number.isNaN(Number(p.amount)) || Number(p.amount) < 0) bad.push(`${r.id}: amount ${p.amount}`);
      if (typeof p.onlinePaymentAllowed !== 'boolean') bad.push(`${r.id}: onlinePaymentAllowed ${p.onlinePaymentAllowed}`);
      if (!p.currency) bad.push(`${r.id}: no currency`);
    }
    expect(bad).toEqual([]);
  });
});

test.describe('Reservation reads: amendments (GET only)', () => {
  test('list: shape, take is respected, odd take / status values never 500', async ({ api }) => {
    const l = await api.get('/reservation-amendments?take=5'); expect(l.status()).toBe(200);
    const list = await l.json(); expect(Array.isArray(list)).toBe(true);
    if (list[0]) for (const k of ['id', 'reference', 'reservationId', 'status', 'changes', 'canQuote', 'canReject', 'canComplete']) expect(list[0], k).toHaveProperty(k);
    expect(list.length).toBeLessThanOrEqual(5);
    for (const q of ['take=-1', 'take=0', 'take=1000000', 'status=Banana', 'reservationId=abc', 'reservationId=-1']) expect((await api.get(`/reservation-amendments?${q}`)).status(), q).toBeLessThan(500);
  });
  test('an existing amendment can be read and a closed one allows nothing', async ({ api }) => {
    const list = await (await api.get('/reservation-amendments?take=10')).json(); test.skip(!list.length, 'no amendment in this company');
    const bad: string[] = [];
    for (const a of list) {
      const d = await (await api.get(`/reservation-amendments/${a.id}`)).json();
      if (d.id !== a.id) bad.push(`${a.id}: detail id ${d.id}`);
      if (['Completed', 'Rejected', 'Declined', 'Cancelled'].includes(d.status) && (d.canQuote || d.canReject || d.canComplete)) bad.push(`${a.reference} (${d.status}) still allows quote/reject/complete`);
    }
    expect(bad).toEqual([]);
  });
});

test.describe('Reservation reads: unknown ids and no token', () => {
  test('unknown reservation / amendment ids: 404 on every GET', async ({ api }) => {
    const bad: string[] = [];
    for (const p of [`/reservations/${U}`, `/reservations/${U}/transactions`, `/reservations/${U}/statement`, `/reservations/${U}/documents`, `/reservations/${U}/documents/emails`, `/reservations/${U}/payment-link`, `/reservation-amendments/${U}`]) {
      const s = (await api.get(p)).status(); if (s !== 404) bad.push(`GET ${p} -> ${s}`);
    }
    expect(bad).toEqual([]);
  });
  test('odd ids never give a 500', async ({ api }) => {
    const bad: string[] = [];
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) { const s = (await api.get(`/reservations/${b}/statement`)).status(); if (!isRefused(s)) bad.push(`statement of ${b} -> ${s}`); }
    expect(bad).toEqual([]);
  });
  test('no token: every reservation GET is 401', async ({ anon }) => {
    const r = real[0]?.id ?? 1; const bad: string[] = [];
    for (const p of [`/reservations/${r}`, `/reservations/${r}/transactions`, `/reservations/${r}/statement`, `/reservations/${r}/documents`, `/reservations/${r}/documents/emails`, `/reservations/${r}/payment-link`, '/reservation-amendments']) {
      const s = (await anon.get(p)).status(); if (s !== 401) bad.push(`GET ${p} -> ${s}`);
    }
    expect(bad).toEqual([]);
  });
});
