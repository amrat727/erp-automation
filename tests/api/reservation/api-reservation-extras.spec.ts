import { test, expect, rows } from '../_helpers/api-fixtures';
import { AG, agentBody, allAgents, APPROVED, ONHOLD } from '../_helpers/agent-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

/*
 * Reservation API EXTRAS (8 Dec build) - quote workflow, quote + reservation itinerary (manual lines), travellers, money transactions,
 * documents (incl. the new e-mail log endpoints), payment link, feedback form, amendments, statement, status transitions.
 * SAVES data (and posts real receipts that are voided at once): off unless ALLOW_DMC_WRITES=1 (read-only checks: api-reservation-extras-reads.spec.ts).
 * SAFETY: only the realistic agent "Gulf Horizon Tours LLC" (found by name and reused, kept Approved) and the quotes / reservations made here are written to.
 *   - every receipt posted here is VOIDED in the same test (accounting is live: the void must reverse the journal); afterAll voids anything left
 *   - the reservations made here end Cancelled, the quotes made here are deleted (switched off); the agent is kept (a realistic record, reused next run)
 *   - status 13 below was an inactive status in Sandbox - check what 13 is on DMC before the first approved run
 *   - e-mail / retry / attachment / feedback-send endpoints are called ONLY with unknown ids (nothing can be sent)
 *   - real reservations / amendments are only READ (GET)
 * Itinerary kinds seen on real data: 2 = hotel, 3 = excursion / activity, 4 = transfer; 1 and 5 = other manual kinds. Transaction types: 1 receipt,
 * 2 refund, 3 supplier payment, 4 supplier refund; mode 2 + a bank account is what posts a journal.
 * DMC accounts (13 Dec): bank 1110 "Emirates NBD - AED Current Account", receivable 1200 "Trade Receivables - Agents". The journal codes below are
 * what DMC's chart SHOULD give (bank debit, agent receivable credit) - confirm them on the first approved run.
 */
skipUnlessWritesAllowed();
const isRefused = (s: number) => s >= 400 && s < 500;
const AGENT_NAME = 'Gulf Horizon Tours LLC', BANK_CODE = '1110', AR_CODE = '1200';
/** DMC ids, read at the start (no fixed Sandbox ids) */
let aedId: number, exTypeId: number, bankAccId: number, arAccId: number;
const GUESTS = ['Mehta', 'Kapoor', 'Fernandes', 'Al Suwaidi', 'Rao', 'Iyer', 'Siddiqui', 'Petrov'];
const guest = () => GUESTS[Math.floor(Math.random() * GUESTS.length)];
const note = (d: string) => test.info().annotations.push({ type: 'note', description: d });
const resIds: number[] = [], quoteIds: number[] = [];
let agentId: number;
const U = 999999999;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };
const quoteBody = (over: object = {}) => ({ date: '2026-12-01', agentId, currencyId: aedId, name: `${guest()} family - Dubai, 4 nights`, source: 1, exchangeTypeId: exTypeId, isSic: false, contactPersonName: 'Ravi Menon', configurations: [{ groupIndex: 1, type: 1, count: 2 }], isActive: true, ...over });
const resBody = (over: object = {}) => ({ arrivalDate: '2027-03-01', departureDate: '2027-03-05', agentId, currencyId: aedId, name: `${guest()} family - Dubai, 1-5 Mar 2027`, exchangeTypeId: exTypeId, isGroupBooking: false, itinerarySource: 1, reservationFor: 'Arjun Mehta', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true, ...over });
const mkQuote = async (api: any) => { const r = await api.raw('POST', '/quotes', { data: quoteBody() }); const t = await r.text(); const id = idOf(t); if (!id) throw new Error('QA quote not created: ' + r.status() + ' ' + t.slice(0, 200)); quoteIds.push(id); return id as number; };
const mkRes = async (api: any) => { const r = await api.raw('POST', '/reservations', { data: resBody() }); const t = await r.text(); const id = idOf(t); if (!id) throw new Error('QA reservation not created: ' + r.status() + ' ' + t.slice(0, 200)); resIds.push(id); return id as number; };
/** v1.0.2 rule CANCEL_SERVICES_FIRST: every line is cancelled (charge 0) before the reservation itself */
const cancel = async (api: any, id: number) => {
  for (const x of (await json(await api.get(`/reservations/${id}/itinerary`))) || []) if (x.status?.name !== 'Cancelled') await api.raw('PUT', `/reservations/${id}/itinerary/${x.id}/status`, { data: { statusId: DMC.status.Cancelled, cancellationCharge: 0 } });
  return api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: DMC.status.Cancelled } });
};
/** a manual (non-contracted) itinerary line. NOTE: "payload" must be sent - without it the API answers 500 (see the bug test) */
const item = (over: object = {}) => ({ kind: 5, serviceDate: '2027-03-02', serviceEndDate: '2027-03-03', description: 'Dhow dinner cruise, Dubai Marina', providerName: 'Arabian Dunes', adultCount: 2, childCount: 0, infantCount: 0, amount: 100, currency: 'AED', payload: {}, ...over });
const pricing = (over: object = {}) => ({ amount: 100, currency: 'AED', focCount: 0, taxScheme: 0, sellTaxAmount: 0, discountType: 0, discountValue: 0, discountAmount: 0, cost: 80, costTaxAmount: 0, markupType: 0, markupValue: 0, commissionType: 0, commissionValue: 0, commissionAmount: 0, commissionDue: 3, ...over });
const receipt = (over: object = {}) => ({ type: 1, mode: 2, amount: 1, currency: 'AED', transactionDate: '2026-12-08', accountId: bankAccId, reference: 'TT 0045821', notes: 'Advance from agent', ...over });
const json = async (r: any) => { try { return await r.json(); } catch { return null; } };
const payable = async (api: any, id: number) => Number((await (await api.get(`/reservations/${id}/payment-link`)).json()).amount);
const voidAll = async (api: any, id: number) => { for (const t of (await json(await api.get(`/reservations/${id}/transactions`))) || []) if (!t.isVoided) await api.raw('PUT', `/reservations/${id}/transactions/${t.id}/void`, { data: { reason: 'Entered in error' } }); };
/** one shared QA record per key for the parameterised refusal checks (keeps the run small); reset per worker */
const shared: Record<string, Promise<any>> = {};
const once = <T>(k: string, fn: () => Promise<T>): Promise<T> => (shared[k] ??= fn());
const sharedQuoteLine = (api: any) => once('qline', async () => { const q = await mkQuote(api); const j = await json(await api.raw('POST', `/quotes/${q}/itinerary`, { data: item() })); return { q, line: j.id as number }; });
const sharedResLine = (api: any) => once('rline', async () => { const r = await mkRes(api); const j = await json(await api.raw('POST', `/reservations/${r}/itinerary`, { data: item() })); return { r, line: j.id as number }; });
const sharedPax = (api: any) => once('pax', async () => { const r = await mkRes(api); const d = await (await api.get(`/reservations/${r}`)).json(); return `/reservations/${r}/configurations/${d.configurations[0].id}/travelers`; });
/** post a transaction; if it was accepted, void it at once (so a check that "must be refused" never leaves money behind) */
const tryTx = async (api: any, id: number, body: object) => {
  const r = await api.raw('POST', `/reservations/${id}/transactions`, { data: body }); const t = await r.text(); const tid = r.status() < 300 ? idOf(t) : undefined;
  if (tid) await api.raw('PUT', `/reservations/${id}/transactions/${tid}/void`, { data: { reason: 'Entered in error' } });
  return { status: r.status(), text: t };
};

test.beforeAll(async ({ api }) => {
  const me = await (await api.get('/auth/me')).json();
  aedId = rows(await (await api.get('/core/application/currencies?page=1&pageSize=300')).json()).find((c: any) => (c.code ?? c.currencyCode) === 'AED').id;
  const ex = await (await api.get('/accounts/exchangetypes')).json(); exTypeId = (rows(ex).length ? rows(ex) : ex)[0].id;
  const coa = await (await api.get('/accounts/chartofaccounts')).json(); const flat: any[] = [];
  const walk = (l: any[]) => { for (const a of l) { flat.push(a); if (a.children) walk(a.children); } }; walk(rows(coa).length ? rows(coa) : coa);
  const acc = (code: string) => { const a = flat.find((x: any) => String(x.code ?? x.accountCode) === code); if (!a) throw new Error('account ' + code + ' not in the chart'); return a.id as number; };
  bankAccId = acc(BANK_CODE); arAccId = acc(AR_CODE);
  // one realistic agent, found by name and reused; created (then approved) only the first time
  const found = (await allAgents(api)).find((a: any) => String(a.agentName).trim() === AGENT_NAME);
  if (found) { agentId = found.agentId ?? found.id; return; }
  const like = await (await api.get(`${AG}/${(await allAgents(api))[0].agentId}`)).json();   // copy country / channel / segment from an existing agent
  const body = agentBody(AGENT_NAME, { email: 'reservations@gulfhorizontours.example', defaultCountryId: like.defaultCountryId, salesChannelId: like.salesChannelId, segment: like.segment, clientType: like.clientType ?? 0, exchangeTypeId: exTypeId, defaultCurrencyId: aedId, accountManagerUserId: me.userId, status: ONHOLD });
  const r = await api.raw('POST', AG, { data: body }); const j = await json(r); agentId = j?.agentId ?? j?.id;
  if (!agentId) throw new Error('agent not created: ' + r.status() + ' ' + JSON.stringify(j).slice(0, 200));
  await api.raw('PUT', `${AG}/${agentId}`, { data: { ...body, status: APPROVED } });
});
test.afterAll(async ({ api }) => {
  for (const id of resIds) { await voidAll(api, id); await cancel(api, id); }
  for (const id of quoteIds) await api.raw('DELETE', `/quotes/${id}`);
});

// ================================================================== QuoteWorkflow
test.describe.serial('resextra: quote workflow (versions, restore, publish, stage, status) on a QA quote', () => {
  let q: number, line: number, v1: number;
  test('a manual line unblocks publishing; the line is listed', async ({ api }) => {
    q = await mkQuote(api);
    expect((await (await api.get(`/quotes/${q}`)).json()).publishBlockedReason).toBeTruthy();
    const a = await api.raw('POST', `/quotes/${q}/itinerary`, { data: item() }); const j = await json(a);
    expect(a.status(), JSON.stringify(j)).toBe(201); line = j.id;
    expect((await (await api.get(`/quotes/${q}/itinerary`)).json()).map((x: any) => x.id)).toContain(line);
    expect((await (await api.get(`/quotes/${q}`)).json()).publishBlockedReason).toBeNull();
  });
  test('versions: a new quote has none; a version is created with its remarks, number 1 and the line count', async ({ api }) => {
    const l0 = await (await api.get(`/quotes/${q}/versions`)).json(); expect(Array.isArray(l0)).toBe(true); expect(l0.length).toBe(0);
    const r = await api.raw('POST', `/quotes/${q}/versions`, { data: { remarks: 'First proposal sent to the agent' } }); const v = await json(r);
    expect(r.status(), JSON.stringify(v)).toBeLessThan(300);
    expect(v).toMatchObject({ number: 1, remarks: 'First proposal sent to the agent', lineCount: 1 }); v1 = v.id;
    const l1 = await (await api.get(`/quotes/${q}/versions`)).json(); expect(l1.map((x: any) => x.id)).toContain(v1);
    expect((await (await api.get(`/quotes/${q}`)).json()).versionNumber).toBe(1);
  });
  test('restore: change the line price, restore version 1 (save current first) -> old price back, and the current state is kept as a new version', async ({ api }) => {
    const p = await api.raw('PUT', `/quotes/${q}/itinerary/${line}/pricing`, { data: pricing({ amount: 250, cost: 200 }) });
    expect(p.status(), await p.text()).toBeLessThan(300);
    expect(Number((await (await api.get(`/quotes/${q}/itinerary`)).json()).find((x: any) => x.id === line)?.amount)).toBe(250);
    const before = (await (await api.get(`/quotes/${q}/versions`)).json()).length;
    const r = await api.raw('POST', `/quotes/${q}/versions/${v1}/restore`, { data: { saveCurrentFirst: true } }); const t = await r.text();
    note('restore v1: HTTP ' + r.status() + ' ' + t.slice(0, 200));
    expect(r.status(), t.slice(0, 200)).toBeLessThan(300);
    const lines = await (await api.get(`/quotes/${q}/itinerary`)).json();
    expect(lines.length, 'one line after the restore').toBe(1);
    expect(Number(lines[0].amount), 'the price of version 1 (100) is back').toBe(100);
    line = lines[0].id;
    expect((await (await api.get(`/quotes/${q}/versions`)).json()).length, 'saveCurrentFirst keeps the current state as a version').toBe(before + 1);
  });
  test('restore / versions with ids that do not exist: 404, never 500', async ({ api }) => {
    const res: string[] = [];
    for (const [m, p, d] of [['POST', `/quotes/${q}/versions/${U}/restore`, { saveCurrentFirst: false }], ['POST', `/quotes/${U}/versions/${v1}/restore`, { saveCurrentFirst: false }], ['GET', `/quotes/${U}/versions`, undefined], ['POST', `/quotes/${U}/versions`, { remarks: 'x' }], ['POST', `/quotes/${q}/versions/0/restore`, { saveCurrentFirst: false }], ['POST', `/quotes/${q}/versions/-1/restore`, { saveCurrentFirst: false }]] as [string, string, any][]) {
      const r = await api.raw(m, p, d ? { data: d } : undefined); if (r.status() !== 404) res.push(`${m} ${p} -> ${r.status()} ${(await r.text()).slice(0, 120)}`);
    }
    expect(res).toEqual([]);
  });
  test('version remarks: 5000 characters and a body that is not JSON never give a 500', async ({ api }) => {
    const r = await api.raw('POST', `/quotes/${q}/versions`, { data: { remarks: 'R'.repeat(5000) } }); note('remarks 5000 -> ' + r.status());
    expect(r.status()).toBeLessThan(500);
    for (const raw of ['{', '[]', '"x"', '{"remarks":5}']) expect((await api.raw('POST', `/quotes/${q}/versions`, { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
  test('publish: stage becomes Published with a publish time; a second publish is refused', async ({ api }) => {
    const r = await api.raw('POST', `/quotes/${q}/publish`); const d = await json(r);
    expect(r.status(), JSON.stringify(d).slice(0, 200)).toBeLessThan(300);
    expect(d).toMatchObject({ stage: 2, stageLabel: 'Published' }); expect(d.publishedAt).toBeTruthy();
    const again = await api.raw('POST', `/quotes/${q}/publish`); note('publish twice -> ' + again.status() + ' ' + (await again.text()).slice(0, 150));
    expect(isRefused(again.status()), 'publishing an already published quote: HTTP ' + again.status()).toBe(true);
  });
  test('stage: every stage value is recorded; stage values outside the list are refused', async ({ api }) => {
    const seen: string[] = [];
    for (const s of [1, 2, 3, 4, 5, 6, 7]) { const r = await api.raw('POST', `/quotes/${q}/stage`, { data: { stage: s } }); const j = await json(r); seen.push(`${s}:${r.status()} ${r.status() >= 300 ? (j?.errorCode ?? '') : '-> ' + j?.stageLabel}`); expect(r.status(), 'stage ' + s).toBeLessThan(500); }
    note('stage matrix after publish: ' + seen.join(' | '));
    for (const s of [0, -1, 8, 99, 'x', null]) expect(isRefused((await api.raw('POST', `/quotes/${q}/stage`, { data: { stage: s } })).status()), 'stage ' + s).toBe(true);
  });
  test('status: quote statuses Quoted / Accepted are saved; unknown and non-quote ids (Confirmed) are refused', async ({ api }) => {
    for (const s of [DMC.status.Quoted, DMC.status.Accepted]) {
      const r = await api.raw('PUT', `/quotes/${q}/status`, { data: { statusId: s } }); const t = await r.text();
      note(`quote status ${s} -> ${r.status()} ${t.slice(0, 120)}`);
      expect(r.status(), `status ${s}: ${t.slice(0, 150)}`).toBeLessThan(300);
      expect((await (await api.get(`/quotes/${q}`)).json()).status.id).toBe(s);
    }
    const bad: string[] = [];
    for (const s of [DMC.status.Confirmed, 999, 0, -1, 2147483647]) { const r = await api.raw('PUT', `/quotes/${q}/status`, { data: { statusId: s } }); if (!isRefused(r.status())) bad.push(`${s} -> ${r.status()}`); }
    expect(bad, 'a reservation-only status (Confirmed) / unknown ids must be refused on a quote').toEqual([]);
  });
  test('status / publish / stage on a quote that does not exist: 404', async ({ api }) => {
    const out: string[] = [];
    for (const [m, p, d] of [['PUT', `/quotes/${U}/status`, { statusId: 3 }], ['POST', `/quotes/${U}/publish`, undefined], ['POST', `/quotes/${U}/stage`, { stage: 4 }]] as [string, string, any][]) {
      const r = await api.raw(m, p, d ? { data: d } : undefined); if (r.status() !== 404) out.push(`${m} ${p} -> ${r.status()}`);
    }
    expect(out).toEqual([]);
  });
  test('no token: versions, publish, stage and status are refused with 401', async ({ anon }) => {
    for (const [m, p] of [['GET', `/quotes/${q}/versions`], ['POST', `/quotes/${q}/versions`], ['POST', `/quotes/${q}/publish`], ['POST', `/quotes/${q}/stage`], ['PUT', `/quotes/${q}/status`], ['POST', `/quotes/${q}/versions/1/restore`]]) expect((await anon.raw(m, p, { data: {} })).status(), `${m} ${p}`).toBe(401);
  });
});

test('resextra: restore of a quote version with an empty body never gives a 500', async ({ api }) => {
  const q = await mkQuote(api); await api.raw('POST', `/quotes/${q}/itinerary`, { data: item() });
  const v = await json(await api.raw('POST', `/quotes/${q}/versions`, { data: { remarks: 'Revised hotel' } }));
  const r = await api.raw('POST', `/quotes/${q}/versions/${v.id}/restore`, { data: '', headers: { 'content-type': 'application/json' } });
  expect(r.status(), (await r.text()).slice(0, 200)).toBeLessThan(500);
});

// ================================================================== QuoteItinerary
test.describe('resextra: quote itinerary manual lines', () => {
  test('every manual kind 1..5 can be added, read back and deleted', async ({ api }) => {
    const q = await mkQuote(api); const out: string[] = [];
    for (const k of [1, 2, 3, 4, 5]) {
      const a = await api.raw('POST', `/quotes/${q}/itinerary`, { data: item({ kind: k, description: 'Manual service ' + k }) }); const j = await json(a);
      out.push(`${k}:${a.status()}`);
      if (a.status() === 201) { expect(j).toMatchObject({ kind: k, amount: 100, adultCount: 2, currency: 'AED' }); expect((await api.raw('DELETE', `/quotes/${q}/itinerary/${j.id}`)).status()).toBeLessThan(300); }
    }
    note('quote manual kinds: ' + out.join(' '));
    expect(out.every(x => x.endsWith(':201'))).toBe(true);
    expect((await (await api.get(`/quotes/${q}/itinerary`)).json()).length, 'all deleted').toBe(0);
  });
  test('pricing: the saved sell and cost come back; a new line\'s cost defaults to its amount', async ({ api }) => {
    const q = await mkQuote(api); const j = await json(await api.raw('POST', `/quotes/${q}/itinerary`, { data: item({ amount: 120 }) }));
    expect(Number(j.cost), 'cost of a new manual line').toBe(120);
    const p = await api.raw('PUT', `/quotes/${q}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 300, cost: 210 }) }); expect(p.status(), await p.text()).toBeLessThan(300);
    const back = (await (await api.get(`/quotes/${q}/itinerary`)).json())[0];
    expect([Number(back.amount), Number(back.cost)]).toEqual([300, 210]);
  });
  const pricingBad: [string, object][] = [
    ['sell amount -50', { amount: -50 }], ['cost -10', { cost: -10 }], ['sell amount 1e15', { amount: 1e15 }], ['cost 1e15', { cost: 1e15 }], ['currency that does not exist', { currency: 'ZZZ' }],
    ['discount type 9', { discountType: 9 }], ['markup type 9', { markupType: 9 }], ['tax scheme 9', { taxScheme: 9 }], ['commission due 9', { commissionDue: 9 }], ['FOC -1', { focCount: -1 }],
    ['discount amount bigger than the sell amount', { discountType: 0, discountAmount: 500, discountValue: 500 }], ['discount 150 %', { discountType: 1, discountValue: 150 }], ['sell tax id that does not exist', { sellTaxId: U }], ['contract that does not exist', { serviceContractId: U }],
  ];
  for (const [label, over] of pricingBad) test(`quote line pricing refused: ${label}`, async ({ api }) => {
    const { q, line } = await sharedQuoteLine(api);
    const r = await api.raw('PUT', `/quotes/${q}/itinerary/${line}/pricing`, { data: pricing(over) }); const t = await r.text();
    if (r.status() < 300) await api.raw('PUT', `/quotes/${q}/itinerary/${line}/pricing`, { data: pricing() });
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
  });
  test('BUG PAPI-155 (rule 8 Dec: cost never above sell): quote line pricing sell 50 / cost 90 refused; sell 0 recorded', async ({ api }) => {
    const q = await mkQuote(api); const j = await json(await api.raw('POST', `/quotes/${q}/itinerary`, { data: item() }));
    const z = await api.raw('PUT', `/quotes/${q}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 0, cost: 0 }) });
    const loss = await api.raw('PUT', `/quotes/${q}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 50, cost: 90 }) });
    note(`sell 0 / cost 0 -> ${z.status()}; sell 50 / cost 90 -> ${loss.status()}`);
    expect(z.status()).toBeLessThan(500); expect(isRefused(loss.status()), 'cost above sell must be refused').toBe(true);
  });
  const addBad: [string, object][] = [
    ['kind 0', { kind: 0 }], ['kind 6', { kind: 6 }], ['kind 99', { kind: 99 }], ['amount -5', { amount: -5 }], ['amount 1e15', { amount: 1e15 }], ['end before start', { serviceDate: '2027-03-05', serviceEndDate: '2027-03-01' }],
    ['service date not a date', { serviceDate: 'abc' }], ['adults -1', { adultCount: -1 }], ['children -1', { childCount: -1 }], ['0 people', { adultCount: 0, childCount: 0, infantCount: 0 }], ['currency that does not exist', { currency: 'ZZZ' }],
    ['description of 5000 characters', { description: 'D'.repeat(5000) }], ['option of a line that does not exist', { optionOfId: U }],
  ];
  for (const [label, over] of addBad) test(`quote line add refused: ${label}`, async ({ api }) => {
    const { q } = await sharedQuoteLine(api);
    const r = await api.raw('POST', `/quotes/${q}/itinerary`, { data: item(over) }); const t = await r.text(); const nid = r.status() < 300 ? idOf(t) : undefined;
    if (nid) await api.raw('DELETE', `/quotes/${q}/itinerary/${nid}`);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
  });
  test('quote line ids that do not exist: pricing / delete / add on unknown quote are 404', async ({ api }) => {
    const q = await mkQuote(api); const out: string[] = [];
    for (const [m, p, d] of [['PUT', `/quotes/${q}/itinerary/${U}/pricing`, pricing()], ['DELETE', `/quotes/${q}/itinerary/${U}`, undefined], ['POST', `/quotes/${U}/itinerary`, item()], ['GET', `/quotes/${U}/itinerary`, undefined]] as [string, string, any][]) {
      const r = await api.raw(m, p, d ? { data: d } : undefined); if (r.status() !== 404) out.push(`${m} ${p} -> ${r.status()}`);
    }
    expect(out).toEqual([]);
  });
  test('a line of quote A cannot be priced or deleted through quote B', async ({ api }) => {
    const a = await mkQuote(api), b = await mkQuote(api); const j = await json(await api.raw('POST', `/quotes/${a}/itinerary`, { data: item() }));
    const p = await api.raw('PUT', `/quotes/${b}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 999 }) }); const d = await api.raw('DELETE', `/quotes/${b}/itinerary/${j.id}`);
    expect([isRefused(p.status()), isRefused(d.status())], `pricing ${p.status()} delete ${d.status()}`).toEqual([true, true]);
    const back = (await (await api.get(`/quotes/${a}/itinerary`)).json()).find((x: any) => x.id === j.id);
    expect(back, 'line still on quote A').toBeTruthy(); expect(Number(back.amount)).toBe(100);
  });
});

test('resextra BUG: quote itinerary add without "payload" gives HTTP 500 instead of saving or a 400', async ({ api }) => {
  const q = await mkQuote(api); const { payload, ...noPayload } = item() as any;
  const r = await api.raw('POST', `/quotes/${q}/itinerary`, { data: noPayload }); const t = await r.text();
  expect(r.status(), t.slice(0, 200)).toBeLessThan(500);
});

// ================================================================== ReservationItinerary
test.describe('resextra: reservation itinerary manual lines and totals', () => {
  test('totals: two lines (100 + 50) -> payable 150; repricing to 175 -> 225; deleting the 50 line -> 175', async ({ api }) => {
    const r = await mkRes(api); expect(await payable(api, r)).toBe(0);
    const a = await json(await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ amount: 100 }) }));
    const b = await json(await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ kind: 1, amount: 50, description: 'Airport meet and greet' }) }));
    expect(a?.id && b?.id).toBeTruthy();
    const list = await (await api.get(`/reservations/${r}/itinerary`)).json();
    const sum = list.reduce((s: number, x: any) => s + Number(x.amount), 0);
    expect(sum).toBe(150); expect(await payable(api, r), 'payable = sum of the lines').toBe(sum);
    expect((await api.raw('PUT', `/reservations/${r}/itinerary/${a.id}/pricing`, { data: pricing({ amount: 175, cost: 120 }) })).status()).toBeLessThan(300);
    expect(await payable(api, r)).toBe(225);
    expect((await api.raw('DELETE', `/reservations/${r}/itinerary/${b.id}`)).status()).toBeLessThan(300);
    expect(await payable(api, r)).toBe(175);
    const left = await (await api.get(`/reservations/${r}/itinerary`)).json();
    expect(left.map((x: any) => x.id)).toEqual([a.id]); expect([Number(left[0].amount), Number(left[0].cost)]).toEqual([175, 120]);
  });
  test('every manual kind 1..5 can be added and deleted; new lines are Pending', async ({ api }) => {
    const r = await mkRes(api); const out: string[] = [];
    for (const k of [1, 2, 3, 4, 5]) {
      const a = await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ kind: k }) }); const j = await json(a); out.push(`${k}:${a.status()}`);
      if (a.status() === 201) { expect(j.status?.name).toBe('Pending'); expect((await api.raw('DELETE', `/reservations/${r}/itinerary/${j.id}`)).status()).toBeLessThan(300); }
    }
    note('reservation manual kinds: ' + out.join(' '));
    expect(out.every(x => x.endsWith(':201'))).toBe(true);
    expect(await payable(api, r)).toBe(0);
  });
  const addBad: [string, object][] = [
    ['kind 0', { kind: 0 }], ['kind 99', { kind: 99 }], ['amount -5', { amount: -5 }], ['amount 1e15', { amount: 1e15 }], ['end before start', { serviceDate: '2027-03-04', serviceEndDate: '2027-03-02' }],
    ['adults -1', { adultCount: -1 }], ['currency that does not exist', { currency: 'ZZZ' }],
    ['description of 5000 characters', { description: 'D'.repeat(5000) }], ['source quote line that does not exist', { sourceQuoteItineraryItemId: U }],
  ];
  for (const [label, over] of addBad) test(`reservation line add refused: ${label}`, async ({ api }) => {
    const { r } = await sharedResLine(api);
    const a = await api.raw('POST', `/reservations/${r}/itinerary`, { data: item(over) }); const t = await a.text(); const nid = a.status() < 300 ? idOf(t) : undefined;
    if (nid) await api.raw('DELETE', `/reservations/${r}/itinerary/${nid}`);
    expect(isRefused(a.status()), `HTTP ${a.status()} ${t.slice(0, 160)}`).toBe(true);
  });
  test('rule questions (recorded): quote line in 1990, reservation line with 0 people / 50 people on a 2-person booking', async ({ api }) => {
    const { q } = await sharedQuoteLine(api); const { r } = await sharedResLine(api); const out: string[] = [];
    for (const [l, path, d] of [['quote line 1990', `/quotes/${q}/itinerary`, item({ serviceDate: '1990-01-01', serviceEndDate: '1990-01-02' })], ['reservation line 0 people', `/reservations/${r}/itinerary`, item({ adultCount: 0, childCount: 0, infantCount: 0 })], ['reservation line 50 adults', `/reservations/${r}/itinerary`, item({ adultCount: 50 })]] as [string, string, any][]) {
      const a = await api.raw('POST', path, { data: d }); const t = await a.text(); out.push(`${l} -> ${a.status()}`); const nid = a.status() < 300 ? idOf(t) : undefined; if (nid) await api.raw('DELETE', `${path}/${nid}`);
      expect(a.status(), l).toBeLessThan(500);
    }
    note(out.join(' | '));
  });
  test('reservation line dated outside the stay (before arrival / after departure) is recorded (rule question)', async ({ api }) => {
    const r = await mkRes(api);
    const before = await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ serviceDate: '2027-01-10', serviceEndDate: '2027-01-11' }) });
    const after = await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ serviceDate: '2027-06-10', serviceEndDate: '2027-06-11' }) });
    note(`line before arrival -> ${before.status()}; line after departure -> ${after.status()} (stay 2027-03-01..05)`);
    expect(before.status()).toBeLessThan(500); expect(after.status()).toBeLessThan(500);
  });
  const pricingBad: [string, object][] = [['sell -50', { amount: -50 }], ['cost -10', { cost: -10 }], ['sell 1e15', { amount: 1e15 }], ['currency ZZZ', { currency: 'ZZZ' }], ['markup type 9', { markupType: 9 }], ['discount bigger than the sell', { discountAmount: 500, discountValue: 500 }]];
  for (const [label, over] of pricingBad) test(`reservation line pricing refused: ${label} (payable unchanged)`, async ({ api }) => {
    const { r, line } = await sharedResLine(api);
    const p = await api.raw('PUT', `/reservations/${r}/itinerary/${line}/pricing`, { data: pricing(over) }); const t = await p.text();
    const after = await payable(api, r);
    if (p.status() < 300) await api.raw('PUT', `/reservations/${r}/itinerary/${line}/pricing`, { data: pricing() });
    expect(isRefused(p.status()), `HTTP ${p.status()} ${t.slice(0, 160)}`).toBe(true);
    expect(after).toBe(100);
  });
  test('BUG PAPI-155 (rule 8 Dec: cost never above sell): reservation line pricing sell 50 / cost 90 refused; sell 0 recorded', async ({ api }) => {
    const r = await mkRes(api); const j = await json(await api.raw('POST', `/reservations/${r}/itinerary`, { data: item() }));
    const z = await api.raw('PUT', `/reservations/${r}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 0, cost: 0 }) });
    const loss = await api.raw('PUT', `/reservations/${r}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 50, cost: 90 }) });
    note(`reservation sell 0 -> ${z.status()}; sell 50 / cost 90 -> ${loss.status()}`);
    expect(z.status()).toBeLessThan(500); expect(isRefused(loss.status()), 'cost above sell must be refused').toBe(true);
  });
  test('reservation line ids that do not exist: 404; a line of reservation A is not reachable through reservation B', async ({ api }) => {
    const a = await mkRes(api), b = await mkRes(api); const j = await json(await api.raw('POST', `/reservations/${a}/itinerary`, { data: item() })); const out: string[] = [];
    for (const [m, p, d] of [['PUT', `/reservations/${a}/itinerary/${U}/pricing`, pricing()], ['DELETE', `/reservations/${a}/itinerary/${U}`, undefined], ['POST', `/reservations/${U}/itinerary`, item()], ['GET', `/reservations/${U}/itinerary`, undefined]] as [string, string, any][]) {
      const r = await api.raw(m, p, d ? { data: d } : undefined); if (r.status() !== 404) out.push(`${m} ${p} -> ${r.status()}`);
    }
    const p = await api.raw('PUT', `/reservations/${b}/itinerary/${j.id}/pricing`, { data: pricing({ amount: 999 }) }); const d = await api.raw('DELETE', `/reservations/${b}/itinerary/${j.id}`);
    if (!isRefused(p.status())) out.push('cross pricing -> ' + p.status()); if (!isRefused(d.status())) out.push('cross delete -> ' + d.status());
    expect(out).toEqual([]);
    expect(await payable(api, a)).toBe(100);
  });
});

test('resextra BUG: reservation itinerary add without "payload" gives HTTP 500 instead of saving or a 400', async ({ api }) => {
  const r = await mkRes(api); const { payload, ...noPayload } = item() as any;
  const a = await api.raw('POST', `/reservations/${r}/itinerary`, { data: noPayload }); const t = await a.text();
  const it = await (await api.get(`/reservations/${r}/itinerary`)).json(); for (const x of it) await api.raw('DELETE', `/reservations/${r}/itinerary/${x.id}`);
  expect(a.status(), t.slice(0, 200)).toBeLessThan(500);
});
test('resextra BUG: reservation itinerary add with only {"kind":1} gives HTTP 500 instead of a 400', async ({ api }) => {
  const r = await mkRes(api);
  const a = await api.raw('POST', `/reservations/${r}/itinerary`, { data: { kind: 1 } }); const t = await a.text();
  expect(a.status(), t.slice(0, 200)).toBeLessThan(500);
});

// ================================================================== PaxTraveler
test.describe('resextra: travellers on a QA reservation', () => {
  test('add lead + guest, edit one, delete one; the list follows', async ({ api }) => {
    const r = await mkRes(api); const d = await (await api.get(`/reservations/${r}`)).json(); const base = `/reservations/${r}/configurations/${d.configurations[0].id}/travelers`;
    const lead = await api.raw('POST', base, { data: { type: 1, title: 'Mr', firstName: 'Arjun', lastName: 'Mehta', age: 40, isLead: true, email: 'arjun.mehta@example.invalid', phone: '+971500000000' } });
    expect(lead.status(), await lead.text()).toBeLessThan(300);
    const g = await api.raw('POST', base, { data: { type: 1, title: 'Ms', firstName: 'Priya', lastName: 'Mehta', age: 35, isLead: false } }); expect(g.status(), await g.text()).toBeLessThan(300);
    const list = await (await api.get(base)).json(); expect(list.length).toBe(2);
    const guest = list.find((t: any) => t.firstName === 'Priya');
    const put = await api.raw('PUT', `${base}/${guest.id}`, { data: { type: 1, title: 'Mrs', firstName: 'Priyanka', lastName: 'Mehta', age: 36, isLead: false, dateOfBirth: '1990-05-05' } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    expect((await (await api.get(base)).json()).find((t: any) => t.id === guest.id)).toMatchObject({ firstName: 'Priyanka', title: 'Mrs' });
    expect((await api.raw('DELETE', `${base}/${guest.id}`)).status()).toBeLessThan(300);
    expect((await (await api.get(base)).json()).map((t: any) => t.firstName)).toEqual(['Arjun']);   // only the lead Arjun Mehta is left
  });
  const bad: [string, object][] = [
    ['type 2 (not in the type list 1/3/4)', { type: 2 }], ['type 0', { type: 0 }], ['child (type 3) aged 40', { type: 3, age: 40 }], ['infant (type 4) aged 10', { type: 4, age: 10 }],
    ['last name empty', { lastName: '' }], ['first name only spaces', { firstName: '   ' }],
    ['e-mail not valid', { email: 'not-an-email' }], ['phone with letters', { phone: 'abc!!' }], ['date of birth not a date', { dateOfBirth: 'abc' }], ['age 2147483647', { age: 2147483647 }], ['title of 300 characters', { title: 'T'.repeat(300) }],
  ];
  for (const [label, over] of bad) test(`traveller refused: ${label}`, async ({ api }) => {
    const base = await sharedPax(api);
    const a = await api.raw('POST', base, { data: { type: 1, title: 'Mr', firstName: 'Kabir', lastName: 'Mehta', age: 30, isLead: false, ...over } }); const t = await a.text(); const nid = a.status() < 300 ? idOf(t) : undefined;
    if (nid) await api.raw('DELETE', `${base}/${nid}`);
    expect(isRefused(a.status()), `HTTP ${a.status()} ${t.slice(0, 160)}`).toBe(true);
  });
  test('traveller: adult aged 3 refused (BUG PAPI-156, rule 8 Dec: adult 18+); html / digits first name recorded', async ({ api }) => {
    const base = await sharedPax(api); const out: string[] = [];
    for (const [l, over] of [['adult aged 3', { age: 3 }], ['html first name', { firstName: '<script>alert(1)</script>' }], ['digits first name', { firstName: '12345' }]] as [string, any][]) {
      const a = await api.raw('POST', base, { data: { type: 1, title: 'Mr', firstName: 'Kabir', lastName: 'Mehta', age: 30, isLead: false, ...over } }); const t = await a.text(); out.push(`${l} -> ${a.status()}`);
      const nid = a.status() < 300 ? idOf(t) : undefined; if (nid) await api.raw('DELETE', `${base}/${nid}`);
      expect(a.status(), l).toBeLessThan(500);
      if (l === 'adult aged 3') expect.soft(isRefused(a.status()), 'adult under 18 must be refused').toBe(true);
    }
    note(out.join(' | '));
  });
  test('traveller ids that do not exist: PUT / DELETE 404; a room of another reservation is not reachable', async ({ api }) => {
    const a = await mkRes(api), b = await mkRes(api);
    const da = await (await api.get(`/reservations/${a}`)).json(), db = await (await api.get(`/reservations/${b}`)).json();
    const ba = `/reservations/${a}/configurations/${da.configurations[0].id}/travelers`; const out: string[] = [];
    const t = { type: 1, title: 'Mr', firstName: 'Kabir', lastName: 'Mehta', age: 30, isLead: false };
    for (const [m, p, d] of [['PUT', `${ba}/${U}`, t], ['DELETE', `${ba}/${U}`, undefined], ['GET', `/reservations/${U}/configurations/${da.configurations[0].id}/travelers`, undefined], ['POST', `/reservations/${a}/configurations/${db.configurations[0].id}/travelers`, t], ['GET', `/reservations/${a}/configurations/${db.configurations[0].id}/travelers`, undefined]] as [string, string, any][]) {
      const r = await api.raw(m, p, d ? { data: d } : undefined); if (!isRefused(r.status())) out.push(`${m} ${p} -> ${r.status()}`); else if (r.status() !== 404) note(`${m} ${p} -> ${r.status()}`);
    }
    expect(out).toEqual([]);
    expect((await (await api.get(`/reservations/${b}/configurations/${db.configurations[0].id}/travelers`)).json()).length, 'nothing landed in reservation B').toBe(0);
  });
  test('no token: travellers list and add are refused with 401', async ({ api, anon }) => {
    const r = await mkRes(api); const d = await (await api.get(`/reservations/${r}`)).json(); const base = `/reservations/${r}/configurations/${d.configurations[0].id}/travelers`;
    expect((await anon.raw('GET', base)).status()).toBe(401); expect((await anon.raw('POST', base, { data: { type: 1, firstName: 'A', lastName: 'B', age: 30 } })).status()).toBe(401);
  });
});

// ================================================================== ReservationTransactions + statement
test.describe('resextra: money transactions on a QA reservation (every receipt voided in the same test)', () => {
  test('receipt 1 AED: posted to 1200 Bank / 1100 AR, statement and payable follow; the void reverses the journal and the totals', async ({ api }) => {
    const r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ amount: 100 }) });
    expect(await (await api.get(`/reservations/${r}/transactions`)).json()).toEqual([]);
    const p = await api.raw('POST', `/reservations/${r}/transactions`, { data: receipt() }); const tx = await json(p);
    try {
      expect(p.status(), JSON.stringify(tx).slice(0, 200)).toBeLessThan(300);
      expect(tx).toMatchObject({ type: 1, mode: 2, amount: 1, currency: 'AED', accountId: bankAccId, isVoided: false });
      expect(tx.journalEntryId, 'accounting is set up: the receipt must post a journal').toBeTruthy();
      const je = await (await api.get(`/accounts/journals/${tx.journalEntryId}`)).json();
      expect(je.header.reservationId).toBe(r);
      const dr = je.lines.reduce((s: number, l: any) => s + Number(l.debit), 0), cr = je.lines.reduce((s: number, l: any) => s + Number(l.credit), 0);
      expect([dr, cr], 'balanced 1 / 1').toEqual([1, 1]);
      expect(je.lines.find((l: any) => Number(l.debit) === 1).accountCode).toBe(BANK_CODE); expect(je.lines.find((l: any) => Number(l.credit) === 1).accountCode).toBe(AR_CODE);
      const st = await (await api.get(`/reservations/${r}/statement`)).json(); const aed = st.totals.find((t: any) => t.currencyCode === 'AED');
      expect(Number(aed.received)).toBe(1);
      expect(await payable(api, r), 'payable = 100 - 1').toBe(99);
    } finally {
      if (tx?.id) {
        const v = await api.raw('PUT', `/reservations/${r}/transactions/${tx.id}/void`, { data: { reason: 'Entered in error' } });
        expect(v.status(), 'void').toBeLessThan(300);
      }
    }
    const list = await (await api.get(`/reservations/${r}/transactions`)).json();
    expect(list.find((t: any) => t.id === tx.id)).toMatchObject({ isVoided: true, voidReason: 'Entered in error' });
    const je2 = await (await api.get(`/accounts/journals/${tx.journalEntryId}`)).json();
    expect(je2.header.reversedById, 'void must reverse the journal').toBeTruthy();
    const rev = await (await api.get(`/accounts/journals/${je2.header.reversedById}`)).json();
    expect(rev.header.reversalOfId).toBe(tx.journalEntryId);
    expect(rev.lines.find((l: any) => Number(l.credit) === 1).accountCode, 'reversal credits the bank').toBe(BANK_CODE);
    const st2 = await (await api.get(`/reservations/${r}/statement`)).json();
    const recv = (st2.totals.find((t: any) => t.currencyCode === 'AED')?.received) ?? 0;
    expect(Number(recv), 'statement: nothing received after the void').toBe(0);
    expect(await payable(api, r)).toBe(100);
    const twice = await api.raw('PUT', `/reservations/${r}/transactions/${tx.id}/void`, { data: { reason: 'again' } });
    note('void twice -> ' + twice.status() + ' ' + (await twice.text()).slice(0, 120));
    expect(isRefused(twice.status()), 'a second void must be refused: HTTP ' + twice.status()).toBe(true);
    expect((await api.raw('PUT', `/reservations/${r}/transactions/${U}/void`, { data: { reason: 'x' } })).status()).toBe(404);
    expect((await api.raw('PUT', `/reservations/${U}/transactions/${tx.id}/void`, { data: { reason: 'x' } })).status()).toBe(404);
  });
  test('statement totals equal the sum of the live (not voided) transactions: 2 receipts of 1 and 2 AED, one voided', async ({ api }) => {
    const r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ amount: 100 }) });
    const ids: number[] = [];
    try {
      const posted: string[] = [];
      for (const a of [1, 2]) { const pr = await api.raw('POST', `/reservations/${r}/transactions`, { data: receipt({ amount: a, reference: 'TT 00458' + a }) }); const t = await json(pr); posted.push(`${a} AED -> ${pr.status()} ${JSON.stringify(t).slice(0, 200)}`); if (pr.status() < 300 && t?.id) ids.push(t.id); }
      note(posted.join(' || '));
      expect(ids.length, posted.join(' || ')).toBe(2);
      await api.raw('PUT', `/reservations/${r}/transactions/${ids[0]}/void`, { data: { reason: 'Entered in error' } });
      const txs = await (await api.get(`/reservations/${r}/transactions`)).json(); const diag: string[] = [];
      for (const t of txs) { const je = t.journalEntryId ? await json(await api.get(`/accounts/journals/${t.journalEntryId}`)) : null; diag.push(`tx ${t.id} amt ${t.amount} voided ${t.isVoided} je ${t.journalEntryId} reversedBy ${je?.header?.reversedById}`); }
      diag.push('statement ' + JSON.stringify((await (await api.get(`/reservations/${r}/statement`)).json()).totals));
      note(diag.join(' || '));
      const live = (await (await api.get(`/reservations/${r}/transactions`)).json()).filter((t: any) => !t.isVoided && t.type === 1).reduce((s: number, t: any) => s + Number(t.amount), 0);
      const st = await (await api.get(`/reservations/${r}/statement`)).json(); const aed = st.totals.find((t: any) => t.currencyCode === 'AED');
      expect(live).toBe(2); expect(Number(aed.received)).toBe(live);
      expect(Number(aed.dueFromAgent), 'due = invoiced - credited - received + refunded').toBe(Number(aed.invoiced) - Number(aed.credited ?? 0) - live + Number(aed.refunded ?? 0));
      expect(await payable(api, r)).toBe(98);
    } finally { await voidAll(api, r); }
  });
  const bad: [string, object][] = [
    ['amount 0', { amount: 0 }], ['amount -1', { amount: -1 }], ['amount 0.001 (below the smallest coin)', { amount: 0.001 }], ['currency that does not exist (ZZZ)', { currency: 'ZZZ' }], ['currency other than the booking currency (USD, rule: booking currency only)', { currency: 'USD' }],
    ['mode 99', { mode: 99 }], ['mode 0', { mode: 0 }], ['type 99', { type: 99 }], ['account that does not exist', { accountId: U }], ['account that is not a bank account (1200 agent receivables)', { accountId: arAccId }],
    ['date not a date', { transactionDate: 'abc' }], ['amount as text', { amount: 'abc' }], ['refund (type 2) with nothing received (rule: refund <= received)', { type: 2 }], ['supplier payment (type 3) to a supplier that does not exist', { type: 3, supplierId: U }],
    ['withheld amount bigger than the amount', { withheldAmount: 50 }],
  ];
  for (const [label, over] of bad) test(`transaction refused: ${label} (voided at once if accepted)`, async ({ api }) => {
    const { r } = await sharedResLine(api);
    const res = await tryTx(api, r, receipt(over));
    expect(isRefused(res.status), `HTTP ${res.status} ${res.text.slice(0, 160)}`).toBe(true);
  });
  test('transaction reference of 5000 characters is recorded (no max length in swagger) and voided', async ({ api }) => {
    const { r } = await sharedResLine(api); const res = await tryTx(api, r, receipt({ reference: 'R'.repeat(5000) }));
    note('reference 5000 -> ' + res.status); expect(res.status).toBeLessThan(500);
  });
  test('KAN-214 (known bug): a receipt above the amount due (150 on 100 due) is refused (rule: overpayment not allowed)', async ({ api }) => {
    const r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ amount: 100 }) });
    const res = await tryTx(api, r, receipt({ amount: 150 }));
    note('overpayment 150 on 100 -> ' + res.status + ' (KAN-214)');
    expect(isRefused(res.status), `HTTP ${res.status} ${res.text.slice(0, 160)}`).toBe(true);
  });
  test('transactions on a reservation that does not exist: 404; a body that is not JSON never gives a 500', async ({ api }) => {
    expect((await api.get(`/reservations/${U}/transactions`)).status()).toBe(404);
    expect((await api.raw('POST', `/reservations/${U}/transactions`, { data: receipt() })).status()).toBe(404);
    const r = await mkRes(api);
    for (const raw of ['', '{', '[]', 'null', '"x"']) { const s = (await api.raw('POST', `/reservations/${r}/transactions`, { data: raw, headers: { 'content-type': 'application/json' } })).status(); expect(s, raw).toBeLessThan(500); }
    await voidAll(api, r);
  });
  test('statement of a reservation that does not exist is 404; no token is 401', async ({ api, anon }) => {
    expect((await api.get(`/reservations/${U}/statement`)).status()).toBe(404);
    const r = await mkRes(api);
    for (const p of ['statement', 'transactions']) expect((await anon.raw('GET', `/reservations/${r}/${p}`)).status(), p).toBe(401);
    expect((await anon.raw('POST', `/reservations/${r}/transactions`, { data: receipt() })).status()).toBe(401);
  });
});

// ================================================================== ReservationDocuments
test.describe('resextra: documents (render / download / e-mail log) - nothing is sent', () => {
  let r: number;
  test.beforeAll(async ({ api }) => { r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item() }); });
  test('documents list: every type has key / label / available, and an unavailable type gives its reason', async ({ api }) => {
    const d = await (await api.get(`/reservations/${r}/documents`)).json();
    expect(d.reservationId).toBe(r);
    const keys = d.types.map((t: any) => t.key);
    for (const k of ['itinerary', 'confirmation', 'statement', 'invoice-agent', 'receipt', 'voucher']) expect(keys).toContain(k);
    for (const t of d.types) { expect(typeof t.available).toBe('boolean'); if (!t.available) expect(t.reason, t.key + ' unavailable needs a reason').toBeTruthy(); }
    expect(d.types.find((t: any) => t.key === 'receipt').available, 'no receipt yet').toBe(false);
  });
  for (const type of ['itinerary', 'confirmation', 'statement', 'invoice-agent', 'invoice-customer']) test(`render + download "${type}": a real PDF, not empty`, async ({ api }) => {
    const rr = await api.raw('POST', `/reservations/${r}/documents/render`, { data: { types: [type] } }); const j = await json(rr);
    expect(rr.status(), JSON.stringify(j)?.slice(0, 200)).toBe(200);
    expect(j[0]).toMatchObject({ type }); expect(String(j[0].fileName)).toMatch(/\.pdf$/);
    expect(Buffer.from(j[0].pdf, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    const dl = await api.raw('POST', `/reservations/${r}/documents/download`, { data: { types: [type] } });
    expect(dl.status()).toBe(200); expect(dl.headers()['content-type']).toContain('application/pdf');
    const b = await dl.body(); expect(b.subarray(0, 5).toString()).toBe('%PDF-'); expect(b.length).toBeGreaterThan(5000);
  });
  test('render: a type that does not exist / an unavailable type (receipt with no payment) / an empty list are refused', async ({ api }) => {
    const out: string[] = [];
    for (const [l, d] of [['banana', { types: ['banana'] }], ['receipt (not available)', { types: ['receipt'] }], ['empty list', { types: [] }], ['no types', {}], ['service that does not exist', { types: ['voucher'], serviceIds: [U] }]] as [string, any][]) {
      const a = await api.raw('POST', `/reservations/${r}/documents/render`, { data: d }); out.push(`${l}:${a.status()}`);
    }
    const lx = await api.raw('POST', `/reservations/${r}/documents/render`, { data: { types: ['itinerary'], language: 'xx-ZZ' } }); out.push('language xx-ZZ (recorded, falls back?):' + lx.status());
    note('render refusals: ' + out.join(' | ')); out.pop();
    expect(out.filter(x => !/:4\d\d$/.test(x)), 'each must be a 4xx').toEqual([]);
  });
  test('render / download / list on a reservation that does not exist: 404', async ({ api }) => {
    expect((await api.get(`/reservations/${U}/documents`)).status()).toBe(404);
    expect((await api.raw('POST', `/reservations/${U}/documents/render`, { data: { types: ['itinerary'] } })).status()).toBe(404);
    expect((await api.raw('POST', `/reservations/${U}/documents/download`, { data: { types: ['itinerary'] } })).status()).toBe(404);
  });
  test('NEW e-mail log: list is an array on the QA reservation (nothing sent) and on a real reservation (read only)', async ({ api }) => {
    const e = await api.get(`/reservations/${r}/documents/emails`); expect(e.status()).toBe(200);
    const list = await e.json(); expect(Array.isArray(list)).toBe(true); expect(list.length).toBe(0);
    const real = rows(await (await api.get('/reservations?Page=1&PageSize=50')).json()).find((x: any) => !resIds.includes(x.id));
    if (real) { const x = await api.get(`/reservations/${real.id}/documents/emails`); expect(x.status()).toBe(200); const l = await x.json(); expect(Array.isArray(l)).toBe(true); note(`real reservation ${real.ref}: ${l.length} e-mails; keys ${l[0] ? Object.keys(l[0]).join(',') : '-'}`); }
    expect((await api.get(`/reservations/${U}/documents/emails`)).status()).toBe(404);
  });
  test('NEW e-mail retry / attachment / attachment pdf with unknown ids: 404 (400 for a malformed id), never 500, nothing sent', async ({ api }) => {
    const out: string[] = [];
    const paths: [string, string][] = [
      ['POST', `/reservations/${r}/documents/emails/${U}/retry`], ['POST', `/reservations/${U}/documents/emails/${U}/retry`], ['POST', `/reservations/${r}/documents/emails/0/retry`],
      ['GET', `/reservations/${r}/documents/emails/${U}/attachments/0`], ['GET', `/reservations/${r}/documents/emails/${U}/attachments/0/pdf`], ['GET', `/reservations/${U}/documents/emails/${U}/attachments/0`],
      ['GET', `/reservations/${r}/documents/emails/${U}/attachments/-1`], ['GET', `/reservations/${r}/documents/emails/${U}/attachments/99999/pdf`], ['GET', `/reservations/${r}/documents/emails/abc/attachments/0`],
    ];
    for (const [m, p] of paths) { const a = await api.raw(m, p); if (a.status() !== 404) out.push(`${m} ${p} -> ${a.status()} ${(await a.text()).slice(0, 100)}`); }
    note('not 404: ' + (out.join(' | ') || 'none'));
    expect(out.filter(x => !/ -> 400 /.test(x) || !/(abc|-1)/.test(x))).toEqual([]);
    expect((await (await api.get(`/reservations/${r}/documents/emails`)).json()).length, 'still no e-mail').toBe(0);
  });
  test('documents e-mail / e-mail draft only on an unknown reservation: refused (4xx), nothing sent', async ({ api }) => {
    const a = await api.raw('POST', `/reservations/${U}/documents/email`, { data: { documents: [], to: [], subject: 'Your booking documents' } });
    note('email on unknown reservation with an empty body -> ' + a.status() + ' ' + (await a.text()).slice(0, 150));
    expect(isRefused(a.status())).toBe(true);
    const b = await api.raw('POST', `/reservations/${U}/documents/email-draft`, { data: { emailTemplate: 'documents.sent' } });
    expect(b.status()).toBe(404);
  });
  test('no token: documents, render, e-mail log, retry are refused with 401', async ({ anon }) => {
    for (const [m, p] of [['GET', `/reservations/${r}/documents`], ['POST', `/reservations/${r}/documents/render`], ['GET', `/reservations/${r}/documents/emails`], ['POST', `/reservations/${r}/documents/emails/1/retry`], ['GET', `/reservations/${r}/documents/emails/1/attachments/0/pdf`]]) expect((await anon.raw(m, p, { data: {} })).status(), `${m} ${p}`).toBe(401);
  });
});

// ================================================================== CustomerPayments
test.describe('resextra: customer payment link', () => {
  test('GET: payable = the reservation lines minus receipts, in the booking currency', async ({ api }) => {
    const r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ amount: 80 }) });
    const p = await (await api.get(`/reservations/${r}/payment-link`)).json();
    expect(p).toMatchObject({ currency: 'AED' }); expect(Number(p.amount)).toBe(80); expect(typeof p.onlinePaymentAllowed).toBe('boolean');
  });
  test('POST create link on a QA reservation: recorded (no payment gateway set up -> a clear 400 is expected), never 500', async ({ api }) => {
    const r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item({ amount: 80 }) });
    const a = await api.raw('POST', `/reservations/${r}/payment-link`); const t = await a.text();
    note('create payment link -> ' + a.status() + ' ' + t.slice(0, 220));
    expect(a.status()).toBeLessThan(500);
    if (a.status() < 300) { const j = JSON.parse(t); expect(Number(j.amount)).toBe(80); expect(j.payUrl).toBeTruthy(); }
  });
  test('POST create link when nothing is due (no lines, amount 0) is refused', async ({ api }) => {
    const r = await mkRes(api);
    const a = await api.raw('POST', `/reservations/${r}/payment-link`); const t = await a.text();
    note('payment link with 0 due -> ' + a.status() + ' ' + t.slice(0, 200));
    expect(isRefused(a.status()), t.slice(0, 200)).toBe(true);
  });
  test('unknown ids: link on unknown reservation 404, e-mail of an unknown link 404 (nothing sent)', async ({ api }) => {
    const r = await mkRes(api);
    expect((await api.get(`/reservations/${U}/payment-link`)).status()).toBe(404);
    expect((await api.raw('POST', `/reservations/${U}/payment-link`)).status()).toBe(404);
    // 18 Dec: the API now checks the recipient first (400 "Add who the email goes to") - any refusal is fine, nothing is sent
    const e = await api.raw('POST', `/reservations/${r}/payment-link/${U}/email`, { data: {} }); expect([400, 404], (await e.text()).slice(0, 150)).toContain(e.status());
    expect([400, 404]).toContain((await api.raw('POST', `/reservations/${U}/payment-link/${U}/email`, { data: {} })).status());
  });
  test('no token: payment link GET / POST / email are 401', async ({ api, anon }) => {
    const r = await mkRes(api);
    for (const [m, p] of [['GET', `/reservations/${r}/payment-link`], ['POST', `/reservations/${r}/payment-link`], ['POST', `/reservations/${r}/payment-link/1/email`]]) expect((await anon.raw(m, p, { data: {} })).status(), `${m} ${p}`).toBe(401);
  });
});

// ================================================================== Feedback form
test.describe('resextra: feedback form (read + invalid input only)', () => {
  test('GET on a QA reservation answers (shape or a clear reason), never 500', async ({ api }) => {
    const r = await mkRes(api);
    const a = await api.get(`/reservations/${r}/feedback-form`); const t = await a.text();
    note('feedback-form GET on a Pending QA reservation -> ' + a.status() + ' ' + t.slice(0, 220));
    expect(a.status()).toBeLessThan(500);
    if (a.status() === 200) { const j = JSON.parse(t); expect(typeof j.canSend).toBe('boolean'); expect(Array.isArray(j.travellers)).toBe(true); }
  });
  test('resextra QUESTION: feedback-form GET on a Pending QA reservation returns 200 (a read should not fail with "nothing was sent")', async ({ api }) => {
    const r = await mkRes(api);
    const a = await api.get(`/reservations/${r}/feedback-form`); const t = await a.text();
    test.skip(a.status() === 400 && /Pilot.Business isn.t answering/i.test(t), 'the agent portal (Pilot.Business) is not answering - the read cannot be judged now');
    expect(a.status(), t.slice(0, 200)).toBe(200);
  });
  test('unknown ids: GET / send / link on a reservation that does not exist are 404; link for a traveller that does not exist is refused', async ({ api }) => {
    expect((await api.get(`/reservations/${U}/feedback-form`)).status()).toBe(404);
    expect((await api.raw('POST', `/reservations/${U}/feedback-form`, { data: { language: 'English', recipients: [{ paxId: U, email: 'qa@example.com' }] } })).status()).toBe(404);
    expect((await api.raw('POST', `/reservations/${U}/feedback-form/link`, { data: { paxId: U, language: 'English' } })).status()).toBe(404);
    const r = await mkRes(api);
    const l = await api.raw('POST', `/reservations/${r}/feedback-form/link`, { data: { paxId: U, language: 'English' } }); const t = await l.text();
    expect(isRefused(l.status()), `HTTP ${l.status()} ${t.slice(0, 160)}`).toBe(true);
  });
});

// ================================================================== Amendments
test.describe('resextra: reservation amendments (read + unknown ids)', () => {
  test('list: shape, filter by a QA reservation gives none, odd take / status values never 500', async ({ api }) => {
    const l = await api.get('/reservation-amendments?take=5'); expect(l.status()).toBe(200);
    const list = await l.json(); expect(Array.isArray(list)).toBe(true);
    if (list[0]) for (const k of ['id', 'reference', 'reservationId', 'status', 'changes', 'canQuote', 'canReject', 'canComplete']) expect(list[0], k).toHaveProperty(k);
    expect(list.length).toBeLessThanOrEqual(5);
    const r = await mkRes(api);
    expect(await (await api.get(`/reservation-amendments?reservationId=${r}`)).json()).toEqual([]);
    for (const q of ['take=-1', 'take=0', 'take=1000000', 'status=Banana', 'reservationId=abc', 'reservationId=-1']) { const s = (await api.get(`/reservation-amendments?${q}`)).status(); note(`${q} -> ${s}`); expect(s, q).toBeLessThan(500); }
  });
  test('a real amendment can be read (GET only) and its can* flags match its status', async ({ api }) => {
    const list = await (await api.get('/reservation-amendments?take=5')).json(); test.skip(!list.length, 'no amendment in this company');
    const d = await (await api.get(`/reservation-amendments/${list[0].id}`)).json();
    expect(d.id).toBe(list[0].id);
    if (['Completed', 'Rejected', 'Declined', 'Cancelled'].includes(d.status)) expect([d.canQuote, d.canReject, d.canComplete], 'a closed amendment allows nothing').toEqual([false, false, false]);
  });
  test('quote / reject / complete / GET on an amendment that does not exist: 404', async ({ api }) => {
    const out: string[] = [];
    for (const [m, p, d] of [['GET', `/reservation-amendments/${U}`, undefined], ['POST', `/reservation-amendments/${U}/quote`, { direction: 'Charge', amount: 10, currency: 'AED', note: 'Extra night' }], ['POST', `/reservation-amendments/${U}/reject`, { reason: 'Not available' }], ['POST', `/reservation-amendments/${U}/complete`, { note: 'Extra night', serviceUpdates: [] }]] as [string, string, any][]) {
      const r = await api.raw(m, p, d ? { data: d } : undefined); if (r.status() !== 404) out.push(`${m} ${p} -> ${r.status()} ${(await r.text()).slice(0, 100)}`);
    }
    expect(out).toEqual([]);
  });
  test('no token: amendments list / quote are 401', async ({ anon }) => {
    expect((await anon.raw('GET', '/reservation-amendments')).status()).toBe(401);
    expect((await anon.raw('POST', '/reservation-amendments/1/quote', { data: {} })).status()).toBe(401);
  });
});

// ================================================================== Status transitions
test.describe.serial('resextra: reservation status transitions on a QA reservation with a manual line', () => {
  let r: number; const matrix: string[] = [];
  const set = async (api: any, s: number) => { const a = await api.raw('PUT', `/reservations/${r}/status`, { data: { statusId: s } }); const t = await a.text(); const now = (await (await api.get(`/reservations/${r}`)).json()).status; return { code: a.status(), t, now }; };
  test.beforeAll(async ({ api }) => { r = await mkRes(api); await api.raw('POST', `/reservations/${r}/itinerary`, { data: item() }); });
  test('walk Pending -> On Request -> Held -> Confirmed -> Ticketed -> Failed -> Pending and record each answer (DMC has no Vouchered)', async ({ api }) => {
    let prev = 'Pending';
    const S = DMC.status;
    for (const s of [S.OnRequest, S.Held, S.Confirmed, S.Ticketed, S.Failed, S.Pending]) { const x = await set(api, s); matrix.push(`${prev} -> ${s}: ${x.code}${x.code >= 300 ? ' ' + x.t.slice(0, 90) : ''} (now ${x.now.name})`); expect(x.code, `-> ${s}`).toBeLessThan(500); prev = x.now.name; }
    note('transitions: ' + matrix.join(' || '));
  });
  test('quote-only statuses (Quoted, Accepted) and an unknown id are refused on a reservation', async ({ api }) => {
    const out: string[] = [];
    for (const s of [DMC.status.Quoted, DMC.status.Accepted, 999]) { const x = await set(api, s); if (!isRefused(x.code)) out.push(`${s} -> ${x.code} (now ${x.now.name})`); }
    expect(out).toEqual([]);
  });
  test('Cancelled -> Pending / Confirmed is recorded (Cancelled -> Pending is an open owner question)', async ({ api }) => {
    const direct = await set(api, DMC.status.Cancelled); note(`cancel with a live line -> ${direct.code} ${direct.t.slice(0, 120)}`);
    expect(isRefused(direct.code), 'v1.0.2: services must be cancelled first').toBe(true);
    const c = await cancel(api, r); expect(c.status()).toBeLessThan(300); expect((await (await api.get(`/reservations/${r}`)).json()).status.name).toBe('Cancelled');
    const back = await set(api, DMC.status.Pending); note(`Cancelled -> Pending: ${back.code} ${back.t.slice(0, 120)} (now ${back.now.name})`);
    const conf = await set(api, DMC.status.Confirmed); note(`Cancelled -> Confirmed: ${conf.code} ${conf.t.slice(0, 120)} (now ${conf.now.name})`);
    expect(back.code).toBeLessThan(500); expect(conf.code).toBeLessThan(500);
    await cancel(api, r);
    expect((await (await api.get(`/reservations/${r}`)).json()).status.name).toBe('Cancelled');
  });
  test('status on a reservation that does not exist is 404; no token is 401', async ({ api, anon }) => {
    expect((await api.raw('PUT', `/reservations/${U}/status`, { data: { statusId: 3 } })).status()).toBe(404);
    expect((await anon.raw('PUT', `/reservations/${r}/status`, { data: { statusId: 3 } })).status()).toBe(401);
  });
});
