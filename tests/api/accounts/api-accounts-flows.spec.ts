import fs from 'fs';
import path from 'path';
import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Accounts POSTING flows (8 Dec 2026). Accounting IS set up on the Sandbox company (base AED; 1100 receivable, 1200 bank, 2100 payable, 4100 revenue, 5100 cost).
 * api-accounts.spec.ts covers the masters and invalid posting input; this file covers the positive postings, every one NET ZERO:
 *  - every valid journal is reversed in the SAME test (try/finally); every invoice is cancelled in the same test;
 *  - every journal / invoice / recurring journal / QA account created is written to a state file, and the afterAll of EVERY worker
 *    reverses / cancels / switches off whatever is still open, then posts one opposite "QA Auto API compensation" journal if the net of
 *    our journals on any account is not zero (e.g. when a reversal of a reversal was wrongly accepted);
 *  - the last test checks that the journal count and the 1200 / 4100 balances moved ONLY by our own (net zero) journals.
 * NEVER called here: year-end, period close / reopen / generate, revaluation POST, recurring post-due, PUT /accounts/settings, valid refund-payout / reconciliation writes.
 * JV-2026-00159 (year-end close 2026, kept by the owner) is never touched.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const RUN = Array.from({ length: 6 }, () => 'KLMNPQRSTV'[Math.floor(Math.random() * 10)]).join('');
const NAR = (t: string) => `QA Auto API journal ${t} ${RUN}`;
const TODAY = '2026-12-08';
const ACC = { ar: 1, bank: 2, ap: 3, re: 4, rev: 5, cost: 6 };
const AED = 161, USD = 160;
const QA_AGENT = 30;       // "QA Auto Agent E2E SQTKSM" (Blocked QA agent)
const QA_SUPPLIER = 51;    // "QA Auto Supplier MLRQMR edited" (Blocked, never approved QA supplier)
const REAL_RES = 332;      // QA reservation with an invoice + receipts (read-only)
const PARTY_AGENT = 571;   // its QA agent (read-only)
const r2 = (n: number) => Math.round(n * 100) / 100;
const idOf = (j: any): number | undefined => typeof j === 'number' ? j : (j?.header?.id ?? j?.id ?? undefined);
const parse = (t: string) => { try { return JSON.parse(t); } catch { return undefined; } };

// ------------------------------------------------------------------ state file (survives worker restarts after a failed test)
const STATE = path.join(process.cwd(), 'reports', 'API', 'rt8dec', 'acctflows-state.json');
type State = { base?: any; journals: number[]; comp: number[]; agentInv: number[]; supplierInv: number[]; recurring: { id: number; body: any }[]; accounts: number[] };
const load = (): State => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return { journals: [], comp: [], agentInv: [], supplierInv: [], recurring: [], accounts: [] }; } };
const save = (s: State) => fs.writeFileSync(STATE, JSON.stringify(s, null, 1));
const track = (k: 'journals' | 'comp' | 'agentInv' | 'supplierInv' | 'accounts', id: number) => { const s = load(); s[k] = s[k] || []; if (!s[k].includes(id)) s[k].push(id); save(s); };

// ------------------------------------------------------------------ journal helpers
const line = (accountId: number, debit: number, credit: number, over: object = {}) => ({ accountId, debit, credit, description: 'QA Auto API', ...over });
const jBody = (t: string, over: object = {}) => ({ entryDate: TODAY, narration: NAR(t), reference: 'QA-API-' + RUN, lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 1)], ...over });

async function postJ(api: any, body: any) {
  const r = await api.raw('POST', '/accounts/journals', { data: body }); const text = await r.text(); const j = parse(text); const id = r.status() < 300 ? idOf(j) : undefined;
  if (id) track('journals', id);
  return { status: r.status(), text, j, id };
}
async function reverseJ(api: any, id: number, data: any) {
  const r = await api.raw('POST', `/accounts/journals/${id}/reverse`, { data }); const text = await r.text(); const j = parse(text); const rid = r.status() < 300 ? idOf(j) : undefined;
  if (rid) track('journals', rid);
  return { status: r.status(), text, j, id: rid };
}
const getJ = async (api: any, id: number) => (await (await api.get(`/accounts/journals/${id}`)).json());
/** reverse a journal of ours if it is a normal posted journal that is not reversed yet (reversals themselves are left alone) */
async function ensureReversed(api: any, id: number) {
  const j = await getJ(api, id).catch(() => undefined); const h = j?.header; if (!h) return;
  if (h.status === 1 && !h.reversedById && !h.reversalOfId) await reverseJ(api, id, { date: h.entryDate, reason: 'QA Auto API cleanup' });
}
/** an invalid journal must be refused; if the ERP still created it, reverse it at once */
async function refusedJ(api: any, body: any) { const p = await postJ(api, body); if (p.id) await ensureReversed(api, p.id); return p; }
/** net base effect of our journals per account */
async function netOf(api: any, ids: number[]) {
  const net: Record<number, number> = {};
  for (const id of ids) { const j = await getJ(api, id).catch(() => undefined); for (const l of j?.lines || []) net[l.accountId] = r2((net[l.accountId] || 0) + l.baseDebit - l.baseCredit); }
  return net;
}

// ------------------------------------------------------------------ safety net, every worker
test.afterAll(async ({ api }) => {
  const s = load();
  for (const id of s.agentInv) { const r = await api.get(`/accounts/agent-invoices/${id}`); if (r.status() === 200 && (await r.json()).status !== 2) await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cleanup' } }); }
  for (const id of s.supplierInv) { const r = await api.get(`/accounts/supplier-invoices/${id}`); if (r.status() === 200 && (await r.json()).status !== 2) await api.raw('POST', `/accounts/supplier-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cleanup' } }); }
  for (const { id, body } of s.recurring) await api.raw('PUT', `/accounts/recurring-journals/${id}`, { data: { ...body, isActive: false } });
  for (const id of s.accounts) await api.raw('DELETE', `/accounts/chartofaccounts/${id}`);
  for (const id of [...load().journals]) await ensureReversed(api, id);
  await compensate(api);
});
/** last resort: a double reversal (or any other leak) leaves a net effect -> one opposite journal, kept in its own list (never auto-reversed) */
async function compensate(api: any) {
  const net = await netOf(api, [...load().journals, ...(load().comp || [])]);
  const lines = Object.entries(net).filter(([, v]) => Math.abs(v) >= 0.01).map(([a, v]) => line(Number(a), v < 0 ? -v : 0, v > 0 ? v : 0));
  if (lines.length < 2) return undefined;
  const r = await api.raw('POST', '/accounts/journals', { data: { entryDate: TODAY, narration: NAR('compensation (net-zero safety net)'), reference: 'QA-API-' + RUN, lines } });
  const id = idOf(parse(await r.text())); if (r.status() < 300 && id) track('comp', id);
  return id;
}

// ------------------------------------------------------------------ helpers for the reports
const TB_RANGE = 'from=2026-01-01&to=2027-12-31';
const tb = async (api: any, q = TB_RANGE) => (await (await api.get(`/accounts/reports/trial-balance?${q}`)).json());
const ledger = async (api: any, acc: number, q = TB_RANGE) => (await (await api.get(`/accounts/reports/ledger?accountId=${acc}&${q}`)).json());
const jCount = async (api: any) => (await (await api.get('/accounts/journals?page=1&pageSize=1')).json());

// ================================================================== 0. baseline
test.describe('Accounts flows: baseline (read-only)', () => {
  test('record the journal count and the 1200 / 4100 balances before any posting', async ({ api }) => {
    const c = await jCount(api); const l1 = await ledger(api, ACC.bank); const l2 = await ledger(api, ACC.rev);
    expect(c.totalCount).toBeGreaterThanOrEqual(159);
    const maxId = Math.max(...rows(await (await api.get('/accounts/journals?page=1&pageSize=200')).json()).map((x: any) => x.id));
    save({ base: { count: c.totalCount, maxId, bank: l1.closingBalance, rev: l2.closingBalance, at: new Date().toISOString() }, journals: [], comp: [], agentInv: [], supplierInv: [], recurring: [], accounts: [] });
    test.info().annotations.push({ type: 'baseline', description: JSON.stringify(load().base) });
  });
  test('no token -> 401 on journal list, post, reverse, reports', async ({ anon }) => {
    for (const [m, p] of [['GET', '/accounts/journals'], ['POST', '/accounts/journals'], ['POST', '/accounts/journals/1/reverse'], ['GET', '/accounts/reports/trial-balance'], ['GET', '/accounts/reports/ledger?accountId=2'], ['POST', '/accounts/recurring-journals'], ['POST', '/accounts/agent-invoices']])
      expect((await anon.raw(m, p, { data: m === 'POST' ? jBody('anon') : undefined })).status(), `${m} ${p}`).toBe(401);
  });
});

// ================================================================== 1. manual journal: post, read back, list, reports, edit refused, reverse
test.describe.serial('Accounts flows: manual journal Dr 1200 / Cr 4100 1.00 AED, posted and reversed', () => {
  let id: number, number: string, revId: number; const nar = NAR('main ' + Math.random().toString(36).slice(2, 6));
  test.afterAll(async ({ api }) => { if (id) await ensureReversed(api, id); });

  test('post a balanced journal: number JV-2026-..., lines, base totals, period, source manual, status posted', async ({ api }) => {
    const p = await postJ(api, jBody('', { narration: nar }));
    expect(p.status, p.text.slice(0, 300)).toBe(200); id = p.id!; expect(id).toBeGreaterThan(159);
    const h = p.j.header; number = h.number;
    expect(h.number).toMatch(/^JV-2026-\d{5}$/);
    expect(h).toMatchObject({ entryDate: TODAY, narration: nar, reference: 'QA-API-' + RUN, baseTotal: 1, status: 1, source: 1, reversalOfId: null, reversedById: null });
    expect(p.j.periodName).toBe('December 2026');
    expect(p.j.lines.map((l: any) => [l.lineNo, l.accountCode, l.currencyCode, l.debit, l.credit, l.baseDebit, l.baseCredit, l.exchangeRate]))
      .toEqual([[1, '1200', 'AED', 1, 0, 1, 0, 1], [2, '4100', 'AED', 0, 1, 0, 1, 1]]);
  });
  test('read back by id gives the same journal', async ({ api }) => {
    const j = await getJ(api, id);
    expect(j.header).toMatchObject({ id, number, narration: nar, baseTotal: 1, status: 1 });
    expect(j.lines.length).toBe(2);
    expect(j.lines.reduce((s: number, l: any) => s + l.baseDebit, 0)).toBe(j.lines.reduce((s: number, l: any) => s + l.baseCredit, 0));
  });
  test('it is in the journal list and every filter that matches finds it; filters that do not match leave it out', async ({ api }) => {
    const has = async (q: string) => rows(await (await api.get(`/accounts/journals?page=1&pageSize=50&${q}`)).json()).some((x: any) => x.id === id);
    const hit = [`search=${encodeURIComponent(nar)}`, `number=${number}`, `narration=${encodeURIComponent(nar)}`, `reference=QA-API-${RUN}`, `from=${TODAY}&to=${TODAY}&search=${encodeURIComponent(nar)}`, `source=1&search=${encodeURIComponent(nar)}`, `status=1&search=${encodeURIComponent(nar)}`, `ledger=1&search=${encodeURIComponent(nar)}`];
    const miss = [`from=2027-01-01&to=2027-01-31&search=${encodeURIComponent(nar)}`, `source=7&search=${encodeURIComponent(nar)}`, `status=2&search=${encodeURIComponent(nar)}`, `ledger=2&search=${encodeURIComponent(nar)}`, `number=JV-1999-00001`];
    const bad: string[] = [];
    for (const q of hit) if (!(await has(q))) bad.push('not found with ' + q);
    for (const q of miss) if (await has(q)) bad.push('found with ' + q);
    expect(bad).toEqual([]);
  });
  test('ledger of 1200 shows the line; running balance and closing add up; trial balance still balances', async ({ api }) => {
    const l = await ledger(api, ACC.bank, `from=${TODAY}&to=${TODAY}`);
    const mine = l.lines.filter((x: any) => x.journalEntryId === id);
    expect(mine.map((x: any) => [x.baseDebit, x.baseCredit, x.journalNumber])).toEqual([[1, 0, number]]);
    const sum = l.lines.reduce((s: number, x: any) => s + x.baseDebit - x.baseCredit, 0);
    expect(r2(l.openingBalance + sum)).toBe(r2(l.closingBalance));
    if (l.lines.length) expect(r2(l.lines[l.lines.length - 1].runningBalance)).toBe(r2(l.closingBalance));
    const t = await tb(api); expect(r2(t.totalDebit)).toBe(r2(t.totalCredit));
  });
  test('edit or delete of a posted journal is refused (no PUT / DELETE), the journal is unchanged', async ({ api }) => {
    const put = await api.raw('PUT', `/accounts/journals/${id}`, { data: jBody('edited', { narration: 'edited' }) });
    const del = await api.raw('DELETE', `/accounts/journals/${id}`);
    expect(isRefused(put.status()), 'PUT ' + put.status()).toBe(true); expect(isRefused(del.status()), 'DELETE ' + del.status()).toBe(true);
    expect((await getJ(api, id)).header).toMatchObject({ narration: nar, status: 1 });
  });
  test('reverse: a new journal with opposite lines, linked both ways (reversalOfId / reversedById), original marked reversed', async ({ api }) => {
    const rv = await reverseJ(api, id, { date: TODAY, reason: 'QA Auto API reverse' });
    expect(rv.status, rv.text.slice(0, 300)).toBe(200); revId = rv.id!;
    expect(rv.j.header).toMatchObject({ reversalOfId: id, source: 7, status: 1, baseTotal: 1, entryDate: TODAY });
    expect(rv.j.header.narration).toContain(`Reversal of ${number}`);
    expect(rv.j.lines.map((l: any) => [l.accountCode, l.baseDebit, l.baseCredit])).toEqual([['1200', 0, 1], ['4100', 1, 0]]);
    expect((await getJ(api, id)).header).toMatchObject({ status: 2, reversedById: revId });
  });
  test('reverse twice is refused (ALREADY_REVERSED), nothing new created', async ({ api }) => {
    const before = (await jCount(api)).totalCount;
    const rv = await reverseJ(api, id, { date: TODAY, reason: 'QA Auto API twice' });
    expect(rv.status, rv.text).toBe(400); expect(rv.text).toContain('ALREADY_REVERSED');
    expect((await jCount(api)).totalCount).toBe(before);
  });
  test('after the reversal our two journals net to zero on 1200 and 4100', async ({ api }) => {
    const net = await netOf(api, [id, revId]);
    expect(net[ACC.bank]).toBe(0); expect(net[ACC.rev]).toBe(0);
    const l = await ledger(api, ACC.bank, `from=${TODAY}&to=${TODAY}`);
    expect(r2(l.lines.filter((x: any) => [id, revId].includes(x.journalEntryId)).reduce((s: number, x: any) => s + x.baseDebit - x.baseCredit, 0))).toBe(0);
  });
});

// ================================================================== 2. dates, closed year, reversal rules (each test posts AND reverses)
test.describe('Accounts flows: dates, closed year and reversal rules', () => {
  test('BUG PAPI-152 (rule 8 Dec: closed year blocked): a journal dated in closed 2026 (year-end JV-2026-00159) is refused - reversed at once if accepted', async ({ api }) => {
    const ye = await (await api.get('/accounts/year-end/2026')).json();
    expect(ye.closedByJournalNumber).toBe('JV-2026-00159');
    const p = await postJ(api, jBody('closed year 2026'));
    try {
      const periods = await (await api.get('/accounts/periods?year=2026')).json();
      test.info().annotations.push({ type: 'BUG', description: `POST journal dated ${TODAY} after year-end 2026 (JV-159): HTTP ${p.status} ${p.text.slice(0, 120)}; 2026 periods generalClosed: ${periods.filter((x: any) => x.generalClosed).length}/12` });
      expect(isRefused(p.status), 'posting into a closed year must be refused').toBe(true);
      if (p.id) {
        const after = await (await api.get('/accounts/year-end/2026')).json();
        test.info().annotations.push({ type: 'note', description: `year-end 2026 view after the post: closedBy ${after.closedByJournalNumber}, revenue lines ${JSON.stringify(after.lines)}` });
      }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('a journal dated 2027-01-05 (open year, future date) goes to January 2027 with a JV-2027 number - reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('2027', { entryDate: '2027-01-05' }));
    try {
      test.info().annotations.push({ type: 'note', description: `2027-01-05: HTTP ${p.status} ${p.text.slice(0, 160)}` });
      expect(p.status, p.text.slice(0, 200)).toBe(200);
      expect(p.j.periodName).toBe('January 2027');
      expect(p.j.header.number, 'numbering follows the entry year').toMatch(/^JV-2027-\d{5}$/);
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('a reversal dated BEFORE the journal it reverses is refused', async ({ api }) => {
    const p = await postJ(api, jBody('reverse before entry', { entryDate: '2027-01-05' }));
    expect(p.status, p.text.slice(0, 200)).toBe(200);
    try {
      const rv = await reverseJ(api, p.id!, { date: TODAY, reason: 'QA Auto API reversal dated before the entry' });
      test.info().annotations.push({ type: 'note', description: `reverse dated before entry: HTTP ${rv.status} ${rv.text.slice(0, 200)}` });
      expect(isRefused(rv.status), `reverse of a 2027-01-05 journal dated ${TODAY}: HTTP ${rv.status} ${rv.text.slice(0, 200)}`).toBe(true);
    } finally { await ensureReversed(api, p.id!); }
  });
  test('reverse with an empty body: refused (Reason required) or dated sensibly (never 0001-01-01), never 500', async ({ api }) => {
    const p = await postJ(api, jBody('reverse empty body'));
    expect(p.status, p.text.slice(0, 200)).toBe(200);
    try {
      const rv = await reverseJ(api, p.id!, {});
      test.info().annotations.push({ type: 'note', description: `reverse {}: HTTP ${rv.status} ${rv.text.slice(0, 200)}` });
      expect(rv.status).toBeLessThan(500);
      if (rv.id) { expect(rv.j.header.entryDate, 'reversal date').not.toBe('0001-01-01'); expect(rv.j.periodName).toBeTruthy(); }
    } finally { await ensureReversed(api, p.id!); }
  });
  test('a reversal journal cannot itself be reversed (would re-post the original)', async ({ api }) => {
    const p = await postJ(api, jBody('reverse a reversal'));
    expect(p.status, p.text.slice(0, 200)).toBe(200);
    const rv = await reverseJ(api, p.id!, { date: TODAY, reason: 'QA Auto API first reversal' });
    expect(rv.status, rv.text.slice(0, 200)).toBe(200);
    const rr = await reverseJ(api, rv.id!, { date: TODAY, reason: 'QA Auto API reversal of a reversal' });
    test.info().annotations.push({ type: 'note', description: `reverse of a reversal: HTTP ${rr.status} ${rr.text.slice(0, 200)}` });
    if (rr.id) { // undo the leak at once: reverse the re-posting journal (or the afterAll compensation does it)
      const rrr = await reverseJ(api, rr.id, { date: TODAY, reason: 'QA Auto API undo reversal of reversal' }); if (!rrr.id) await ensureReversed(api, rr.id);
    }
    expect(isRefused(rr.status), `reverse of reversal ${rv.j.header.number}: HTTP ${rr.status} ${rr.text.slice(0, 200)}`).toBe(true);
  });
  test('the same journal reversed twice at the same time: exactly one reversal', async ({ api }) => {
    const p = await postJ(api, jBody('concurrent reverse'));
    expect(p.status, p.text.slice(0, 200)).toBe(200);
    const res = await Promise.all([1, 2, 3].map(() => reverseJ(api, p.id!, { date: TODAY, reason: 'QA Auto API concurrent' })));
    const ok = res.filter(r => r.status === 200);
    const bad = res.filter(r => r.status >= 500);
    if (ok.length > 1) { const cid = await compensate(api); test.info().annotations.push({ type: 'BUG', description: `${ok.length} reversals of ${p.j.header.number} accepted in parallel: ${ok.map(o => o.j.header.number).join(', ')}; original reversedById = ${(await getJ(api, p.id!)).header.reversedById}; net put back by compensation journal id ${cid}` }); }
    expect(bad.length, 'no 500: ' + bad.map(b => b.text.slice(0, 80)).join(' | ')).toBe(0);
    expect(ok.length, `parallel reverses accepted: ${ok.map(o => o.j?.header?.number).join(', ')}`).toBe(1);
  });
  test('reverseOn before the entry date is refused', async ({ api }) => {
    const p = await refusedJ(api, jBody('reverseOn before entry', { reverseOn: '2026-12-01' }));
    expect(isRefused(p.status), `HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
});

// ================================================================== 3. currencies and rounding (each test posts AND reverses)
test.describe('Accounts flows: foreign currency and rounding', () => {
  test('USD journal with rate 3.6725: base = amount x rate rounded to 2 decimals (1.00 USD -> 3.67 AED) - reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('USD header rate', { currencyId: USD, exchangeRate: 3.6725 }));
    try {
      expect(p.status, p.text.slice(0, 300)).toBe(200);
      expect(p.j.lines.map((l: any) => [l.currencyCode, l.debit, l.credit, l.exchangeRate, l.baseDebit, l.baseCredit])).toEqual([['USD', 1, 0, 3.6725, 3.67, 0], ['USD', 0, 1, 3.6725, 0, 3.67]]);
      expect(p.j.header.baseTotal).toBe(3.67);
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('USD 123.45 x 3.6725 = 453.37 AED (453.370125 rounded) - reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('USD 123.45', { currencyId: USD, exchangeRate: 3.6725, lines: [line(ACC.bank, 123.45, 0), line(ACC.rev, 0, 123.45)] }));
    try {
      expect(p.status, p.text.slice(0, 300)).toBe(200);
      expect(p.j.lines.map((l: any) => [l.baseDebit, l.baseCredit])).toEqual([[453.37, 0], [0, 453.37]]);
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('USD journal with NO rate takes the default exchange rate of the day (resolve USD->AED) - reversed at once', async ({ api }) => {
    const rate = (await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=1&from=USD&to=AED&date=${TODAY}`)).json()).rate;
    const p = await postJ(api, jBody('USD no rate', { currencyId: USD }));
    try {
      test.info().annotations.push({ type: 'note', description: `USD without rate: HTTP ${p.status} ${p.text.slice(0, 200)}` });
      expect(p.status === 200 || isRefused(p.status), 'never 500').toBe(true);
      if (p.id) { expect(p.j.lines[0].exchangeRate).toBe(rate); expect(p.j.lines[0].baseDebit).toBe(r2(rate)); }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('mixed line currencies: Dr 1.00 USD @3.6725 / Cr 3.67 AED balance in base - recorded, reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('mixed currency', { lines: [line(ACC.bank, 1, 0, { currencyId: USD, exchangeRate: 3.6725 }), line(ACC.rev, 0, 3.67, { currencyId: AED })] }));
    try {
      test.info().annotations.push({ type: 'note', description: `mixed line currencies: HTTP ${p.status} ${p.text.slice(0, 300)}` });
      expect(p.status === 200 || isRefused(p.status), 'never 500').toBe(true);
      if (p.id) {
        const L = p.j.lines; expect(L[0]).toMatchObject({ currencyCode: 'USD', baseDebit: 3.67 }); expect(L[1]).toMatchObject({ currencyCode: 'AED', baseCredit: 3.67 });
      }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('amounts with 3 decimals (1.005 / 1.005) are stored with 2 decimals and still balance - recorded, reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('3 decimals', { lines: [line(ACC.bank, 1.005, 0), line(ACC.rev, 0, 1.005)] }));
    try {
      test.info().annotations.push({ type: 'note', description: `1.005: HTTP ${p.status} ${p.text.slice(0, 300)}` });
      expect(p.status === 200 || isRefused(p.status), 'never 500').toBe(true);
      if (p.id) { const L = p.j.lines; expect(L[0].baseDebit).toBe(L[1].baseCredit); expect(Number.isInteger(Math.round(L[0].baseDebit * 100 * 1000) / 1000)).toBe(true); }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('amounts that round to zero (0.001 / 0.001) are refused', async ({ api }) => {
    const p = await refusedJ(api, jBody('rounds to zero', { lines: [line(ACC.bank, 0.001, 0), line(ACC.rev, 0, 0.001)] }));
    expect(isRefused(p.status), `HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
  test('USD rounding that unbalances in base: 3 x 0.33 USD Dr vs 0.99 USD Cr @3.6725 -> balanced or refused, never posted unbalanced', async ({ api }) => {
    const p = await postJ(api, jBody('base rounding', { currencyId: USD, exchangeRate: 3.6725, lines: [line(ACC.bank, 0.33, 0), line(ACC.bank, 0.33, 0), line(ACC.bank, 0.33, 0), line(ACC.rev, 0, 0.99)] }));
    try {
      test.info().annotations.push({ type: 'note', description: `rounding: HTTP ${p.status} ${p.text.slice(0, 400)}` });
      expect(p.status === 200 || isRefused(p.status), 'never 500').toBe(true);
      if (p.id) { const d = p.j.lines.reduce((s: number, l: any) => s + l.baseDebit, 0), c = p.j.lines.reduce((s: number, l: any) => s + l.baseCredit, 0); expect(r2(d), 'base debit = base credit').toBe(r2(c)); }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
});

// ================================================================== 4. journals that must be refused (if one is created anyway, it is reversed at once)
test.describe('Accounts flows: journals that must be refused', () => {
  const BAD: [string, any][] = [
    ['unbalanced 1.00 / 0.99', jBody('unbalanced', { lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 0.99)] })],
    ['one line only', jBody('one line', { lines: [line(ACC.bank, 1, 0)] })],
    ['zero amounts on both lines', jBody('zero', { lines: [line(ACC.bank, 0, 0), line(ACC.rev, 0, 0)] })],
    ['negative debit / negative credit', jBody('negative', { lines: [line(ACC.bank, -1, 0), line(ACC.rev, 0, -1)] })],
    ['a line with debit AND credit', jBody('debit and credit', { lines: [line(ACC.bank, 1, 1), line(ACC.rev, 1, 1)] })],
    ['account that does not exist', jBody('unknown account', { lines: [line(999999999, 1, 0), line(ACC.rev, 0, 1)] })],
    ['account id 0', jBody('account 0', { lines: [line(0, 1, 0), line(ACC.rev, 0, 1)] })],
    ['currency that does not exist', jBody('unknown currency', { currencyId: 999999, exchangeRate: 1 })],
    ['line currency that does not exist', jBody('unknown line currency', { lines: [line(ACC.bank, 1, 0, { currencyId: 999999, exchangeRate: 1 }), line(ACC.rev, 0, 1)] })],
    ['exchange rate 0', jBody('rate 0', { currencyId: USD, exchangeRate: 0 })],
    ['exchange rate negative', jBody('rate -3', { currencyId: USD, exchangeRate: -3.6725 })],
    ['amount 1e15', jBody('huge', { lines: [line(ACC.bank, 1e15, 0), line(ACC.rev, 0, 1e15)] })],
    ['amount as text', jBody('text amount', { lines: [line(ACC.bank, 'abc' as any, 0), line(ACC.rev, 0, 'abc' as any)] })],
    ['no entry date', (() => { const b: any = jBody('no date'); delete b.entryDate; return b; })()],
    ['entry date 0001-01-01', jBody('year 1', { entryDate: '0001-01-01' })],
    ['entry date 9999-12-31', jBody('year 9999', { entryDate: '9999-12-31' })],
    ['entry date 2026-02-30', jBody('feb 30', { entryDate: '2026-02-30' })],
    ['entry date in a year with no periods (2030)', jBody('no period', { entryDate: '2030-06-01' })],
    ['party type 99', jBody('party 99', { lines: [line(ACC.ar, 1, 0, { partyType: 99, partyId: QA_AGENT }), line(ACC.rev, 0, 1)] })],
    ['agent party that does not exist', jBody('unknown party', { lines: [line(ACC.ar, 1, 0, { partyType: 1, partyId: 999999999 }), line(ACC.rev, 0, 1)] })],
    ['branch that does not exist', jBody('unknown branch', { lines: [line(ACC.bank, 1, 0, { branchId: 999999 }), line(ACC.rev, 0, 1)] })],
    ['department that does not exist', jBody('unknown department', { lines: [line(ACC.bank, 1, 0, { departmentId: 999999 }), line(ACC.rev, 0, 1)] })],
    ['21 lines of 0.05 vs 1 line of 1.00 (unbalanced by 0.05)', jBody('many lines', { lines: [...Array.from({ length: 21 }, () => line(ACC.bank, 0.05, 0)), line(ACC.rev, 0, 1)] })],
  ];
  for (const [label, body] of BAD) test(`refused: ${label}`, async ({ api }) => {
    const p = await refusedJ(api, body);
    expect(p.status, `never 500: ${p.text.slice(0, 160)}`).toBeLessThan(500);
    expect(isRefused(p.status), `must be refused, got HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
  test('base currency (AED) with rate 5: refused, or saved with rate 1 (base = amount) - reversed at once if accepted', async ({ api }) => {
    const p = await refusedJ(api, jBody('AED rate 5', { currencyId: AED, exchangeRate: 5 }));
    expect(p.status).toBeLessThan(500);
    if (p.status === 200) expect(p.j.lines.map((l: any) => [l.exchangeRate, l.baseDebit, l.baseCredit])).toEqual([[1, 1, 0], [1, 0, 1]]);
  });
  for (const [label, n] of [['5000 characters', 5000], ['1 MB', 1024 * 1024]] as [string, number][]) test(`BUG PAPI-154 (rule 8 Dec: limit prompt): narration of ${label} is refused with a limit message, reversed at once if accepted`, async ({ api }) => {
    const nar = 'QA Auto API ' + 'N'.repeat(n);
    const p = await refusedJ(api, jBody('long', { narration: nar }));
    expect(p.status, 'never 500').toBeLessThan(500);
    if (p.status === 200) test.info().annotations.push({ type: 'BUG', description: `narration of ${nar.length} chars accepted and silently cut to ${p.j.header.narration.length} chars (no max-length error)` });
    expect(isRefused(p.status), 'over-limit narration must be refused with a message, not silently cut').toBe(true);
  });
  test('same account on both sides (Dr 1200 / Cr 1200): recorded (QUESTION - a no-op journal), reversed at once if accepted', async ({ api }) => {
    const p = await refusedJ(api, jBody('same account', { lines: [line(ACC.bank, 1, 0), line(ACC.bank, 0, 1)] }));
    test.info().annotations.push({ type: 'QUESTION', description: `Dr 1200 / Cr 1200: HTTP ${p.status} ${p.text.slice(0, 160)}` });
    expect(p.status).toBeLessThan(500);
  });
  test('receivable control account 1100 with no party: recorded (QUESTION), reversed at once if accepted', async ({ api }) => {
    const p = await refusedJ(api, jBody('control no party', { lines: [line(ACC.ar, 1, 0), line(ACC.rev, 0, 1)] }));
    test.info().annotations.push({ type: 'QUESTION', description: `Dr 1100 (control) without party: HTTP ${p.status} ${p.text.slice(0, 160)}` });
    expect(p.status).toBeLessThan(500);
  });
  test('an inactive account is refused (QA account created, switched off, then posted to)', async ({ api }) => {
    const code = ('QA' + Math.random().toString(36).slice(2, 7)).toUpperCase();
    const c = await api.raw('POST', '/accounts/chartofaccounts', { data: { code, name: `QA Auto API inactive account ${RUN}`, classification: 'Assets', groupId: 79, branchIds: [1], departmentIds: [1], currencyIds: [AED], isControlAccount: false, isBankAccount: false, isIcAccount: false, isActive: true } });
    const ct = await c.text(); const accId = idOf(parse(ct));
    test.skip(!accId, `could not create a QA account to switch off: HTTP ${c.status()} ${ct.slice(0, 160)}`);
    track('accounts', accId!);
    expect((await api.raw('DELETE', `/accounts/chartofaccounts/${accId}`)).status()).toBe(204);
    expect((await (await api.get(`/accounts/chartofaccounts/${accId}`)).json()).isActive).toBe(false);
    const p = await refusedJ(api, jBody('inactive account', { lines: [line(accId!, 1, 0), line(ACC.rev, 0, 1)] }));
    expect(isRefused(p.status), `posting to an inactive account: HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
  test('bodies that are not objects / lines null never give a 500 and create nothing', async ({ api }) => {
    const before = (await jCount(api)).totalCount;
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"entryDate":"2026-12-08","lines":null}', '{"entryDate":"2026-12-08","lines":[null,null]}', '{"entryDate":"2026-12-08","lines":"x"}'])
      expect((await api.raw('POST', '/accounts/journals', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
    expect((await jCount(api)).totalCount).toBe(before);
  });
  test('reverse: unknown id 404, id 0 / -1 / text refused, bad date refused, never 500', async ({ api }) => {
    expect((await api.raw('POST', '/accounts/journals/999999999/reverse', { data: { date: TODAY, reason: 'QA Auto API' } })).status()).toBe(404);
    expect((await api.raw('POST', '/accounts/journals/999999999/reverse', { data: { date: TODAY } })).status(), 'no reason -> 400 (Reason is required)').toBe(400);
    for (const bad of ['0', '-1', 'abc']) { const s = (await api.raw('POST', `/accounts/journals/${bad}/reverse`, { data: { date: TODAY, reason: 'QA Auto API' } })).status(); expect(isRefused(s), `${bad}: ${s}`).toBe(true); }
    const s = (await api.raw('POST', '/accounts/journals/999999999/reverse', { data: { date: 'abc', reason: 'QA Auto API' } })).status(); expect(isRefused(s), 'bad date ' + s).toBe(true);
  });
  test('the year-end journal JV-2026-00159 is only READ here: still posted, not reversed', async ({ api }) => {
    expect((await getJ(api, 159)).header).toMatchObject({ number: 'JV-2026-00159', source: 10, status: 1, reversedById: null });
  });
});

// ================================================================== 5. reports (read-only, plus one party posting that is reversed)
test.describe('Accounts flows: report consistency', () => {
  for (const [label, q] of [['2026', 'from=2026-01-01&to=2026-12-31'], ['2026 without year-end', 'from=2026-01-01&to=2026-12-31&excludeYearEnd=true'], ['2027', 'from=2027-01-01&to=2027-12-31'], ['2026-2027', TB_RANGE], ['December 2026', 'from=2026-12-01&to=2026-12-31']] as [string, string][])
    test(`trial balance ${label}: total debit = total credit, closings sum to 0, each row opening + debit - credit = closing`, async ({ api }) => {
      const t = await tb(api, q);
      expect(r2(t.totalDebit)).toBe(r2(t.totalCredit));
      expect(r2(t.rows.reduce((s: number, x: any) => s + x.closingBalance, 0))).toBe(0);
      const bad = t.rows.filter((x: any) => r2(x.openingBalance + x.periodDebit - x.periodCredit) !== r2(x.closingBalance)).map((x: any) => x.accountCode);
      expect(bad).toEqual([]);
      expect(r2(t.rows.reduce((s: number, x: any) => s + x.periodDebit, 0))).toBe(r2(t.totalDebit));
    });
  test('trial balance 2026 includes the year-end close (3100 credited), excludeYearEnd leaves it out', async ({ api }) => {
    const a = await tb(api, 'from=2026-01-01&to=2026-12-31'), b = await tb(api, 'from=2026-01-01&to=2026-12-31&excludeYearEnd=true');
    const re = (t: any) => t.rows.find((x: any) => x.accountCode === '3100')?.closingBalance ?? 0;
    expect(re(a)).toBeLessThan(0); expect(re(b)).toBe(0);
  });
  for (const acc of [ACC.bank, ACC.rev, ACC.ar]) test(`ledger of account ${acc}: opening + lines = closing, running balance ends on closing, same closing as the trial balance`, async ({ api }) => {
    const l = await ledger(api, acc); const t = await tb(api);
    const sum = l.lines.reduce((s: number, x: any) => s + x.baseDebit - x.baseCredit, 0);
    expect(r2(l.openingBalance + sum)).toBe(r2(l.closingBalance));
    if (l.lines.length) expect(r2(l.lines[l.lines.length - 1].runningBalance)).toBe(r2(l.closingBalance));
    expect(r2(t.rows.find((x: any) => x.accountId === acc)?.closingBalance ?? 0)).toBe(r2(l.closingBalance));
  });
  test(`party statement of QA agent ${PARTY_AGENT}: opening + debit - credit = closing per currency and lines add up; same as party balances and ageing`, async ({ api }) => {
    const st = await (await api.get(`/accounts/reports/party-statement?partyType=1&partyId=${PARTY_AGENT}&from=2026-01-01&to=2027-12-31`)).json();
    const pb = (await (await api.get('/accounts/reports/party-balances?partyType=1')).json()).filter((x: any) => x.partyId === PARTY_AGENT);
    const ag = (await (await api.get(`/accounts/reports/ageing?partyType=1&asOf=2027-12-31`)).json()).rows.filter((x: any) => x.partyId === PARTY_AGENT);
    for (const c of st.currencies) {
      expect(r2(c.opening + c.totalDebit - c.totalCredit), c.currencyCode).toBe(r2(c.closing));
      expect(r2(c.lines.reduce((s: number, x: any) => s + x.debit, 0))).toBe(r2(c.totalDebit));
      if (c.lines.length) expect(r2(c.lines[c.lines.length - 1].balance)).toBe(r2(c.closing));
      expect(r2(pb.find((x: any) => x.currencyCode === c.currencyCode)?.balance ?? 0), 'party balances ' + c.currencyCode).toBe(r2(c.closing));
      expect(r2(ag.find((x: any) => x.currencyCode === c.currencyCode)?.balance ?? 0), 'ageing ' + c.currencyCode).toBe(r2(c.closing));
    }
  });
  test('ageing: every row buckets + unapplied = balance; party balances total = receivable 1100 balance in base', async ({ api }) => {
    const ag = await (await api.get(`/accounts/reports/ageing?partyType=1&asOf=${TODAY}`)).json();
    const bad = ag.rows.filter((x: any) => r2(x.notDue + x.days1To30 + x.days31To60 + x.days61To90 + x.over90 + x.unapplied) !== r2(x.balance)).map((x: any) => x.partyName);
    expect(bad, 'bucket sum != balance').toEqual([]);
    const pb = await (await api.get(`/accounts/reports/party-balances?partyType=1&asOf=${TODAY}`)).json();
    const ar = await ledger(api, ACC.ar, `from=2026-01-01&to=${TODAY}`);
    test.info().annotations.push({ type: 'note', description: `sum party baseBalance ${r2(pb.reduce((s: number, x: any) => s + x.baseBalance, 0))} vs 1100 closing ${ar.closingBalance}` });
    expect(r2(pb.reduce((s: number, x: any) => s + x.baseBalance, 0)), 'agents sub-ledger = 1100 control account').toBe(r2(ar.closingBalance));
  });
  test('ageing without asOf: refused with a clear message (no 0001-01-01 report)', async ({ api }) => {
    const r = await api.get('/accounts/reports/ageing?partyType=1'); expect(r.status()).toBe(400); expect(await r.text()).toContain('asOf');
  });
  test('a manual receivable posting to a QA agent shows on the party statement and nets out after the reversal', async ({ api }) => {
    const q = `partyType=1&partyId=${QA_AGENT}&from=2026-01-01&to=2027-12-31`;
    const closing = async () => (await (await api.get(`/accounts/reports/party-statement?${q}`)).json()).currencies.find((c: any) => c.currencyCode === 'AED')?.closing ?? 0;
    const before = await closing();
    const p = await postJ(api, jBody('agent party', { lines: [line(ACC.ar, 1, 0, { partyType: 1, partyId: QA_AGENT }), line(ACC.rev, 0, 1)] }));
    try {
      expect(p.status, p.text.slice(0, 200)).toBe(200);
      expect(p.j.lines[0]).toMatchObject({ partyType: 1, partyId: QA_AGENT });
      expect(r2(await closing())).toBe(r2(before + 1));
    } finally { if (p.id) await ensureReversed(api, p.id); }
    expect(r2(await closing())).toBe(r2(before));
  });
  test(`reservation ${REAL_RES} statement (read-only): documents match the agent invoices, totals add up`, async ({ api }) => {
    const st = await (await api.get(`/reservations/${REAL_RES}/statement`)).json();
    const inv = rows(await (await api.get(`/accounts/agent-invoices?reservationId=${REAL_RES}&page=1&pageSize=50`)).json());
    expect(st.postingEnabled).toBe(true);
    expect(st.documents.filter((d: any) => d.kind === 'AgentInvoice').map((d: any) => d.number).sort()).toEqual(inv.filter((i: any) => i.kind === 1).map((i: any) => i.number).sort());
    for (const t of st.totals) {
      const invoiced = inv.filter((i: any) => i.kind === 1 && i.status !== 2 && i.currencyCode === t.currencyCode).reduce((s: number, i: any) => s + i.totalAmount, 0);
      expect(r2(t.invoiced), 'invoiced').toBe(r2(invoiced));
      expect(r2(t.invoiced - t.credited - t.received + t.refunded), 'dueFromAgent').toBe(r2(t.dueFromAgent));
      expect(r2(t.supplierInvoiced - t.supplierDebited - t.paidToSuppliers + t.refundedBySuppliers), 'dueToSuppliers').toBe(r2(t.dueToSuppliers));
    }
  });
  test('reservation statement: unknown reservation 404, text id refused', async ({ api }) => {
    expect((await api.get('/reservations/999999999/statement')).status()).toBe(404);
    expect(isRefused((await api.get('/reservations/abc/statement')).status())).toBe(true);
  });
  test('year-end 2026 view (read-only) names JV-2026-00159; profit = revenue - expenses', async ({ api }) => {
    const y = await (await api.get('/accounts/year-end/2026')).json();
    expect(y).toMatchObject({ closedByJournalId: 159, closedByJournalNumber: 'JV-2026-00159' });
    expect(r2(y.revenue - y.expenses)).toBe(r2(y.profit));
  });
  test('profit and loss / balance sheet / general ledger: which report endpoints exist (recorded)', async ({ api }) => {
    const found: string[] = [];
    for (const p of ['/accounts/reports/profit-and-loss', '/accounts/reports/balance-sheet', '/accounts/reports/general-ledger', '/accounts/reports/pnl']) found.push(`${p} -> ${(await api.get(`${p}?from=2026-01-01&to=2026-12-31`)).status()}`);
    test.info().annotations.push({ type: 'note', description: 'not in swagger-8dec: ' + found.join('; ') });
  });
});

// ================================================================== 6. recurring journals: one INACTIVE QA template, never run
test.describe.serial('Accounts flows: recurring journal (inactive QA template, never run)', () => {
  let id: number; let body: any; const name = `QA Auto API recurring ${RUN}`;
  const rec = (over: object = {}) => ({ name, narration: NAR('recurring'), reference: 'QA-API-' + RUN, dayOfMonth: 28, startDate: '2030-01-01', endDate: '2030-02-01', isActive: false, lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 1)], ...over });
  test('create an inactive template, it is listed inactive, no journal is posted', async ({ api }) => {
    const before = (await jCount(api)).totalCount;
    body = rec(); const r = await api.raw('POST', '/accounts/recurring-journals', { data: body }); const t = await r.text();
    expect(r.status(), t.slice(0, 300)).toBeLessThan(300);
    const list = await (await api.get('/accounts/recurring-journals')).json();
    const mine = list.find((x: any) => x.name === name); expect(mine, 'listed').toBeTruthy(); id = mine.id ?? idOf(parse(t));
    const s = load(); s.recurring.push({ id, body }); save(s);
    expect(mine).toMatchObject({ isActive: false, dayOfMonth: 28 });
    test.info().annotations.push({ type: 'note', description: 'recurring row: ' + JSON.stringify(mine).slice(0, 400) });
    expect((await jCount(api)).totalCount).toBe(before);
  });
  test('edit is saved and it stays inactive', async ({ api }) => {
    body = rec({ name: name + ' edited', dayOfMonth: 15 }); const r = await api.raw('PUT', `/accounts/recurring-journals/${id}`, { data: body });
    expect(r.status(), await r.text()).toBeLessThan(300);
    const s = load(); s.recurring = s.recurring.map(x => x.id === id ? { id, body } : x); save(s);
    const mine = (await (await api.get('/accounts/recurring-journals')).json()).find((x: any) => x.id === id);
    expect(mine).toMatchObject({ name: name + ' edited', dayOfMonth: 15, isActive: false });
  });
  test('delete: recorded (swagger has no DELETE - the template can only be left inactive)', async ({ api }) => {
    const r = await api.raw('DELETE', `/accounts/recurring-journals/${id}`);
    test.info().annotations.push({ type: 'note', description: `DELETE recurring: HTTP ${r.status()}` });
    expect(r.status()).toBeLessThan(500);
    const mine = (await (await api.get('/accounts/recurring-journals')).json()).find((x: any) => x.id === id);
    if (mine) expect(mine.isActive).toBe(false);
  });
});
test.describe('Accounts flows: recurring journal input that must be refused', () => {
  const rec = (t: string, over: object = {}) => ({ name: `QA Auto API recurring bad ${t} ${RUN}`, narration: NAR('recurring bad'), dayOfMonth: 10, startDate: '2030-01-01', isActive: false, lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 1)], ...over });
  const BAD: [string, any][] = [['unbalanced lines', rec('unbal', { lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 2)] })], ['no lines', rec('nolines', { lines: [] })], ['day of month 0', rec('day0', { dayOfMonth: 0 })], ['day of month 32', rec('day32', { dayOfMonth: 32 })], ['end date before start date', rec('dates', { endDate: '2029-01-01' })], ['empty name', rec('noname', { name: '' })], ['unknown account', rec('acc', { lines: [line(999999999, 1, 0), line(ACC.rev, 0, 1)] })], ['negative amounts', rec('neg', { lines: [line(ACC.bank, -1, 0), line(ACC.rev, 0, -1)] })]];
  for (const [label, b] of BAD) test(`recurring refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/accounts/recurring-journals', { data: b }); const t = await r.text();
    if (r.status() < 300) { const mine = (await (await api.get('/accounts/recurring-journals')).json()).find((x: any) => x.name === b.name); if (mine) { const s = load(); s.recurring.push({ id: mine.id, body: b }); save(s); } }
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
  });
});

// ================================================================== 7. agent / supplier invoices on QA parties, cancelled in the same test
test.describe('Accounts flows: agent invoice on a QA agent, cancelled in the same test', () => {
  test('create 1.00 AED invoice for the QA agent -> journal Dr 1100 (party) / Cr 4100; cancel -> reversal journal, statement back; credit note recorded (KAN-222)', async ({ api }) => {
    const body = { agentId: QA_AGENT, invoiceDate: TODAY, dueDate: TODAY, currencyId: AED, notes: `QA Auto API invoice ${RUN}`, lines: [{ description: `QA Auto API invoice line ${RUN}`, netAmount: 1, taxAmount: 0, accountId: ACC.rev }] };
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: body }); const t = await r.text(); const j = parse(t); const id = r.status() < 300 ? idOf(j) : undefined;
    if (id) track('agentInv', id);
    expect(r.status(), t.slice(0, 300)).toBe(200);
    let inv: any;
    try {
      inv = await (await api.get(`/accounts/agent-invoices/${id}`)).json();
      if (inv.journalEntryId) track('journals', inv.journalEntryId);
      expect(inv).toMatchObject({ kind: 1, agentId: QA_AGENT, totalAmount: 1, status: 1, currencyCode: 'AED' });
      expect(inv.number).toMatch(/^INV-2026-\d{5}$/);
      const jv = await getJ(api, inv.journalEntryId);
      expect(jv.lines.map((l: any) => [l.accountCode, l.baseDebit, l.baseCredit, l.partyId ?? null])).toEqual([['1100', 1, 0, QA_AGENT], ['4100', 0, 1, null]]);
      // a credit note bigger than the invoice must be refused
      const cn = await api.raw('POST', `/accounts/agent-invoices/${id}/credit-notes`, { data: { creditDate: TODAY, notes: 'QA Auto API too big', lines: [{ description: 'QA Auto API', netAmount: 5, taxAmount: 0 }] } });
      const cnt = await cn.text(); const cnId = cn.status() < 300 ? idOf(parse(cnt)) : undefined;
      if (cnId) { track('agentInv', cnId); await api.raw('POST', `/accounts/agent-invoices/${cnId}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cleanup' } }); }
      expect.soft(isRefused(cn.status()), `credit note 5.00 on a 1.00 invoice: HTTP ${cn.status()} ${cnt.slice(0, 160)}`).toBe(true);
    } finally {
      const c = await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cancel' } }); const ct = await c.text();
      expect(c.status(), ct.slice(0, 300)).toBeLessThan(300);
    }
    const after = await (await api.get(`/accounts/agent-invoices/${id}`)).json();
    expect(after.status).toBe(2);
    const orig = await getJ(api, inv.journalEntryId);
    expect(orig.header.reversedById, 'cancel reverses the invoice journal').toBeTruthy(); track('journals', orig.header.reversedById);
    expect((await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'twice' } })).status(), 'cancel twice').toBeGreaterThanOrEqual(400);
    const credit = rows(await (await api.get(`/accounts/agent-invoices?agentId=${QA_AGENT}&page=1&pageSize=50`)).json()).filter((x: any) => x.originalInvoiceId === id);
    test.info().annotations.push({ type: 'note', description: `KAN-222 (known): credit notes after cancel = ${credit.length}; cancel only reverses journal ${orig.header.number} with ${orig.header.reversedById}` });
  });
  test('cancelled reservations are offered in "uninvoiced" with the full amount to invoice (QUESTION, read-only)', async ({ api }) => {
    const un = await (await api.get('/accounts/agent-invoices/uninvoiced')).json();
    const cancelled: string[] = [];
    for (const u of un.slice(0, 15)) { const r = await (await api.get(`/reservations/${u.reservationId}`)).json(); if (/cancel/i.test(r?.status?.name || '')) cancelled.push(`${u.reservationRef} (${r.status.name}) toInvoice ${u.toInvoice}`); }
    test.info().annotations.push({ type: 'QUESTION', description: 'cancelled reservations in uninvoiced: ' + (cancelled.join('; ') || 'none') });
    expect(Array.isArray(un)).toBe(true);
  });
  const BAD: [string, any][] = [
    ['no agent and no reservation', { invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['agent that does not exist', { agentId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['reservation that does not exist', { reservationId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['no lines', { agentId: QA_AGENT, invoiceDate: TODAY, currencyId: AED, lines: [] }],
    ['line amount 0', { agentId: QA_AGENT, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 0, taxAmount: 0 }] }],
    ['line amount negative', { agentId: QA_AGENT, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: -1, taxAmount: 0 }] }],
    ['currency that does not exist', { agentId: QA_AGENT, invoiceDate: TODAY, currencyId: 999999, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['due date before invoice date', { agentId: QA_AGENT, invoiceDate: TODAY, dueDate: '2026-01-01', currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['account that does not exist', { agentId: QA_AGENT, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0, accountId: 999999999 }] }],
    ['tax that does not exist', { agentId: QA_AGENT, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0, taxId: 999999999 }] }],
  ];
  for (const [label, b] of BAD) test(`agent invoice refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: b }); const t = await r.text(); const id = r.status() < 300 ? idOf(parse(t)) : undefined;
    if (id) { track('agentInv', id); await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cleanup' } }); }
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
  });
});

test.describe('Accounts flows: supplier invoice on a QA supplier, cancelled in the same test', () => {
  test('BUG PAPI-153 (rule 8 Dec): supplier invoice for a BLOCKED QA supplier is refused; if accepted -> journal Dr 5100 / Cr 2100 checked, cancelled at once', async ({ api }) => {
    const body = { supplierId: QA_SUPPLIER, supplierReference: `QA-API-${RUN}`, invoiceDate: TODAY, dueDate: TODAY, currencyId: AED, notes: `QA Auto API supplier invoice ${RUN}`, lines: [{ description: `QA Auto API supplier line ${RUN}`, netAmount: 1, taxAmount: 0, accountId: ACC.cost }] };
    const r = await api.raw('POST', '/accounts/supplier-invoices', { data: body }); const t = await r.text(); const id = r.status() < 300 ? idOf(parse(t)) : undefined;
    test.info().annotations.push({ type: 'BUG', description: `supplier invoice for a Blocked (never approved) supplier: HTTP ${r.status()} ${t.slice(0, 200)}` });
    expect.soft(isRefused(r.status()), 'invoice for a blocked supplier must be refused').toBe(true);
    expect(r.status()).toBeLessThan(500);
    if (!id) return;
    track('supplierInv', id);
    let inv: any;
    try {
      inv = await (await api.get(`/accounts/supplier-invoices/${id}`)).json();
      if (inv.journalEntryId) track('journals', inv.journalEntryId);
      expect(inv).toMatchObject({ supplierId: QA_SUPPLIER, totalAmount: 1, status: 1 });
      const jv = await getJ(api, inv.journalEntryId);
      expect(jv.lines.map((l: any) => [l.accountCode, l.baseDebit, l.baseCredit]).sort()).toEqual([['2100', 0, 1], ['5100', 1, 0]]);
      // same supplier reference twice must be refused (duplicate supplier bill)
      const d = await api.raw('POST', '/accounts/supplier-invoices', { data: body }); const dt = await d.text(); const did = d.status() < 300 ? idOf(parse(dt)) : undefined;
      if (did) { track('supplierInv', did); await api.raw('POST', `/accounts/supplier-invoices/${did}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cleanup' } }); }
      expect.soft(isRefused(d.status()), `same supplier reference twice: HTTP ${d.status()} ${dt.slice(0, 160)}`).toBe(true);
    } finally {
      const c = await api.raw('POST', `/accounts/supplier-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cancel' } });
      expect(c.status(), (await c.text()).slice(0, 200)).toBeLessThan(300);
    }
    const orig = await getJ(api, inv.journalEntryId);
    expect(orig.header.reversedById, 'cancel reverses the supplier invoice journal').toBeTruthy(); track('journals', orig.header.reversedById);
  });
  const BAD: [string, any][] = [
    ['supplier that does not exist', { supplierId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['no lines', { supplierId: QA_SUPPLIER, invoiceDate: TODAY, currencyId: AED, lines: [] }],
    ['amount negative', { supplierId: QA_SUPPLIER, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: -1, taxAmount: 0 }] }],
    ['amount 0', { supplierId: QA_SUPPLIER, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 0, taxAmount: 0 }] }],
    ['currency that does not exist', { supplierId: QA_SUPPLIER, invoiceDate: TODAY, currencyId: 999999, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
    ['reservation that does not exist', { supplierId: QA_SUPPLIER, reservationId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: [{ description: 'QA Auto API', netAmount: 1, taxAmount: 0 }] }],
  ];
  for (const [label, b] of BAD) test(`supplier invoice refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/accounts/supplier-invoices', { data: b }); const t = await r.text(); const id = r.status() < 300 ? idOf(parse(t)) : undefined;
    if (id) { track('supplierInv', id); await api.raw('POST', `/accounts/supplier-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'QA Auto API cleanup' } }); }
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
  });
});

// ================================================================== 8. bank reconciliation, refund payouts, unposted money: reads + invalid input
test.describe('Accounts flows: bank reconciliation, refund payouts, unposted money (reads + invalid input)', () => {
  test('bank reconciliation of 1200: shape, book balance = ledger of 1200 in AED, statementDate default is not 0001-01-01', async ({ api }) => {
    const b = await (await api.get(`/accounts/bank-reconciliation?accountId=${ACC.bank}&currencyId=${AED}&statementDate=${TODAY}`)).json();
    expect(b).toMatchObject({ accountId: ACC.bank, currencyCode: 'AED' });
    const l = await ledger(api, ACC.bank, `from=2026-01-01&to=${TODAY}`);
    expect(r2(b.bookBalance), 'book balance = ledger closing').toBe(r2(l.closingBalance));
    const d = await (await api.get(`/accounts/bank-reconciliation?accountId=${ACC.bank}`)).json();
    expect(d.statementDate, 'default statement date').not.toBe('0001-01-01');
  });
  test('bank reconciliation of a NON-bank account (4100) is refused', async ({ api }) => {
    const r = await api.get(`/accounts/bank-reconciliation?accountId=${ACC.rev}`);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${(await r.text()).slice(0, 160)}`).toBe(true);
  });
  test('reconciliation writes with invalid input are refused, nothing changes', async ({ api }) => {
    const before = await (await api.get(`/accounts/bank-reconciliation?accountId=${ACC.bank}&currencyId=${AED}`)).json();
    const calls: [string, string, any][] = [
      ['POST', '/accounts/bank-reconciliation/finish', { accountId: 999999999, currencyId: AED, statementDate: TODAY, statementBalance: 0 }],
      ['POST', '/accounts/bank-reconciliation/finish', { accountId: 999999999, currencyId: AED, statementDate: 'abc', statementBalance: 0 }],
      ['POST', '/accounts/bank-reconciliation/finish', {}],
      ['PUT', '/accounts/bank-reconciliation/999999999/cleared', { lineIds: [1], clearedOn: TODAY }],
      ['PUT', `/accounts/bank-reconciliation/${ACC.bank}/cleared`, { lineIds: [999999999999], clearedOn: TODAY }],
    ];
    for (const [m, p, d] of calls) { const r = await api.raw(m, p, { data: d }); expect(isRefused(r.status()), `${m} ${p} ${JSON.stringify(d)}: HTTP ${r.status()} ${(await r.text()).slice(0, 120)}`).toBe(true); }
    expect(await (await api.get(`/accounts/bank-reconciliation?accountId=${ACC.bank}&currencyId=${AED}`)).json()).toEqual(before);
  });
  test('refund payouts: list shape, status filter, take; settle unknown ids refused', async ({ api }) => {
    const all = await (await api.get('/accounts/refund-payouts')).json(); expect(Array.isArray(all)).toBe(true);
    const done = await (await api.get('/accounts/refund-payouts?status=Completed')).json();
    expect(done.every((x: any) => x.status === 'Completed'), 'status filter').toBe(true);
    const one = await (await api.get('/accounts/refund-payouts?take=1')).json(); expect(one.length).toBeLessThanOrEqual(1);
    for (const q of ['take=-1', 'take=0', 'take=100000', 'status=99']) expect((await api.get(`/accounts/refund-payouts?${q}`)).status(), q).toBeLessThan(500);
    expect(all.filter((x: any) => x.status === 'Completed' && x.canSettle).length, 'completed payouts cannot be settled again').toBe(0);
    for (const p of ['complete', 'fail']) { const r = await api.raw('POST', `/accounts/refund-payouts/11111111-1111-1111-1111-111111111111/${p}`, { data: { reference: 'QA', reason: 'QA' } }); expect(r.status(), p).toBe(404); }
  });
  test('unposted money: list; post with unknown id / invalid account refused', async ({ api }) => {
    const l = await (await api.get('/accounts/journals/unposted-money')).json(); expect(Array.isArray(l)).toBe(true);
    for (const [id, d] of [['999999999', { accountId: ACC.bank }], ['abc', { accountId: ACC.bank }], ['999999999', { accountId: 999999999 }], ['999999999', {}]] as [string, any][]) {
      const r = await api.raw('POST', `/accounts/journals/unposted-money/${id}/post`, { data: d }); expect(isRefused(r.status()), `${id} ${JSON.stringify(d)}: ${r.status()}`).toBe(true);
    }
  });
});

// ================================================================== 9. exchange rates, revaluation preview, periods (read-only)
test.describe('Accounts flows: exchange rates, revaluation preview, periods (read-only)', () => {
  test('BUG PAPI-157 (rule 8 Dec): AED->USD is the exact inverse of USD->AED (one rate per pair)', async ({ api }) => {
    const a = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=1&from=USD&to=AED&date=${TODAY}`)).json();
    const b = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=1&from=AED&to=USD&date=${TODAY}`)).json();
    test.info().annotations.push({ type: 'QUESTION', description: `USD->AED ${a.rate} (inverted ${a.inverted}), AED->USD ${b.rate} (inverted ${b.inverted}), product ${(a.rate * b.rate).toFixed(6)}, 1/${a.rate} = ${(1 / a.rate).toFixed(6)}` });
    expect(a).toMatchObject({ found: true }); expect(b).toMatchObject({ found: true });
    expect(Math.abs(a.rate * b.rate - 1), 'reverse rate is the inverse within 0.1%').toBeLessThan(0.001);
    expect(Math.abs(b.rate - 1 / a.rate), 'reverse rate is exactly 1/rate (6 decimals)').toBeLessThan(0.000001);
  });
  test('resolve without exchangeTypeId is refused (400) - QUESTION: should it default to the settings default type?', async ({ api }) => {
    const r = await api.get(`/accounts/exchangerates/resolve?from=USD&to=AED&date=${TODAY}`);
    test.info().annotations.push({ type: 'QUESTION', description: `resolve without exchangeTypeId: HTTP ${r.status()} ${(await r.text()).slice(0, 120)}` });
    expect(r.status()).toBeLessThan(500);
  });
  test('revaluation PREVIEW (GET only): shape, net difference = sum of items; no asOf does not answer 0001-01-01', async ({ api }) => {
    const p = await (await api.get(`/accounts/revaluation/preview?asOf=${TODAY}&exchangeTypeId=1`)).json();
    expect(p).toMatchObject({ asOf: TODAY, baseCurrencyCode: 'AED' });
    const sum = (p.items || []).reduce((s: number, x: any) => s + (x.difference ?? x.diff ?? 0), 0);
    expect(r2(sum)).toBe(r2(p.netDifference));
    const d = await (await api.get('/accounts/revaluation/preview')).json();
    expect(d.asOf, 'revaluation preview with no date').not.toBe('0001-01-01');
  });
  test('periods 2026 + 2027: 24 months, nothing closed (read-only, never closed / reopened / generated here)', async ({ api }) => {
    const p = await (await api.get('/accounts/periods')).json();
    expect(p.length).toBeGreaterThanOrEqual(24);
    expect(p.filter((x: any) => x.year === 2027).length).toBe(12);
    test.info().annotations.push({ type: 'note', description: `closed periods: ${p.filter((x: any) => x.generalClosed || x.receivableClosed || x.payableClosed).map((x: any) => x.name).join(', ') || 'none'} (2026 has a year-end close but no closed period)` });
  });
});

// ================================================================== 10. end check
test.describe('Accounts flows: end check', () => {
  test('only our own journals were added and they net to zero; 1200 and 4100 balances moved only by others', async ({ api }) => {
    const s = load(); test.skip(!s.base, 'no baseline in this run');
    for (const id of s.journals) await ensureReversed(api, id);
    const mine = [...load().journals, ...(load().comp || [])];
    const c = await jCount(api); const l1 = await ledger(api, ACC.bank); const l2 = await ledger(api, ACC.rev);
    // journals of other people / agents posted during the run (shared server)
    const after = rows(await (await api.get(`/accounts/journals?page=1&pageSize=200`)).json()).filter((x: any) => x.id > s.base.maxId);
    const others = after.filter((x: any) => !mine.includes(x.id));
    const otherNet: Record<number, number> = await netOf(api, others.map((x: any) => x.id));
    const net = await netOf(api, mine);
    test.info().annotations.push({ type: 'note', description: `start ${JSON.stringify(s.base)}; now count ${c.totalCount}, 1200 ${l1.closingBalance}, 4100 ${l2.closingBalance}; ours ${mine.length} journals (${mine.join(',')}); others ${others.map((x: any) => x.number).join(',') || 'none'}` });
    expect(Object.values(net).filter(v => Math.abs(v) >= 0.01), 'our journals net to zero on every account').toEqual([]);
    expect(c.totalCount, 'journal count = start + ours + others').toBe(s.base.count + mine.length + others.length);
    expect(r2(l1.closingBalance), '1200 back to start (+ others)').toBe(r2(s.base.bank + (otherNet[ACC.bank] || 0)));
    expect(r2(l2.closingBalance), '4100 back to start (+ others)').toBe(r2(s.base.rev + (otherNet[ACC.rev] || 0)));
  });
});
