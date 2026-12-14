import fs from 'fs';
import path from 'path';
import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC, REAL_NAMES, day } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Accounts POSTING flows on DMC (LIVE accounting, base AED). Converted from Sandbox 14 Dec 2026.
 * api-accounts.spec.ts covers the masters and invalid posting input; this file covers the positive postings, every one NET ZERO:
 *  - amounts 1-10 AED only; bank = 1110 Emirates NBD AED (USD tests: 1120 Emirates NBD USD), receivable = 1200 Trade Receivables - Agents;
 *    the income / cost / payable / retained-earnings accounts are LOOKED UP in the chart at run time (never guessed) - tests that need one skip if it is not found;
 *  - every valid journal is reversed in the SAME test (try/finally); every invoice is cancelled in the same test;
 *  - parties: only the test-owned agent "Blue Lagoon Travels Pvt Ltd" and supplier "Al Khayma Desert Camp LLC" (found by exact name; missing -> skip).
 *    Real agents / reservations are only READ;
 *  - every journal / invoice / recurring journal / account created is written to a state file, and the afterAll of EVERY worker
 *    reverses / cancels / switches off whatever is still open, then posts one opposite correction journal if the net of
 *    our journals on any account is not zero (e.g. when a reversal of a reversal was wrongly accepted);
 *  - the last test checks that the journal count and the bank / income balances moved ONLY by our own (net zero) journals.
 * NEVER called here: year-end, period close / reopen / generate, revaluation POST, recurring post-due, PUT /accounts/settings, valid refund-payout / reconciliation writes.
 * Narrations / references are realistic (no test markers): "Bank interest credited - Emirates NBD <month>", reference "TT 00xxxxx".
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const TODAY = day(0);
const YEAR = Number(TODAY.slice(0, 4));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PERIOD = `${MONTHS[Number(TODAY.slice(5, 7)) - 1]} ${YEAR}`;
const NEXT_JAN = `${YEAR + 1}-01-05`;              // an open future date in the next year
const REF = 'TT ' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0');   // bank transfer reference, new per run
/** realistic narration; "what" only documents the case in the code, it is not saved */
const NAR = (_what: string) => `Bank interest credited - Emirates NBD ${PERIOD}`;
const REASON = 'Posted in error - reversed', CLEANUP = 'Entered in error';
const AED = DMC.currency.AED, USD = DMC.currency.USD;
/** account row ids: bank / receivable are known DMC ids, the others are found in the chart in beforeAll (0 = not found) */
const ACC = { bank: DMC.account.bankAED_1110, bankUsd: DMC.account.bankUSD_1120, ar: DMC.account.receivablesAgents_1200, ap: 0, re: 0, rev: 0, cost: 0 };
const CODE: Record<number, string> = {};
const AGENT_NAME = REAL_NAMES.agent[0];            // "Blue Lagoon Travels Pvt Ltd" - test-owned agent
const SUPPLIER_NAME = REAL_NAMES.supplier[0];      // "Al Khayma Desert Camp LLC" - test-owned supplier
const BLOCKED = 3;
let AGENT = 0, SUPPLIER = 0, supplierBlocked = false;
const PARTY_AGENT = DMC.agent.CornicheCorporateTravel;   // real agent: statement / balances READ only
const r2 = (n: number) => Math.round(n * 100) / 100 + 0;   // + 0 turns -0 into 0
const idOf = (j: any): number | undefined => typeof j === 'number' ? j : (j?.header?.id ?? j?.id ?? undefined);
/** the POST answer wraps the journal as { journal: { header, lines } } (seen 14 Dec on DMC) - unwrap it so ids are never missed */
const unwrap = (j: any) => (j && typeof j === 'object' && j.journal && typeof j.journal === 'object') ? j.journal : j;
const parse = (t: string) => { try { return unwrap(JSON.parse(t)); } catch { return undefined; } };
const codeOf = (a: any) => String(a?.code ?? a?.accountCode ?? '');

// ------------------------------------------------------------------ chart of accounts lookup (tree: walk .children)
async function coaFlat(api: any) {
  const flat: any[] = []; const seen = new Set<number>();
  const walk = (l: any[]) => { for (const a of l || []) { if (a?.id && !seen.has(a.id)) { seen.add(a.id); flat.push(a); } if (Array.isArray(a?.children)) walk(a.children); } };
  const tree = await (await api.get('/accounts/chartofaccounts?Page=1&PageSize=1000')).json().catch(() => []); walk(rows(tree).length ? rows(tree) : (Array.isArray(tree) ? tree : []));
  const off = await (await api.get('/accounts/chartofaccounts?Page=1&PageSize=1000&IsActive=false')).json().catch(() => []); walk(rows(off));
  return flat;
}
/** a postable account: no children, active, not a control account; first match of the preferred name patterns within the code prefix */
function pick(flat: any[], prefix: string, prefer: RegExp[]) {
  const leaves = flat.filter(a => codeOf(a).startsWith(prefix) && !(a.children?.length) && a.isActive !== false && !a.isControlAccount && !a.isBankAccount);
  for (const re of prefer) { const a = leaves.find(x => re.test(String(x.name ?? x.accountName ?? ''))); if (a) return a; }
  return undefined;
}
test.beforeAll(async ({ api }) => {
  const flat = await coaFlat(api);
  for (const a of flat) CODE[a.id] = codeOf(a);
  ACC.rev = pick(flat, '4', [/interest income|bank interest/i, /other income|miscellaneous income|sundry income/i, /income|revenue|sales/i])?.id ?? 0;
  ACC.cost = pick(flat, '5', [/cost of sales|direct cost|cost of services/i, /cost/i])?.id ?? 0;
  ACC.ap = flat.find(a => codeOf(a).startsWith('2') && !(a.children?.length) && /payable/i.test(String(a.name ?? '')) && /supplier|trade/i.test(String(a.name ?? '')))?.id
    ?? flat.find(a => codeOf(a).startsWith('2') && !(a.children?.length) && /payable/i.test(String(a.name ?? '')))?.id ?? 0;
  ACC.re = flat.find(a => /retained/i.test(String(a.name ?? '')))?.id ?? 0;
  const ag = rows(await (await api.get('/agent/agents?page=1&pageSize=1000')).json()).find((a: any) => String(a.agentName ?? '').trim() === AGENT_NAME);
  AGENT = ag?.agentId ?? ag?.id ?? 0;
  const sp = rows(await (await api.get('/supplier/suppliers?page=1&pageSize=1000')).json()).find((s: any) => String(s.name ?? '').trim() === SUPPLIER_NAME);
  SUPPLIER = sp?.id ?? 0; supplierBlocked = sp?.status === BLOCKED;
});
const needRev = () => test.skip(!ACC.rev, 'no income account (code 4xxx) found in the DMC chart of accounts');
const needAgent = () => test.skip(!AGENT, `agent "${AGENT_NAME}" not found on DMC - create it first (test-owned agent)`);

// ------------------------------------------------------------------ state file (survives worker restarts after a failed test)
const STATE = path.join(process.cwd(), 'reports', 'API', 'dmc', 'acctflows-state.json');
type State = { base?: any; journals: number[]; comp: number[]; agentInv: number[]; supplierInv: number[]; recurring: { id: number; body: any }[]; accounts: number[] };
const load = (): State => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return { journals: [], comp: [], agentInv: [], supplierInv: [], recurring: [], accounts: [] }; } };
const save = (s: State) => { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s, null, 1)); };
const track = (k: 'journals' | 'comp' | 'agentInv' | 'supplierInv' | 'accounts', id: number) => { const s = load(); s[k] = s[k] || []; if (!s[k].includes(id)) s[k].push(id); save(s); };

// ------------------------------------------------------------------ journal helpers
const line = (accountId: number, debit: number, credit: number, over: object = {}) => ({ accountId, debit, credit, description: `Bank interest - ${PERIOD}`, ...over });
const jBody = (t: string, over: object = {}) => { needRev(); return { entryDate: TODAY, narration: NAR(t), reference: REF, lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 1)], ...over }; };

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
const getJ = async (api: any, id: number) => unwrap(await (await api.get(`/accounts/journals/${id}`)).json());
/** reverse a journal of ours if it is a normal posted journal that is not reversed yet (reversals themselves are left alone) */
async function ensureReversed(api: any, id: number) {
  const j = await getJ(api, id).catch(() => undefined); const h = j?.header; if (!h) return;
  if (h.status === 1 && !h.reversedById && !h.reversalOfId) await reverseJ(api, id, { date: h.entryDate, reason: CLEANUP });
}
/** an invalid journal must be refused; if the ERP still created it, reverse it at once */
async function refusedJ(api: any, body: any) { const p = await postJ(api, body); if (p.id) await ensureReversed(api, p.id); return p; }
/** net base effect of our journals per account */
async function netOf(api: any, ids: number[]) {
  const net: Record<number, number> = {};
  for (const id of ids) { const j = await getJ(api, id).catch(() => undefined); for (const l of j?.lines || []) net[l.accountId] = r2((net[l.accountId] || 0) + l.baseDebit - l.baseCredit); }
  return net;
}
/** the most recent closed financial year (read with GET only), or undefined - DMC had none on 14 Dec 2026 */
async function closedYear(api: any) {
  for (const y of [YEAR, YEAR - 1, YEAR - 2]) { const r = await api.get(`/accounts/year-end/${y}`); if (r.status() !== 200) continue; const j = await r.json().catch(() => undefined); if (j?.closedByJournalNumber) return { year: y, ...j }; }
  return undefined;
}

// ------------------------------------------------------------------ safety net, every worker
test.afterAll(async ({ api }) => {
  const s = load();
  for (const id of s.agentInv) { const r = await api.get(`/accounts/agent-invoices/${id}`); if (r.status() === 200 && (await r.json()).status !== 2) await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: CLEANUP } }); }
  for (const id of s.supplierInv) { const r = await api.get(`/accounts/supplier-invoices/${id}`); if (r.status() === 200 && (await r.json()).status !== 2) await api.raw('POST', `/accounts/supplier-invoices/${id}/cancel`, { data: { date: TODAY, reason: CLEANUP } }); }
  for (const { id, body } of s.recurring) await api.raw('PUT', `/accounts/recurring-journals/${id}`, { data: { ...body, isActive: false } });
  for (const id of s.accounts) await api.raw('DELETE', `/accounts/chartofaccounts/${id}`);
  for (const id of [...load().journals]) await ensureReversed(api, id);
  // 14 Dec: 15 journals were posted but never tracked (answer shape changed). Sweep: any OPEN journal created after this run's baseline
  // that carries one of OUR narrations is reversed. Real journals (other narrations, or older than the baseline) are never touched.
  const base = load().base?.maxId;
  if (base) for (const x of rows(await (await api.get('/accounts/journals?page=1&pageSize=200')).json()))
    if (x.id > base && x.status === 1 && !x.reversedById && !x.reversalOfId && /^(Bank interest credited - Emirates NBD|Bank charges recovered from )/.test(String(x.narration ?? ''))) await ensureReversed(api, x.id);
  await compensate(api);
});
/** last resort: a double reversal (or any other leak) leaves a net effect -> one opposite journal, kept in its own list (never auto-reversed) */
async function compensate(api: any) {
  const net = await netOf(api, [...load().journals, ...(load().comp || [])]);
  const lines = Object.entries(net).filter(([, v]) => Math.abs(v) >= 0.01).map(([a, v]) => line(Number(a), v < 0 ? -v : 0, v > 0 ? v : 0, { description: 'Correction of duplicate reversal' }));
  if (lines.length < 2) return undefined;
  const r = await api.raw('POST', '/accounts/journals', { data: { entryDate: TODAY, narration: `Correction of duplicate reversal - Emirates NBD ${PERIOD}`, reference: REF, lines } });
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
  test('record the journal count and the bank 1110 / income balances before any posting', async ({ api }) => {
    needRev();
    const c = await jCount(api); const l1 = await ledger(api, ACC.bank); const l2 = await ledger(api, ACC.rev);
    expect(typeof c.totalCount, 'journal list has a totalCount').toBe('number');
    const maxId = Math.max(0, ...rows(await (await api.get('/accounts/journals?page=1&pageSize=200')).json()).map((x: any) => x.id));
    save({ base: { count: c.totalCount, maxId, bank: l1.closingBalance, rev: l2.closingBalance, at: new Date().toISOString() }, journals: [], comp: [], agentInv: [], supplierInv: [], recurring: [], accounts: [] });
    test.info().annotations.push({ type: 'baseline', description: JSON.stringify(load().base) + ` income account ${CODE[ACC.rev]}, cost ${CODE[ACC.cost] ?? '-'}, payable ${CODE[ACC.ap] ?? '-'}` });
  });
  test('no token -> 401 on journal list, post, reverse, reports', async ({ anon }) => {
    // the POST bodies are invalid on purpose (no lines): even a broken auth check could not post anything
    const body = { entryDate: TODAY, narration: NAR('no token'), lines: [] };
    for (const [m, p] of [['GET', '/accounts/journals'], ['POST', '/accounts/journals'], ['POST', '/accounts/journals/999999999/reverse'], ['GET', '/accounts/reports/trial-balance'], ['GET', `/accounts/reports/ledger?accountId=${ACC.bank}`], ['POST', '/accounts/recurring-journals'], ['POST', '/accounts/agent-invoices']])
      expect((await anon.raw(m, p, { data: m === 'POST' ? body : undefined })).status(), `${m} ${p}`).toBe(401);
  });
});

// ================================================================== 1. manual journal: post, read back, list, reports, edit refused, reverse
test.describe.serial('Accounts flows: manual journal Dr 1110 bank / Cr income 1.00 AED, posted and reversed', () => {
  let id: number, number: string, revId: number; const nar = `${NAR('main')} (${REF})`;
  test.afterAll(async ({ api }) => { if (id) await ensureReversed(api, id); });

  test('post a balanced journal: number JV-<year>-..., lines, base totals, period, source manual, status posted', async ({ api }) => {
    const p = await postJ(api, jBody('', { narration: nar }));
    expect(p.status, p.text.slice(0, 300)).toBe(200); id = p.id!; expect(id).toBeGreaterThan(load().base?.maxId ?? 0);
    const h = p.j.header; number = h.number;
    expect(h.number).toMatch(new RegExp(`^JV-${YEAR}-\\d{5}$`));
    expect(h).toMatchObject({ entryDate: TODAY, narration: nar, reference: REF, baseTotal: 1, status: 1, source: 1, reversalOfId: null, reversedById: null });
    expect(p.j.periodName).toBe(PERIOD);
    expect(p.j.lines.map((l: any) => [l.lineNo, l.accountCode, l.currencyCode, l.debit, l.credit, l.baseDebit, l.baseCredit, l.exchangeRate]))
      .toEqual([[1, CODE[ACC.bank], 'AED', 1, 0, 1, 0, 1], [2, CODE[ACC.rev], 'AED', 0, 1, 0, 1, 1]]);
  });
  test('read back by id gives the same journal', async ({ api }) => {
    const j = await getJ(api, id);
    expect(j.header).toMatchObject({ id, number, narration: nar, baseTotal: 1, status: 1 });
    expect(j.lines.length).toBe(2);
    expect(j.lines.reduce((s: number, l: any) => s + l.baseDebit, 0)).toBe(j.lines.reduce((s: number, l: any) => s + l.baseCredit, 0));
  });
  test('it is in the journal list and every filter that matches finds it; filters that do not match leave it out', async ({ api }) => {
    const has = async (q: string) => rows(await (await api.get(`/accounts/journals?page=1&pageSize=50&${q}`)).json()).some((x: any) => x.id === id);
    const n = encodeURIComponent(nar);
    const hit = [`search=${n}`, `number=${number}`, `narration=${n}`, `reference=${encodeURIComponent(REF)}`, `from=${TODAY}&to=${TODAY}&search=${n}`, `source=1&search=${n}`, `status=1&search=${n}`, `ledger=1&search=${n}`];
    const miss = [`from=${YEAR + 1}-01-01&to=${YEAR + 1}-01-31&search=${n}`, `source=7&search=${n}`, `status=2&search=${n}`, `ledger=2&search=${n}`, `number=JV-1999-00001`];
    const bad: string[] = [];
    for (const q of hit) if (!(await has(q))) bad.push('not found with ' + q);
    for (const q of miss) if (await has(q)) bad.push('found with ' + q);
    expect(bad).toEqual([]);
  });
  test('ledger of 1110 shows the line; running balance and closing add up; trial balance still balances', async ({ api }) => {
    const l = await ledger(api, ACC.bank, `from=${TODAY}&to=${TODAY}`);
    const mine = l.lines.filter((x: any) => x.journalEntryId === id);
    expect(mine.map((x: any) => [x.baseDebit, x.baseCredit, x.journalNumber])).toEqual([[1, 0, number]]);
    const sum = l.lines.reduce((s: number, x: any) => s + x.baseDebit - x.baseCredit, 0);
    expect(r2(l.openingBalance + sum)).toBe(r2(l.closingBalance));
    if (l.lines.length) expect(r2(l.lines[l.lines.length - 1].runningBalance)).toBe(r2(l.closingBalance));
    const t = await tb(api); expect(r2(t.totalDebit)).toBe(r2(t.totalCredit));
  });
  test('edit or delete of a posted journal is refused (no PUT / DELETE), the journal is unchanged', async ({ api }) => {
    const put = await api.raw('PUT', `/accounts/journals/${id}`, { data: jBody('edited', { narration: 'Bank interest credited - Emirates NBD (corrected)' }) });
    const del = await api.raw('DELETE', `/accounts/journals/${id}`);
    expect(isRefused(put.status()), 'PUT ' + put.status()).toBe(true); expect(isRefused(del.status()), 'DELETE ' + del.status()).toBe(true);
    expect((await getJ(api, id)).header).toMatchObject({ narration: nar, status: 1 });
  });
  test('reverse: a new journal with opposite lines, linked both ways (reversalOfId / reversedById), original marked reversed', async ({ api }) => {
    const rv = await reverseJ(api, id, { date: TODAY, reason: REASON });
    expect(rv.status, rv.text.slice(0, 300)).toBe(200); revId = rv.id!;
    expect(rv.j.header).toMatchObject({ reversalOfId: id, source: 7, status: 1, baseTotal: 1, entryDate: TODAY });
    expect(rv.j.header.narration).toContain(`Reversal of ${number}`);
    expect(rv.j.lines.map((l: any) => [l.accountCode, l.baseDebit, l.baseCredit])).toEqual([[CODE[ACC.bank], 0, 1], [CODE[ACC.rev], 1, 0]]);
    expect((await getJ(api, id)).header).toMatchObject({ status: 2, reversedById: revId });
  });
  test('reverse twice is refused (ALREADY_REVERSED), nothing new created', async ({ api }) => {
    const before = (await jCount(api)).totalCount;
    const rv = await reverseJ(api, id, { date: TODAY, reason: REASON });
    expect(rv.status, rv.text).toBe(400); expect(rv.text).toContain('ALREADY_REVERSED');
    expect((await jCount(api)).totalCount).toBe(before);
  });
  test('after the reversal our two journals net to zero on the bank and income accounts', async ({ api }) => {
    const net = await netOf(api, [id, revId]);
    expect(net[ACC.bank]).toBe(0); expect(net[ACC.rev]).toBe(0);
    const l = await ledger(api, ACC.bank, `from=${TODAY}&to=${TODAY}`);
    expect(r2(l.lines.filter((x: any) => [id, revId].includes(x.journalEntryId)).reduce((s: number, x: any) => s + x.baseDebit - x.baseCredit, 0))).toBe(0);
  });
});

// ================================================================== 2. dates, closed year, reversal rules (each test posts AND reverses)
test.describe('Accounts flows: dates, closed year and reversal rules', () => {
  test('BUG PAPI-152 (rule 8 Dec: closed year blocked): a journal dated in a closed year is refused - reversed at once if accepted', async ({ api }) => {
    const ye = await closedYear(api);
    test.skip(!ye, 'DMC has no closed financial year (checked by GET /accounts/year-end) - nothing to test, and a year is NEVER closed by a test');
    const p = await postJ(api, jBody('closed year', { entryDate: `${ye!.year}-12-15` }));
    try {
      const periods = await (await api.get(`/accounts/periods?year=${ye!.year}`)).json();
      test.info().annotations.push({ type: 'BUG', description: `POST journal dated ${ye!.year}-12-15 after year-end ${ye!.year} (${ye!.closedByJournalNumber}): HTTP ${p.status} ${p.text.slice(0, 120)}; periods generalClosed: ${periods.filter((x: any) => x.generalClosed).length}/12` });
      expect(isRefused(p.status), 'posting into a closed year must be refused').toBe(true);
      if (p.id) {
        const after = await (await api.get(`/accounts/year-end/${ye!.year}`)).json();
        test.info().annotations.push({ type: 'note', description: `year-end ${ye!.year} view after the post: closedBy ${after.closedByJournalNumber}, revenue lines ${JSON.stringify(after.lines)}` });
      }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test(`a journal dated ${NEXT_JAN} (open year, future date) goes to January ${YEAR + 1} with a JV-${YEAR + 1} number - reversed at once`, async ({ api }) => {
    const p = await postJ(api, jBody('next year', { entryDate: NEXT_JAN }));
    try {
      test.info().annotations.push({ type: 'note', description: `${NEXT_JAN}: HTTP ${p.status} ${p.text.slice(0, 160)}` });
      expect(p.status, p.text.slice(0, 200)).toBe(200);
      expect(p.j.periodName).toBe(`January ${YEAR + 1}`);
      expect(p.j.header.number, 'numbering follows the entry year').toMatch(new RegExp(`^JV-${YEAR + 1}-\\d{5}$`));
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('a reversal dated BEFORE the journal it reverses is refused', async ({ api }) => {
    const p = await postJ(api, jBody('reverse before entry', { entryDate: NEXT_JAN }));
    expect(p.status, p.text.slice(0, 200)).toBe(200);
    try {
      const rv = await reverseJ(api, p.id!, { date: TODAY, reason: REASON });
      test.info().annotations.push({ type: 'note', description: `reverse dated before entry: HTTP ${rv.status} ${rv.text.slice(0, 200)}` });
      expect(isRefused(rv.status), `reverse of a ${NEXT_JAN} journal dated ${TODAY}: HTTP ${rv.status} ${rv.text.slice(0, 200)}`).toBe(true);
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
    const rv = await reverseJ(api, p.id!, { date: TODAY, reason: REASON });
    expect(rv.status, rv.text.slice(0, 200)).toBe(200);
    const rr = await reverseJ(api, rv.id!, { date: TODAY, reason: REASON });
    test.info().annotations.push({ type: 'note', description: `reverse of a reversal: HTTP ${rr.status} ${rr.text.slice(0, 200)}` });
    if (rr.id) { // undo the leak at once: reverse the re-posting journal (or the afterAll compensation does it)
      const rrr = await reverseJ(api, rr.id, { date: TODAY, reason: CLEANUP }); if (!rrr.id) await ensureReversed(api, rr.id);
    }
    expect(isRefused(rr.status), `reverse of reversal ${rv.j.header.number}: HTTP ${rr.status} ${rr.text.slice(0, 200)}`).toBe(true);
  });
  test('the same journal reversed twice at the same time: exactly one reversal', async ({ api }) => {
    const p = await postJ(api, jBody('concurrent reverse'));
    expect(p.status, p.text.slice(0, 200)).toBe(200);
    const res = await Promise.all([1, 2, 3].map(() => reverseJ(api, p.id!, { date: TODAY, reason: REASON })));
    const ok = res.filter(r => r.status === 200);
    const bad = res.filter(r => r.status >= 500);
    if (ok.length > 1) { const cid = await compensate(api); test.info().annotations.push({ type: 'BUG', description: `${ok.length} reversals of ${p.j.header.number} accepted in parallel: ${ok.map(o => o.j.header.number).join(', ')}; original reversedById = ${(await getJ(api, p.id!)).header.reversedById}; net put back by compensation journal id ${cid}` }); }
    if (!ok.length) await ensureReversed(api, p.id!);
    expect(bad.length, 'no 500: ' + bad.map(b => b.text.slice(0, 80)).join(' | ')).toBe(0);
    expect(ok.length, `parallel reverses accepted: ${ok.map(o => o.j?.header?.number).join(', ')}`).toBe(1);
  });
  test('reverseOn before the entry date is refused', async ({ api }) => {
    const p = await refusedJ(api, jBody('reverseOn before entry', { reverseOn: day(-7) }));
    expect(isRefused(p.status), `HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
});

// ================================================================== 3. currencies and rounding (each test posts AND reverses; USD on 1120 Emirates NBD USD)
test.describe('Accounts flows: foreign currency and rounding', () => {
  const usd = (d: number, c: number) => [line(ACC.bankUsd, d, 0), line(ACC.rev, 0, c)];
  test('USD journal with rate 3.6725: base = amount x rate rounded to 2 decimals (1.00 USD -> 3.67 AED) - reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('USD header rate', { currencyId: USD, exchangeRate: 3.6725, lines: usd(1, 1) }));
    try {
      expect(p.status, p.text.slice(0, 300)).toBe(200);
      expect(p.j.lines.map((l: any) => [l.currencyCode, l.debit, l.credit, l.exchangeRate, l.baseDebit, l.baseCredit])).toEqual([['USD', 1, 0, 3.6725, 3.67, 0], ['USD', 0, 1, 3.6725, 0, 3.67]]);
      expect(p.j.header.baseTotal).toBe(3.67);
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('USD 2.45 x 3.6725 = 9.00 AED (8.997625 rounded up) - reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('USD 2.45', { currencyId: USD, exchangeRate: 3.6725, lines: usd(2.45, 2.45) }));
    try {
      expect(p.status, p.text.slice(0, 300)).toBe(200);
      expect(p.j.lines.map((l: any) => [l.baseDebit, l.baseCredit])).toEqual([[9, 0], [0, 9]]);
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('USD journal with NO rate takes the default exchange rate of the day (resolve USD->AED, Corporate Rate) - reversed at once', async ({ api }) => {
    const rate = (await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${DMC.exchangeTypeId}&from=USD&to=AED&date=${TODAY}`)).json()).rate;
    const p = await postJ(api, jBody('USD no rate', { currencyId: USD, lines: usd(1, 1) }));
    try {
      test.info().annotations.push({ type: 'note', description: `USD without rate: HTTP ${p.status} ${p.text.slice(0, 200)}` });
      expect(p.status === 200 || isRefused(p.status), 'never 500').toBe(true);
      if (p.id) { expect(p.j.lines[0].exchangeRate).toBe(rate); expect(p.j.lines[0].baseDebit).toBe(r2(rate)); }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
  test('mixed line currencies: Dr 1.00 USD @3.6725 / Cr 3.67 AED balance in base - recorded, reversed at once', async ({ api }) => {
    const p = await postJ(api, jBody('mixed currency', { lines: [line(ACC.bankUsd, 1, 0, { currencyId: USD, exchangeRate: 3.6725 }), line(ACC.rev, 0, 3.67, { currencyId: AED })] }));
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
    const p = await postJ(api, jBody('base rounding', { currencyId: USD, exchangeRate: 3.6725, lines: [line(ACC.bankUsd, 0.33, 0), line(ACC.bankUsd, 0.33, 0), line(ACC.bankUsd, 0.33, 0), line(ACC.rev, 0, 0.99)] }));
    try {
      test.info().annotations.push({ type: 'note', description: `rounding: HTTP ${p.status} ${p.text.slice(0, 400)}` });
      expect(p.status === 200 || isRefused(p.status), 'never 500').toBe(true);
      if (p.id) { const d = p.j.lines.reduce((s: number, l: any) => s + l.baseDebit, 0), c = p.j.lines.reduce((s: number, l: any) => s + l.baseCredit, 0); expect(r2(d), 'base debit = base credit').toBe(r2(c)); }
    } finally { if (p.id) await ensureReversed(api, p.id); }
  });
});

// ================================================================== 4. journals that must be refused (if one is created anyway, it is reversed at once)
test.describe('Accounts flows: journals that must be refused', () => {
  const BAD: [string, () => any][] = [
    ['unbalanced 1.00 / 0.99', () => jBody('unbalanced', { lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 0.99)] })],
    ['one line only', () => jBody('one line', { lines: [line(ACC.bank, 1, 0)] })],
    ['zero amounts on both lines', () => jBody('zero', { lines: [line(ACC.bank, 0, 0), line(ACC.rev, 0, 0)] })],
    ['negative debit / negative credit', () => jBody('negative', { lines: [line(ACC.bank, -1, 0), line(ACC.rev, 0, -1)] })],
    ['a line with debit AND credit', () => jBody('debit and credit', { lines: [line(ACC.bank, 1, 1), line(ACC.rev, 1, 1)] })],
    ['account that does not exist', () => jBody('unknown account', { lines: [line(999999999, 1, 0), line(ACC.rev, 0, 1)] })],
    ['account id 0', () => jBody('account 0', { lines: [line(0, 1, 0), line(ACC.rev, 0, 1)] })],
    ['currency that does not exist', () => jBody('unknown currency', { currencyId: 999999, exchangeRate: 1 })],
    ['line currency that does not exist', () => jBody('unknown line currency', { lines: [line(ACC.bank, 1, 0, { currencyId: 999999, exchangeRate: 1 }), line(ACC.rev, 0, 1)] })],
    ['exchange rate 0', () => jBody('rate 0', { currencyId: USD, exchangeRate: 0, lines: [line(ACC.bankUsd, 1, 0), line(ACC.rev, 0, 1)] })],
    ['exchange rate negative', () => jBody('rate -3', { currencyId: USD, exchangeRate: -3.6725, lines: [line(ACC.bankUsd, 1, 0), line(ACC.rev, 0, 1)] })],
    ['amount 1e15', () => jBody('huge', { lines: [line(ACC.bank, 1e15, 0), line(ACC.rev, 0, 1e15)] })],
    ['amount as text', () => jBody('text amount', { lines: [line(ACC.bank, 'abc' as any, 0), line(ACC.rev, 0, 'abc' as any)] })],
    ['no entry date', () => { const b: any = jBody('no date'); delete b.entryDate; return b; }],
    ['entry date 0001-01-01', () => jBody('year 1', { entryDate: '0001-01-01' })],
    ['entry date 9999-12-31', () => jBody('year 9999', { entryDate: '9999-12-31' })],
    ['entry date 2026-02-30', () => jBody('feb 30', { entryDate: '2026-02-30' })],
    ['entry date in a year with no periods (2030)', () => jBody('no period', { entryDate: '2030-06-01' })],
    ['party type 99', () => jBody('party 99', { lines: [line(ACC.ar, 1, 0, { partyType: 99, partyId: AGENT || 999999999 }), line(ACC.rev, 0, 1)] })],
    ['agent party that does not exist', () => jBody('unknown party', { lines: [line(ACC.ar, 1, 0, { partyType: 1, partyId: 999999999 }), line(ACC.rev, 0, 1)] })],
    ['branch that does not exist', () => jBody('unknown branch', { lines: [line(ACC.bank, 1, 0, { branchId: 999999 }), line(ACC.rev, 0, 1)] })],
    ['department that does not exist', () => jBody('unknown department', { lines: [line(ACC.bank, 1, 0, { departmentId: 999999 }), line(ACC.rev, 0, 1)] })],
    ['21 lines of 0.05 vs 1 line of 1.00 (unbalanced by 0.05)', () => jBody('many lines', { lines: [...Array.from({ length: 21 }, () => line(ACC.bank, 0.05, 0)), line(ACC.rev, 0, 1)] })],
  ];
  for (const [label, body] of BAD) test(`refused: ${label}`, async ({ api }) => {
    const p = await refusedJ(api, body());
    expect(p.status, `never 500: ${p.text.slice(0, 160)}`).toBeLessThan(500);
    expect(isRefused(p.status), `must be refused, got HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
  test('base currency (AED) with rate 5: refused, or saved with rate 1 (base = amount) - reversed at once if accepted', async ({ api }) => {
    const p = await refusedJ(api, jBody('AED rate 5', { currencyId: AED, exchangeRate: 5 }));
    expect(p.status).toBeLessThan(500);
    if (p.status === 200) expect(p.j.lines.map((l: any) => [l.exchangeRate, l.baseDebit, l.baseCredit])).toEqual([[1, 1, 0], [1, 0, 1]]);
  });
  for (const [label, n] of [['5000 characters', 5000], ['1 MB', 1024 * 1024]] as [string, number][]) test(`BUG PAPI-154 (rule 8 Dec: limit prompt): narration of ${label} is refused with a limit message, reversed at once if accepted`, async ({ api }) => {
    const nar = NAR('long') + ' ' + 'N'.repeat(n);
    const p = await refusedJ(api, jBody('long', { narration: nar }));
    expect(p.status, 'never 500').toBeLessThan(500);
    if (p.status === 200) test.info().annotations.push({ type: 'BUG', description: `narration of ${nar.length} chars accepted and silently cut to ${p.j.header.narration.length} chars (no max-length error)` });
    expect(isRefused(p.status), 'over-limit narration must be refused with a message, not silently cut').toBe(true);
  });
  test('same account on both sides (Dr 1110 / Cr 1110): recorded (QUESTION - a no-op journal), reversed at once if accepted', async ({ api }) => {
    const p = await refusedJ(api, jBody('same account', { lines: [line(ACC.bank, 1, 0), line(ACC.bank, 0, 1)] }));
    test.info().annotations.push({ type: 'QUESTION', description: `Dr 1110 / Cr 1110: HTTP ${p.status} ${p.text.slice(0, 160)}` });
    expect(p.status).toBeLessThan(500);
  });
  test('receivable control account 1200 with no party: recorded (QUESTION), reversed at once if accepted', async ({ api }) => {
    const p = await refusedJ(api, jBody('control no party', { lines: [line(ACC.ar, 1, 0), line(ACC.rev, 0, 1)] }));
    test.info().annotations.push({ type: 'QUESTION', description: `Dr 1200 (control) without party: HTTP ${p.status} ${p.text.slice(0, 160)}` });
    expect(p.status).toBeLessThan(500);
  });
  test('an inactive account is refused (own account "Petty Cash - Old Deira Office", switched off, then posted to)', async ({ api }) => {
    needRev();
    // one realistic test-owned account, found by name and reused (stays inactive); created only the first time
    const NAME = 'Petty Cash - Old Deira Office', CODE_NEW = '11901';
    const flat = await coaFlat(api);
    let acc = flat.find((a: any) => String(a.name ?? '').trim() === NAME); let accId: number | undefined = acc?.id;
    if (!accId) {
      test.skip(flat.some((a: any) => codeOf(a) === CODE_NEW), `code ${CODE_NEW} is already used by another account on DMC - pick a free code`);
      const bank = await (await api.get(`/accounts/chartofaccounts/${ACC.bank}`)).json();
      const c = await api.raw('POST', '/accounts/chartofaccounts', { data: { code: CODE_NEW, name: NAME, classification: bank.classification, groupId: bank.groupId, branchIds: bank.branchIds ?? [], departmentIds: bank.departmentIds ?? [], currencyIds: [AED], isControlAccount: false, isBankAccount: false, isIcAccount: false, isActive: true } });
      const ct = await c.text(); accId = idOf(parse(ct));
      test.skip(!accId, `could not create the account to switch off: HTTP ${c.status()} ${ct.slice(0, 160)}`);
      track('accounts', accId!);
      expect((await api.raw('DELETE', `/accounts/chartofaccounts/${accId}`)).status()).toBe(204);
    } else if ((await (await api.get(`/accounts/chartofaccounts/${accId}`)).json()).isActive) {
      expect((await api.raw('DELETE', `/accounts/chartofaccounts/${accId}`)).status()).toBe(204);
    }
    expect((await (await api.get(`/accounts/chartofaccounts/${accId}`)).json()).isActive).toBe(false);
    const p = await refusedJ(api, jBody('inactive account', { lines: [line(accId!, 1, 0), line(ACC.rev, 0, 1)] }));
    expect(isRefused(p.status), `posting to an inactive account: HTTP ${p.status} ${p.text.slice(0, 200)}`).toBe(true);
  });
  test('bodies that are not objects / lines null never give a 500 and create nothing', async ({ api }) => {
    const before = (await jCount(api)).totalCount;
    for (const raw of ['', '{', '[]', 'null', '"x"', `{"entryDate":"${TODAY}","lines":null}`, `{"entryDate":"${TODAY}","lines":[null,null]}`, `{"entryDate":"${TODAY}","lines":"x"}`])
      expect((await api.raw('POST', '/accounts/journals', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
    expect((await jCount(api)).totalCount).toBe(before);
  });
  test('reverse: unknown id 404, id 0 / -1 / text refused, bad date refused, never 500', async ({ api }) => {
    expect((await api.raw('POST', '/accounts/journals/999999999/reverse', { data: { date: TODAY, reason: CLEANUP } })).status()).toBe(404);
    expect((await api.raw('POST', '/accounts/journals/999999999/reverse', { data: { date: TODAY } })).status(), 'no reason -> 400 (Reason is required)').toBe(400);
    for (const bad of ['0', '-1', 'abc']) { const s = (await api.raw('POST', `/accounts/journals/${bad}/reverse`, { data: { date: TODAY, reason: CLEANUP } })).status(); expect(isRefused(s), `${bad}: ${s}`).toBe(true); }
    const s = (await api.raw('POST', '/accounts/journals/999999999/reverse', { data: { date: 'abc', reason: CLEANUP } })).status(); expect(isRefused(s), 'bad date ' + s).toBe(true);
  });
  test('the year-end journal of a closed year is only READ here: still posted, not reversed', async ({ api }) => {
    const ye = await closedYear(api);
    test.skip(!ye, 'DMC has no closed financial year - no year-end journal to read');
    expect((await getJ(api, ye!.closedByJournalId)).header).toMatchObject({ number: ye!.closedByJournalNumber, source: 10, status: 1, reversedById: null });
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
  test('trial balance of a closed year includes the year-end close (retained earnings credited), excludeYearEnd leaves it out', async ({ api }) => {
    const ye = await closedYear(api);
    test.skip(!ye, 'DMC has no closed financial year - no year-end close in any trial balance');
    test.skip(!ACC.re, 'no retained earnings account found in the DMC chart of accounts');
    const q = `from=${ye!.year}-01-01&to=${ye!.year}-12-31`;
    const a = await tb(api, q), b = await tb(api, q + '&excludeYearEnd=true');
    const re = (t: any) => t.rows.find((x: any) => x.accountCode === CODE[ACC.re])?.closingBalance ?? 0;
    expect(re(a)).toBeLessThan(0); expect(re(b)).toBe(0);
  });
  for (const k of ['bank', 'rev', 'ar'] as const) test(`ledger of the ${k} account: opening + lines = closing, running balance ends on closing, same closing as the trial balance`, async ({ api }) => {
    const acc = ACC[k]; test.skip(!acc, `no ${k} account found in the DMC chart of accounts`);
    const l = await ledger(api, acc); const t = await tb(api);
    const sum = l.lines.reduce((s: number, x: any) => s + x.baseDebit - x.baseCredit, 0);
    expect(r2(l.openingBalance + sum)).toBe(r2(l.closingBalance));
    if (l.lines.length) expect(r2(l.lines[l.lines.length - 1].runningBalance)).toBe(r2(l.closingBalance));
    expect(r2(t.rows.find((x: any) => x.accountId === acc)?.closingBalance ?? 0)).toBe(r2(l.closingBalance));
  });
  test(`party statement of agent ${PARTY_AGENT} (Corniche Corporate Travel, read-only): opening + debit - credit = closing per currency and lines add up; same as party balances and ageing`, async ({ api }) => {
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
  test('ageing: every row buckets + unapplied = balance; party balances total = receivable 1200 balance in base', async ({ api }) => {
    const ag = await (await api.get(`/accounts/reports/ageing?partyType=1&asOf=${TODAY}`)).json();
    const bad = ag.rows.filter((x: any) => r2(x.notDue + x.days1To30 + x.days31To60 + x.days61To90 + x.over90 + x.unapplied) !== r2(x.balance)).map((x: any) => x.partyName);
    expect(bad, 'bucket sum != balance').toEqual([]);
    const pb = await (await api.get(`/accounts/reports/party-balances?partyType=1&asOf=${TODAY}`)).json();
    const ar = await ledger(api, ACC.ar, `from=2026-01-01&to=${TODAY}`);
    test.info().annotations.push({ type: 'note', description: `sum party baseBalance ${r2(pb.reduce((s: number, x: any) => s + x.baseBalance, 0))} vs 1200 closing ${ar.closingBalance}` });
    expect(r2(pb.reduce((s: number, x: any) => s + x.baseBalance, 0)), 'agents sub-ledger = 1200 control account').toBe(r2(ar.closingBalance));
  });
  test('ageing without asOf: refused with a clear message (no 0001-01-01 report)', async ({ api }) => {
    const r = await api.get('/accounts/reports/ageing?partyType=1'); expect(r.status()).toBe(400); expect(await r.text()).toContain('asOf');
  });
  test(`a manual receivable posting to the own agent "${AGENT_NAME}" shows on the party statement and nets out after the reversal`, async ({ api }) => {
    needAgent();
    const q = `partyType=1&partyId=${AGENT}&from=2026-01-01&to=2027-12-31`;
    const closing = async () => (await (await api.get(`/accounts/reports/party-statement?${q}`)).json()).currencies.find((c: any) => c.currencyCode === 'AED')?.closing ?? 0;
    const before = await closing();
    const p = await postJ(api, jBody('agent party', { narration: `Bank charges recovered from ${AGENT_NAME} - ${PERIOD}`, lines: [line(ACC.ar, 1, 0, { partyType: 1, partyId: AGENT, description: 'Bank charges recovered' }), line(ACC.rev, 0, 1, { description: 'Bank charges recovered' })] }));
    try {
      expect(p.status, p.text.slice(0, 200)).toBe(200);
      expect(p.j.lines[0]).toMatchObject({ partyType: 1, partyId: AGENT });
      expect(r2(await closing())).toBe(r2(before + 1));
    } finally { if (p.id) await ensureReversed(api, p.id); }
    expect(r2(await closing())).toBe(r2(before));
  });
  test('reservation statement of a real invoiced reservation (read-only): documents match the agent invoices, totals add up', async ({ api }) => {
    const anyInv = rows(await (await api.get('/accounts/agent-invoices?page=1&pageSize=50')).json()).find((i: any) => i.reservationId);
    test.skip(!anyInv, 'no agent invoice linked to a reservation on DMC yet');
    const RES = anyInv.reservationId;
    const st = await (await api.get(`/reservations/${RES}/statement`)).json();
    const inv = rows(await (await api.get(`/accounts/agent-invoices?reservationId=${RES}&page=1&pageSize=50`)).json());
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
  test(`year-end ${YEAR} view (read-only): closed-by journal shown only for a closed year; profit = revenue - expenses`, async ({ api }) => {
    const y = await (await api.get(`/accounts/year-end/${YEAR}`)).json();
    const ye = await closedYear(api);
    if (ye && ye.year === YEAR) expect(y).toMatchObject({ closedByJournalId: ye.closedByJournalId, closedByJournalNumber: ye.closedByJournalNumber });
    else expect(y.closedByJournalId ?? null, `${YEAR} is open on DMC: no closing journal`).toBeNull();
    expect(r2(y.revenue - y.expenses)).toBe(r2(y.profit));
  });
  test('profit and loss / balance sheet / general ledger: which report endpoints exist (recorded)', async ({ api }) => {
    const found: string[] = [];
    for (const p of ['/accounts/reports/profit-and-loss', '/accounts/reports/balance-sheet', '/accounts/reports/general-ledger', '/accounts/reports/pnl']) found.push(`${p} -> ${(await api.get(`${p}?from=2026-01-01&to=2026-12-31`)).status()}`);
    test.info().annotations.push({ type: 'note', description: 'not in swagger-8dec: ' + found.join('; ') });
  });
});

// ================================================================== 6. recurring journals: one INACTIVE template, never run
const REC_POOL = ['Monthly interest credit - Emirates NBD', 'Monthly interest credit - Emirates NBD USD', 'Monthly interest credit - Mashreq EUR', 'Monthly interest credit - HDFC INR',
  'Quarterly interest credit - Emirates NBD', 'Monthly cashback credit - Emirates NBD card', 'Quarterly interest credit - Mashreq EUR', 'Half-yearly interest credit - Emirates NBD'];
const recNames = async (api: any) => new Set<string>((await (await api.get('/accounts/recurring-journals')).json()).map((x: any) => String(x.name ?? '').trim()));
test.describe.serial('Accounts flows: recurring journal (inactive template, never run)', () => {
  let id: number; let body: any; let name: string;
  const rec = (over: object = {}) => ({ name, narration: NAR('recurring'), reference: REF, dayOfMonth: 28, startDate: '2030-01-01', endDate: '2030-02-01', isActive: false, lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 1)], ...over });
  test('create an inactive template, it is listed inactive, no journal is posted', async ({ api }) => {
    needRev();
    const used = await recNames(api); const free = REC_POOL.find(n => !used.has(n) && !used.has(`${n} (revised)`));
    test.skip(!free, 'every realistic template name is already used on DMC (inactive templates of earlier runs) - add names to REC_POOL');
    name = free!;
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
    body = rec({ name: `${name} (revised)`, dayOfMonth: 15 }); const r = await api.raw('PUT', `/accounts/recurring-journals/${id}`, { data: body });
    expect(r.status(), await r.text()).toBeLessThan(300);
    const s = load(); s.recurring = s.recurring.map(x => x.id === id ? { id, body } : x); save(s);
    const mine = (await (await api.get('/accounts/recurring-journals')).json()).find((x: any) => x.id === id);
    expect(mine).toMatchObject({ name: `${name} (revised)`, dayOfMonth: 15, isActive: false });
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
  /** realistic name made unique by the run's bank reference, so a wrongly saved row can be found and switched off */
  const rec = (i: number, over: object = {}) => ({ name: `Interest credit schedule ${REF}/${i}`, narration: NAR('recurring bad'), dayOfMonth: 10, startDate: '2030-01-01', isActive: false, lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 1)], ...over });
  const BAD: [string, () => any][] = [['unbalanced lines', () => rec(1, { lines: [line(ACC.bank, 1, 0), line(ACC.rev, 0, 2)] })], ['no lines', () => rec(2, { lines: [] })], ['day of month 0', () => rec(3, { dayOfMonth: 0 })], ['day of month 32', () => rec(4, { dayOfMonth: 32 })], ['end date before start date', () => rec(5, { endDate: '2029-01-01' })], ['empty name', () => rec(6, { name: '' })], ['unknown account', () => rec(7, { lines: [line(999999999, 1, 0), line(ACC.rev, 0, 1)] })], ['negative amounts', () => rec(8, { lines: [line(ACC.bank, -1, 0), line(ACC.rev, 0, -1)] })]];
  for (const [label, mk] of BAD) test(`recurring refused: ${label}`, async ({ api }) => {
    needRev(); const b = mk();
    const r = await api.raw('POST', '/accounts/recurring-journals', { data: b }); const t = await r.text();
    if (r.status() < 300) { const mine = (await (await api.get('/accounts/recurring-journals')).json()).find((x: any) => x.name === b.name); if (mine) { const s = load(); s.recurring.push({ id: mine.id, body: b }); save(s); } }
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
  });
});

// ================================================================== 7. agent / supplier invoices on the test-owned parties, cancelled in the same test
const SVC = 'Meet and assist service - DXB Terminal 3';
test.describe(`Accounts flows: agent invoice on the own agent "${AGENT_NAME}", cancelled in the same test`, () => {
  test('create 1.00 AED invoice for the own agent -> journal Dr 1200 (party) / Cr income; cancel -> reversal journal, statement back; credit note recorded (KAN-222)', async ({ api }) => {
    needAgent(); needRev();
    const body = { agentId: AGENT, invoiceDate: TODAY, dueDate: TODAY, currencyId: AED, notes: `${SVC} - ${PERIOD}`, lines: [{ description: SVC, netAmount: 1, taxAmount: 0, accountId: ACC.rev }] };
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: body }); const t = await r.text(); const j = parse(t); const id = r.status() < 300 ? idOf(j) : undefined;
    if (id) track('agentInv', id);
    expect(r.status(), t.slice(0, 300)).toBe(200);
    let inv: any;
    try {
      inv = await (await api.get(`/accounts/agent-invoices/${id}`)).json();
      if (inv.journalEntryId) track('journals', inv.journalEntryId);
      expect(inv).toMatchObject({ kind: 1, agentId: AGENT, totalAmount: 1, status: 1, currencyCode: 'AED' });
      expect(inv.number).toMatch(new RegExp(`^INV-${YEAR}-\\d{5}$`));
      const jv = await getJ(api, inv.journalEntryId);
      expect(jv.lines.map((l: any) => [l.accountCode, l.baseDebit, l.baseCredit, l.partyId ?? null])).toEqual([[CODE[ACC.ar], 1, 0, AGENT], [CODE[ACC.rev], 0, 1, null]]);
      // a credit note bigger than the invoice must be refused
      const cn = await api.raw('POST', `/accounts/agent-invoices/${id}/credit-notes`, { data: { creditDate: TODAY, notes: 'Credit for service not provided', lines: [{ description: SVC, netAmount: 5, taxAmount: 0 }] } });
      const cnt = await cn.text(); const cnId = cn.status() < 300 ? idOf(parse(cnt)) : undefined;
      if (cnId) { track('agentInv', cnId); await api.raw('POST', `/accounts/agent-invoices/${cnId}/cancel`, { data: { date: TODAY, reason: CLEANUP } }); }
      expect.soft(isRefused(cn.status()), `credit note 5.00 on a 1.00 invoice: HTTP ${cn.status()} ${cnt.slice(0, 160)}`).toBe(true);
    } finally {
      const c = await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'Raised in error - cancelled' } }); const ct = await c.text();
      expect(c.status(), ct.slice(0, 300)).toBeLessThan(300);
    }
    const after = await (await api.get(`/accounts/agent-invoices/${id}`)).json();
    expect(after.status).toBe(2);
    const orig = await getJ(api, inv.journalEntryId);
    expect(orig.header.reversedById, 'cancel reverses the invoice journal').toBeTruthy(); track('journals', orig.header.reversedById);
    expect((await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'Raised in error - cancelled' } })).status(), 'cancel twice').toBeGreaterThanOrEqual(400);
    const credit = rows(await (await api.get(`/accounts/agent-invoices?agentId=${AGENT}&page=1&pageSize=50`)).json()).filter((x: any) => x.originalInvoiceId === id);
    test.info().annotations.push({ type: 'note', description: `KAN-222 (known): credit notes after cancel = ${credit.length}; cancel only reverses journal ${orig.header.number} with ${orig.header.reversedById}` });
  });
  test('cancelled reservations are offered in "uninvoiced" with the full amount to invoice (QUESTION, read-only)', async ({ api }) => {
    const un = await (await api.get('/accounts/agent-invoices/uninvoiced')).json();
    const cancelled: string[] = [];
    for (const u of un.slice(0, 15)) { const r = await (await api.get(`/reservations/${u.reservationId}`)).json(); if (/cancel/i.test(r?.status?.name || '')) cancelled.push(`${u.reservationRef} (${r.status.name}) toInvoice ${u.toInvoice}`); }
    test.info().annotations.push({ type: 'QUESTION', description: 'cancelled reservations in uninvoiced: ' + (cancelled.join('; ') || 'none') });
    expect(Array.isArray(un)).toBe(true);
  });
  const L = (over: object = {}) => [{ description: SVC, netAmount: 1, taxAmount: 0, ...over }];
  // [label, body, needs the own agent]
  const BAD: [string, () => any, boolean][] = [
    ['no agent and no reservation', () => ({ invoiceDate: TODAY, currencyId: AED, lines: L() }), false],
    ['agent that does not exist', () => ({ agentId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: L() }), false],
    ['reservation that does not exist', () => ({ reservationId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: L() }), false],
    ['no lines', () => ({ agentId: AGENT, invoiceDate: TODAY, currencyId: AED, lines: [] }), true],
    ['line amount 0', () => ({ agentId: AGENT, invoiceDate: TODAY, currencyId: AED, lines: L({ netAmount: 0 }) }), true],
    ['line amount negative', () => ({ agentId: AGENT, invoiceDate: TODAY, currencyId: AED, lines: L({ netAmount: -1 }) }), true],
    ['currency that does not exist', () => ({ agentId: AGENT, invoiceDate: TODAY, currencyId: 999999, lines: L() }), true],
    ['due date before invoice date', () => ({ agentId: AGENT, invoiceDate: TODAY, dueDate: '2026-01-01', currencyId: AED, lines: L() }), true],
    ['account that does not exist', () => ({ agentId: AGENT, invoiceDate: TODAY, currencyId: AED, lines: L({ accountId: 999999999 }) }), true],
    ['tax that does not exist', () => ({ agentId: AGENT, invoiceDate: TODAY, currencyId: AED, lines: L({ taxId: 999999999 }) }), true],
  ];
  for (const [label, mk, own] of BAD) test(`agent invoice refused: ${label}`, async ({ api }) => {
    if (own) needAgent();
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: mk() }); const t = await r.text(); const id = r.status() < 300 ? idOf(parse(t)) : undefined;
    if (id) { track('agentInv', id); await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: CLEANUP } }); }
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
  });
});

const SUP_LINE = 'Desert camp dinner - 2 adults';
test.describe(`Accounts flows: supplier invoice on the own supplier "${SUPPLIER_NAME}", cancelled in the same test`, () => {
  test('BUG PAPI-153 (rule 8 Dec): supplier invoice for a BLOCKED supplier is refused; if accepted -> journal Dr cost / Cr payable checked, cancelled at once', async ({ api }) => {
    test.skip(!SUPPLIER, `supplier "${SUPPLIER_NAME}" not found on DMC (test-owned supplier)`);
    test.skip(!supplierBlocked, `supplier "${SUPPLIER_NAME}" is not Blocked on DMC - this check needs a Blocked supplier (never invoice an active supplier here)`);
    test.skip(!ACC.cost || !ACC.ap, 'no cost (5xxx) or payable (2xxx) account found in the DMC chart of accounts');
    const body = { supplierId: SUPPLIER, supplierReference: `AKD/${YEAR}/${String(Math.floor(Math.random() * 1e4)).padStart(4, '0')}`, invoiceDate: TODAY, dueDate: TODAY, currencyId: AED, notes: `${SUP_LINE} - ${PERIOD}`, lines: [{ description: SUP_LINE, netAmount: 1, taxAmount: 0, accountId: ACC.cost }] };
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
      expect(inv).toMatchObject({ supplierId: SUPPLIER, totalAmount: 1, status: 1 });
      const jv = await getJ(api, inv.journalEntryId);
      expect(jv.lines.map((l: any) => [l.accountCode, l.baseDebit, l.baseCredit]).sort()).toEqual([[CODE[ACC.ap], 0, 1], [CODE[ACC.cost], 1, 0]].sort());
      // same supplier reference twice must be refused (duplicate supplier bill)
      const d = await api.raw('POST', '/accounts/supplier-invoices', { data: body }); const dt = await d.text(); const did = d.status() < 300 ? idOf(parse(dt)) : undefined;
      if (did) { track('supplierInv', did); await api.raw('POST', `/accounts/supplier-invoices/${did}/cancel`, { data: { date: TODAY, reason: CLEANUP } }); }
      expect.soft(isRefused(d.status()), `same supplier reference twice: HTTP ${d.status()} ${dt.slice(0, 160)}`).toBe(true);
    } finally {
      const c = await api.raw('POST', `/accounts/supplier-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'Booked in error - cancelled' } });
      expect(c.status(), (await c.text()).slice(0, 200)).toBeLessThan(300);
    }
    const orig = await getJ(api, inv.journalEntryId);
    expect(orig.header.reversedById, 'cancel reverses the supplier invoice journal').toBeTruthy(); track('journals', orig.header.reversedById);
  });
  const L = (over: object = {}) => [{ description: SUP_LINE, netAmount: 1, taxAmount: 0, ...over }];
  const BAD: [string, () => any, boolean][] = [
    ['supplier that does not exist', () => ({ supplierId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: L() }), false],
    ['no lines', () => ({ supplierId: SUPPLIER, invoiceDate: TODAY, currencyId: AED, lines: [] }), true],
    ['amount negative', () => ({ supplierId: SUPPLIER, invoiceDate: TODAY, currencyId: AED, lines: L({ netAmount: -1 }) }), true],
    ['amount 0', () => ({ supplierId: SUPPLIER, invoiceDate: TODAY, currencyId: AED, lines: L({ netAmount: 0 }) }), true],
    ['currency that does not exist', () => ({ supplierId: SUPPLIER, invoiceDate: TODAY, currencyId: 999999, lines: L() }), true],
    ['reservation that does not exist', () => ({ supplierId: SUPPLIER, reservationId: 999999999, invoiceDate: TODAY, currencyId: AED, lines: L() }), true],
  ];
  for (const [label, mk, own] of BAD) test(`supplier invoice refused: ${label}`, async ({ api }) => {
    if (own) test.skip(!SUPPLIER, `supplier "${SUPPLIER_NAME}" not found on DMC (test-owned supplier)`);
    const r = await api.raw('POST', '/accounts/supplier-invoices', { data: mk() }); const t = await r.text(); const id = r.status() < 300 ? idOf(parse(t)) : undefined;
    if (id) { track('supplierInv', id); await api.raw('POST', `/accounts/supplier-invoices/${id}/cancel`, { data: { date: TODAY, reason: CLEANUP } }); }
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 200)}`).toBe(true);
  });
});

// ================================================================== 8. bank reconciliation, refund payouts, unposted money: reads + invalid input
test.describe('Accounts flows: bank reconciliation, refund payouts, unposted money (reads + invalid input)', () => {
  test('bank reconciliation of 1110: shape, book balance = ledger of 1110 in AED, statementDate default is not 0001-01-01', async ({ api }) => {
    const b = await (await api.get(`/accounts/bank-reconciliation?accountId=${ACC.bank}&currencyId=${AED}&statementDate=${TODAY}`)).json();
    expect(b).toMatchObject({ accountId: ACC.bank, currencyCode: 'AED' });
    const l = await ledger(api, ACC.bank, `from=2026-01-01&to=${TODAY}`);
    expect(r2(b.bookBalance), 'book balance = ledger closing').toBe(r2(l.closingBalance));
    const d = await (await api.get(`/accounts/bank-reconciliation?accountId=${ACC.bank}`)).json();
    expect(d.statementDate, 'default statement date').not.toBe('0001-01-01');
  });
  test('bank reconciliation of a NON-bank account (income) is refused', async ({ api }) => {
    needRev();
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
      ['PUT', `/accounts/bank-reconciliation/${ACC.bank}/cleared`, { lineIds: [999999999999], clearedOn: TODAY }],   // line id that cannot exist: nothing can be cleared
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
    for (const p of ['complete', 'fail']) { const r = await api.raw('POST', `/accounts/refund-payouts/11111111-1111-1111-1111-111111111111/${p}`, { data: { reference: REF, reason: 'Duplicate payout request' } }); expect(r.status(), p).toBe(404); }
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
    const a = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${DMC.exchangeTypeId}&from=USD&to=AED&date=${TODAY}`)).json();
    const b = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${DMC.exchangeTypeId}&from=AED&to=USD&date=${TODAY}`)).json();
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
    const p = await (await api.get(`/accounts/revaluation/preview?asOf=${TODAY}&exchangeTypeId=${DMC.exchangeTypeId}`)).json();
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
    test.info().annotations.push({ type: 'note', description: `closed periods: ${p.filter((x: any) => x.generalClosed || x.receivableClosed || x.payableClosed).map((x: any) => x.name).join(', ') || 'none'}` });
  });
});

// ================================================================== 10. end check
test.describe('Accounts flows: end check', () => {
  test('only our own journals were added and they net to zero; bank 1110 and income balances moved only by others', async ({ api }) => {
    const s = load(); test.skip(!s.base, 'no baseline in this run'); needRev();
    for (const id of s.journals) await ensureReversed(api, id);
    const mine = [...load().journals, ...(load().comp || [])];
    const c = await jCount(api); const l1 = await ledger(api, ACC.bank); const l2 = await ledger(api, ACC.rev);
    // journals of other people posted during the run (DMC is the live company)
    const after = rows(await (await api.get(`/accounts/journals?page=1&pageSize=200`)).json()).filter((x: any) => x.id > s.base.maxId);
    const others = after.filter((x: any) => !mine.includes(x.id));
    const otherNet: Record<number, number> = await netOf(api, others.map((x: any) => x.id));
    const net = await netOf(api, mine);
    test.info().annotations.push({ type: 'note', description: `start ${JSON.stringify(s.base)}; now count ${c.totalCount}, 1110 ${l1.closingBalance}, income ${l2.closingBalance}; ours ${mine.length} journals (${mine.join(',')}); others ${others.map((x: any) => x.number).join(',') || 'none'}` });
    expect(Object.values(net).filter(v => Math.abs(v) >= 0.01), 'our journals net to zero on every account').toEqual([]);
    expect(c.totalCount, 'journal count = start + ours + others').toBe(s.base.count + mine.length + others.length);
    expect(r2(l1.closingBalance), '1110 back to start (+ others)').toBe(r2(s.base.bank + (otherNet[ACC.bank] || 0)));
    expect(r2(l2.closingBalance), 'income back to start (+ others)').toBe(r2(s.base.rev + (otherNet[ACC.rev] || 0)));
  });
});
