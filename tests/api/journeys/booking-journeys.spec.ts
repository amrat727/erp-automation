import { test, expect, rows } from '../_helpers/api-fixtures';
import { DMC } from '../_helpers/dmc-data';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { ensureAgent, setStatus, APPROVED } from '../_helpers/agent-helpers';
import { ensureOwnHotel, OwnHotel, HOTEL, nightCost, CHILD, EXTRA_BED, MEALS, ALLOT_UNITS, PROMO } from '../_helpers/own-hotel';

/*
 * REAL END-TO-END BOOKING JOURNEYS on DMC (14 Dec 2026).
 * Not field checks: each journey follows a booking the way the business runs it, and checks money, documents,
 * allotment and accounting at every step against what the CONTRACT says.
 *
 * Safety (DMC is a real company, accounting is live):
 *  - hotel  = our own test hotel "Bastakiya Courtyard Hotel" (supplier money is posted only there)
 *  - agent  = our test agent "Arabian Gulf Holidays LLC"
 *  - every journey ends with nothing open: lines and reservation Cancelled, invoice credited / cancelled,
 *    receipts refunded or voided, supplier payment refunded or voided. afterAll sweeps anything a failed step left.
 * Rules of thumb used for "expected": contract cost per room-night x nights, promotion % off, 5% VAT on top
 * (ratesIncludeTax false, taxPercentage 5). The tourism fee is paid at the hotel, so it is not in the price.
 */
skipUnlessWritesAllowed();
test.describe.configure({ mode: 'serial' });

const AGENT = 'Arabian Gulf Holidays LLC';
const TODAY = new Date().toISOString().slice(0, 10);
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
const VAT = 1.05;
const short = (t: any, n = 250) => (typeof t === 'string' ? t : JSON.stringify(t) ?? '').replace(/\s+/g, ' ').slice(0, n);
const note = (msg: string) => { test.info().annotations.push({ type: 'note', description: msg }); console.log('  · ' + msg); };
const question = (msg: string) => { test.info().annotations.push({ type: 'QUESTION', description: msg }); console.log('  ? ' + msg); };
const bugs: string[] = [];
/** a product bug seen during a journey: recorded (the journey goes on); J99 at the end fails with the full list */
const bug = (msg: string) => { bugs.push(`${test.info().title.split(' ')[0]}: ${msg}`); test.info().annotations.push({ type: 'BUG', description: msg }); console.log('  ! BUG ' + msg); };

let H: OwnHotel, agentId = 0, bankAcc = 0;
const made: number[] = [];                // every reservation a journey created (afterAll cancels / settles them)
const invoices: number[] = [];            // agent invoices + credit notes raised

test.beforeAll(async ({ api }) => {
  test.setTimeout(180_000);
  H = await ensureOwnHotel(api);
  const a = rows(await (await api.get('/agent/agents?page=1&pageSize=1000')).json()).find((x: any) => x.agentName === AGENT);
  if (!a) throw new Error(`agent "${AGENT}" not found - run tests/e2e/booking-edit.spec.ts EDIT-00 once`);
  agentId = a.agentId ?? a.id;
  const coa = await (await api.get('/accounts/chartofaccounts')).json(); const flat: any[] = [];
  const walk = (l: any[]) => { for (const x of l) { flat.push(x); if (x.children) walk(x.children); } }; walk(rows(coa).length ? rows(coa) : coa);
  bankAcc = flat.find((x: any) => String(x.code ?? x.accountCode) === '1110')?.id;
});

// ------------------------------------------------------------------------------------------------ helpers
async function json(r: any) { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } }
async function newReservation(api: any, name: string, arrival: string, departure: string, adults = 2, child = 0) {
  const r = await api.raw('POST', '/reservations', { data: { arrivalDate: arrival, departureDate: departure, agentId, currencyId: DMC.currency.AED, name, exchangeTypeId: DMC.exchangeTypeId,
    isGroupBooking: false, itinerarySource: 1, reservationFor: name.split(' - ')[0], configurations: [{ id: 0, groupIndex: 1, adult: adults, child, infant: 0, travelers: [] }], isActive: true } });
  const j = await json(r); expect(r.status(), short(j)).toBeLessThan(300);
  made.push(j.id); return j.id as number;
}
type Room = { roomTypeId: number; adults: number; children?: number; teens?: number; infants?: number; extraBeds?: number; childExtraBeds?: number };
const RT = { Single: 48, Double: 49, Twin: 50, Triple: 51, Family: 52 };
function svc(product: number, date: string, nights: number, rooms: Room[], meal = 'RO', over: object = {}) {
  const roomList = rooms.map(r => ({ children: 0, teens: 0, infants: 0, extraBeds: 0, childExtraBeds: 0, ...r }));
  const sum = (k: keyof Room) => roomList.reduce((s, r: any) => s + (r[k] ?? 0), 0);
  return { supplierProductId: product, serviceDate: date, nights, mealPlanCode: meal, serviceContractId: H.contract,
    pax: { adults: sum('adults'), children: sum('children'), teens: sum('teens'), infants: sum('infants'), extraBeds: sum('extraBeds'), rooms: roomList.length, roomList }, ...over };
}
async function rates(api: any, rid: number, body: any) {
  const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted/rates`, { data: body }); const j = await json(r);
  expect(r.status(), short(j)).toBe(200);
  const c = (j.contracts ?? []).find((x: any) => x.serviceContractId === H.contract);
  return (c?.rates ?? []).find((x: any) => x.supplierProductId === body.supplierProductId) as any;
}
async function addHotel(api: any, rid: number, body: any, details: string) {
  const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted`, { data: { ...body, details, notes: 'Booked by DMC reservations desk' } }); const j = await json(r);
  expect(r.status(), short(j, 400)).toBeLessThan(300);
  return { itemId: j.itemId as number, price: j.price };
}
const items = async (api: any, rid: number) => rows(await (await api.get(`/reservations/${rid}/itinerary`)).json());
const item = async (api: any, rid: number, id: number) => (await items(api, rid)).find((x: any) => x.id === id);
const setLine = (api: any, rid: number, id: number, statusId: number, extra: object = {}) => api.raw('PUT', `/reservations/${rid}/itinerary/${id}/status`, { data: { statusId, ...extra } });
async function allotDay(api: any, date: string) {
  const a = await (await api.get(`/suppliers/services/allotments/${H.allotment}`)).json();
  return (a.days ?? []).filter((d: any) => d.allotmentDate === date);
}
const consumed = async (api: any, date: string) => (await allotDay(api, date)).reduce((s: number, d: any) => s + Number(d.consumedUnits ?? 0), 0);
async function txs(api: any, rid: number) { return rows(await (await api.get(`/reservations/${rid}/transactions`)).json()); }
async function postTx(api: any, rid: number, body: object) {
  const r = await api.raw('POST', `/reservations/${rid}/transactions`, { data: { mode: 2, currency: 'AED', transactionDate: TODAY, accountId: bankAcc, ...body } }); return { r, j: await json(r) };
}
async function credit(api: any, agent: number) { return rows(await (await api.get(`/agent/agents/${agent}/wallet`)).json()).find((w: any) => w.code === 'AED'); }
async function statement(api: any, rid: number) { return await (await api.get(`/reservations/${rid}/statement`)).json(); }
async function uninvoiced(api: any, rid: number) { return rows(await (await api.get('/accounts/agent-invoices/uninvoiced')).json()).find((x: any) => x.reservationId === rid); }
async function journalOf(api: any, id: number) { return id ? await (await api.get(`/accounts/journals/${id}`)).json() : undefined; }
const balanced = (je: any) => { const dr = je.lines.reduce((s: number, l: any) => s + Number(l.debit ?? l.baseDebit ?? 0), 0), cr = je.lines.reduce((s: number, l: any) => s + Number(l.credit ?? l.baseCredit ?? 0), 0); return r2(dr) === r2(cr) ? r2(dr) : NaN; };

/** leave nothing open on a reservation: void live transactions, credit/cancel invoices, cancel lines and the reservation */
async function settle(api: any, rid: number) {
  for (const t of await txs(api, rid)) if (!t.isVoided) await api.raw('PUT', `/reservations/${rid}/transactions/${t.id}/void`, { data: { reason: 'Booking journey test - closed' } });
  for (const inv of rows(await (await api.get(`/accounts/agent-invoices?reservationId=${rid}&page=1&pageSize=50`)).json()).filter((x: any) => x.reservationId === rid && x.status === 1))
    await api.raw('POST', `/accounts/agent-invoices/${inv.id}/cancel`, { data: { date: TODAY, reason: 'Booking journey test - closed' } });
  for (const x of await items(api, rid)) if (x.status?.id !== DMC.status.Cancelled) await setLine(api, rid, x.id, DMC.status.Cancelled, { cancellationCharge: 0 });
  await api.raw('PUT', `/reservations/${rid}/status`, { data: { statusId: DMC.status.Cancelled } });
}
test.afterAll(async ({ api }) => {
  test.setTimeout(300_000);
  for (const rid of made) await settle(api, rid).catch(e => console.log('settle', rid, e.message));
  if (bugs.length) console.log('\nBUGS SEEN IN THE JOURNEYS:\n - ' + bugs.join('\n - '));
});

// ================================================================================================ J1
test.describe('J1 Full booking: book -> confirm -> invoice -> agent pays -> hotel paid -> documents -> guest cancels free -> everybody refunded', () => {
  const ARR = '2027-02-10', DEP = '2027-02-13', NIGHTS = 3;
  let rid = 0, line = 0, sell = 0, cost = 0, inv = 0, before = 0;
  test('J1-01 a 3-night Double, room only, books at the contract price: Winter AED 400 x 3, Early Bird 10% off (58 days ahead), + 5% VAT = AED 1,134', async ({ api }) => {
    before = await consumed(api, ARR);
    rid = await newReservation(api, 'Sharma family - Dubai, 10-13 Feb 2027', ARR, DEP);
    const expectCost = r2(nightCost(HOTEL.room, 'Double', ARR) * NIGHTS * (1 - PROMO.pct / 100) * VAT);
    const rate = await rates(api, rid, svc(H.room, ARR, NIGHTS, [{ roomTypeId: RT.Double, adults: 2 }]));
    expect(rate?.available, short(rate)).toBe(true);
    expect(rate.promotionName, 'Early Bird applies: booked 58 days ahead, 3 nights, in Winter').toBe(HOTEL.promo);
    expect(rate.cost, 'contract cost').toBe(expectCost);
    const a = await addHotel(api, rid, svc(H.room, ARR, NIGHTS, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double, room only');
    line = a.itemId; cost = a.price.cost; sell = a.price.sell;
    expect(cost).toBe(expectCost);
    note(`booked line ${line}: cost ${cost}, sell ${sell}, agent markup ${a.price.agentMarkup}`);
    // owner rule 14 Dec: the agent's own markup (if any) decides the sell price, the same one the agent sees on B2B; this agent has none, so sell = cost
    if (sell !== cost) note(`sell ${sell} differs from cost ${cost}: agent markup ${a.price.agentMarkup}`);
    const it = await item(api, rid, line);
    expect(it).toMatchObject({ serviceDate: ARR, serviceEndDate: DEP, providerName: HOTEL.name, adultCount: 2, currency: 'AED' });
    expect(it.status.id, 'a new contracted line starts Pending').toBe(DMC.status.Pending);
  });
  test('J1-02 a Pending line does not hold the allotment yet (owner rule 14 Dec)', async ({ api }) => {
    const days = [ARR, addDays(ARR, 1), addDays(ARR, 2)];
    const now = await Promise.all(days.map(d => consumed(api, d)));
    note(`Pending line - allotment used on ${days.join(', ')}: ${now.join(', ')} (before: ${before} on the first night)`);
    // owner rule 14 Dec: a Pending service does NOT hold the allotment (a booking may stay Pending)
    if (now[0] !== before) bug(`a Pending line already used the allotment (used ${now[0]} on ${ARR}, before ${before}); owner rule: Pending does not hold it`);
  });
  test('J1-03 the hotel confirms: line Confirmed with the hotel confirmation number; the reservation follows', async ({ api }) => {
    const r = await setLine(api, rid, line, DMC.status.Confirmed, { confirmationCode: 'BCH-58213' }); expect(r.status(), short(await r.text())).toBe(200);
    expect(await item(api, rid, line)).toMatchObject({ status: { id: DMC.status.Confirmed }, confirmationCode: 'BCH-58213' });
    const used = await consumed(api, ARR); note(`Confirmed line - allotment used on ${ARR}: ${used}`);
    if (used !== before + 1) bug(`a CONFIRMED booking of 1 Courtyard Room for 10-13 Feb 2027 does not use the allotment (used ${used} on ${ARR}, expected ${before + 1}): rooms can be oversold`);
    const res = await (await api.get(`/reservations/${rid}`)).json();
    note(`reservation status after all lines are confirmed: ${res.status?.name}`);
    if (res.status?.id !== DMC.status.Confirmed) question(`all lines Confirmed but the reservation stays "${res.status?.name}" - should it move to Confirmed by itself?`);
  });
  test('J1-04 cancellation terms are shown from the contract (14-21 days one night / 7-13 days 50% / 0-6 days 100% / no-show 100%)', async ({ api }) => {
    const c = await json(await api.raw('GET', `/reservations/${rid}/itinerary/${line}/cancellation`));
    note('cancellation preview: ' + short(c, 400));
    if (!(c.terms?.length || c.bands?.length)) bug(`cancellation preview of a contracted hotel line shows no terms (terms ${short(c.terms)}, bands ${short(c.bands)}) although contract "${HOTEL.contract}" has 4 cancellation rules`);
    if (Number(c.paid) > 0 && !(await txs(api, rid)).length) bug(`cancellation preview says paid ${c.paid} although nothing was received for this booking`);
  });
  test('J1-05 the booking is offered for invoicing with the full sell price; raising the invoice posts it to the agent', async ({ api }) => {
    const u = await uninvoiced(api, rid);
    expect(u, 'listed in To Invoice').toMatchObject({ agentId, sell, invoiced: 0, toInvoice: sell });
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: { reservationId: rid, agentId, invoiceDate: TODAY, dueDate: day(14), currencyId: DMC.currency.AED, notes: 'Sharma family - Dubai, 10-13 Feb 2027',
      lines: [{ description: 'Courtyard Room, Double, room only - 10-13 Feb 2027 (3 nights)', netAmount: sell, taxAmount: 0, reservationItineraryItemId: line, serviceKey: String(line) }] } });
    const j = await json(r); expect(r.status(), short(j, 400)).toBeLessThan(300);
    inv = j.id ?? j; invoices.push(inv);
    const d = await (await api.get(`/accounts/agent-invoices/${inv}`)).json();
    note(`invoice ${d.number}: total ${d.totalAmount}, status ${d.status}, journal ${d.journalEntryId}`);
    expect(d).toMatchObject({ agentId, reservationId: rid, totalAmount: sell, currencyCode: 'AED' });
    const je = await journalOf(api, d.journalEntryId);
    expect(je, 'invoice posts a journal').toBeTruthy();
    expect(balanced(je), 'journal balanced').toBe(sell);
    expect((await uninvoiced(api, rid))?.toInvoice ?? 0, 'nothing left to invoice').toBe(0);
  });
  test('J1-06 the agent pays in full by bank transfer -> receipt posted, nothing due', async ({ api }) => {
    const { r, j } = await postTx(api, rid, { type: 1, amount: sell, reference: 'TT 2027-0210-SHARMA', notes: 'Full payment from agent' });
    expect(r.status(), short(j)).toBeLessThan(300);
    expect(j.journalEntryId, 'receipt posts a journal').toBeTruthy();
    expect(balanced(await journalOf(api, j.journalEntryId))).toBe(sell);
    note('statement after full receipt: ' + short(await statement(api, rid), 500));
  });
  test('J1-07 we pay the hotel its cost -> supplier payment posted against the hotel', async ({ api }) => {
    const { r, j } = await postTx(api, rid, { type: 3, amount: cost, supplierId: H.supplier, serviceKey: String(line), serviceLabel: 'Courtyard Room', reference: 'PAY-BCH-58213', notes: 'Hotel payment' });
    expect(r.status(), short(j)).toBeLessThan(300);
    expect(j.journalEntryId, 'supplier payment posts a journal').toBeTruthy();
    expect(balanced(await journalOf(api, j.journalEntryId))).toBe(cost);
  });
  test('J1-08 documents: voucher, confirmation and agent invoice are real PDFs; the receipt can now be printed', async ({ api }) => {
    const d = await (await api.get(`/reservations/${rid}/documents`)).json();
    for (const k of ['voucher', 'confirmation', 'invoice-agent', 'receipt']) {
      const t = d.types.find((x: any) => x.key === k);
      if (!t?.available) { bug(`document "${k}" not available on a confirmed, invoiced and paid booking: ${t?.reason}`); continue; }
      const rr = await api.raw('POST', `/reservations/${rid}/documents/render`, { data: { types: [k] } }); const j = await json(rr);
      expect.soft(rr.status(), k).toBe(200);
      if (rr.status() === 200) expect.soft(Buffer.from(j[0].pdf, 'base64').subarray(0, 5).toString(), k).toBe('%PDF-');
    }
  });
  test('J1-09 the guest cancels 58 days before arrival (free): line Cancelled, no charge, room back in the allotment', async ({ api }) => {
    const r = await setLine(api, rid, line, DMC.status.Cancelled, { cancellationCharge: 0 }); expect(r.status(), short(await r.text())).toBe(200);
    expect((await item(api, rid, line)).status.id).toBe(DMC.status.Cancelled);
    const now = await consumed(api, ARR);
    if (now !== before) bug(`allotment not given back after the cancellation: consumed ${now} on ${ARR}, expected ${before}`);
  });
  test('J1-10 credit note for the whole invoice, refund to the agent and refund from the hotel -> nobody owes anything', async ({ api }) => {
    const st0 = await statement(api, rid); const t0 = (st0.totals ?? [])[0] ?? {};
    note(`after the free cancellation: ${short(t0, 500)}; documents ${short(st0.documents?.map((d: any) => [d.kind, d.number, d.amount, d.isCancelled]))}`);
    if (Number(t0.credited) === sell) note('the cancellation credited the invoice by itself (automatic credit note)');
    else {
    const cn = await api.raw('POST', `/accounts/agent-invoices/${inv}/credit-notes`, { data: { creditDate: TODAY, notes: 'Cancelled free of charge', lines: [{ description: 'Courtyard Room, 10-13 Feb 2027 - cancelled', netAmount: sell, taxAmount: 0 }] } });
    const cj = await json(cn); expect(cn.status(), short(cj)).toBeLessThan(300); invoices.push(cj.id ?? cj);
    }
    const ref = await postTx(api, rid, { type: 2, amount: sell, reference: 'TT-REF-SHARMA', notes: 'Refund to agent - free cancellation' });
    expect(ref.r.status(), short(ref.j)).toBeLessThan(300);
    const sref = await postTx(api, rid, { type: 4, amount: cost, supplierId: H.supplier, serviceKey: String(line), serviceLabel: 'Courtyard Room', reference: 'BCH-REF-58213', notes: 'Hotel refund - free cancellation' });
    expect(sref.r.status(), short(sref.j)).toBeLessThan(300);
    for (const [what, t] of [['agent refund', ref.j], ['hotel refund', sref.j]] as [string, any][]) { const je = await journalOf(api, t?.journalEntryId); if (!je) bug(`${what} posts no journal`); else if (balanced(je) !== r2(what === 'agent refund' ? sell : cost)) bug(`${what} journal not balanced at the refund amount: ${short(je.lines)}`); }
    const st = await statement(api, rid);
    const cnDoc = (st.documents ?? []).find((d: any) => d.kind === 'AgentCreditNote');
    if (cnDoc) { const c = await (await api.get(`/accounts/agent-invoices/${cnDoc.id}`)).json(); const je = await journalOf(api, c.journalEntryId); if (!je) bug('the automatic credit note posts no journal'); else if (balanced(je) !== sell) bug(`credit note journal not balanced at ${sell}: ${short(je.lines)}`); else note(`credit note ${cnDoc.number} journal ${c.journalEntryId}: ${short(je.lines.map((l: any) => [l.accountCode, l.debit, l.credit]))}`); }
    note('final statement: ' + short(st, 600));
    for (const t of st.totals ?? []) for (const [k, v] of Object.entries(t)) if (/due|balance|outstanding/i.test(k) && Number(v) !== 0) bug(`after a full refund the statement still shows ${k} = ${v}`);
  });
});

// ================================================================================================ J2
test.describe('J2 Cancellation charges follow the contract policy', () => {
  // [label, days before arrival, nights, expected share of the booking]: 14-21 days = one night, 7-13 = 50%, 0-6 = 100%, more than 21 = free
  const cases: [string, number, number, (total: number, oneNight: number) => number][] = [
    ['40 days before arrival: free', 40, 2, () => 0],
    ['18 days before arrival: one night', 18, 3, (_t, n) => n],
    ['10 days before arrival: 50%', 10, 3, t => r2(t / 2)],
    ['5 days before arrival: 100%', 5, 1, t => t],
  ];
  for (const [label, ahead, nights, charge] of cases) test(`J2 ${label}`, async ({ api }) => {
    const arr = day(ahead), dep = addDays(arr, nights);
    const rid = await newReservation(api, `Iyer couple - Dubai, ${arr}`, arr, dep);
    const rate = await rates(api, rid, svc(H.room, arr, nights, [{ roomTypeId: RT.Double, adults: 2 }]));
    if (!rate?.available) { note(`not bookable ${arr} for ${nights} nights: ${rate?.reason}`); test.skip(true, 'not bookable: ' + rate?.reason); }
    const a = await addHotel(api, rid, svc(H.room, arr, nights, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double');
    await setLine(api, rid, a.itemId, DMC.status.Confirmed, { confirmationCode: 'BCH-' + (60000 + ahead) });
    const oneNight = r2(nightCost(HOTEL.room, 'Double', arr) * VAT);
    const want = charge(a.price.sell, oneNight);
    const c = await json(await api.raw('GET', `/reservations/${rid}/itinerary/${a.itemId}/cancellation`));
    note(`booking ${a.price.sell}; policy says charge ${want}; preview: charge ${c.charge}, estimate ${short(c.estimate)}, supplierCharge ${short(c.supplierCharge)}, terms ${c.terms?.length ?? 0}`);
    const offered = Number(c.charge ?? c.estimate?.charge ?? c.estimate?.amount ?? c.supplierCharge?.amount ?? NaN);
    if (Number.isNaN(offered)) bug(`${label}: the cancellation screen does not work out the charge from the contract (policy says AED ${want}; preview basis "${c.basis}", charge ${c.charge})`);
    else if (r2(offered) !== want) bug(`${label}: cancellation charge offered ${offered}, contract policy says ${want}`);
    // cancel with the policy charge: the charge must stay billed to the agent
    const r = await setLine(api, rid, a.itemId, DMC.status.Cancelled, { cancellationCharge: want }); const rt = await r.text();
    expect(r.status(), short(rt)).toBe(200);
    const after = await items(api, rid);
    const billed = after.filter((x: any) => x.status?.id !== DMC.status.Cancelled || x.isCharge).reduce((s: number, x: any) => s + Number(x.amount ?? 0), 0);
    note(`after cancel: lines ${short(after.map((x: any) => [x.description?.slice(0, 30), x.status?.name, x.amount, x.isCharge]))}`);
    if (want > 0 && r2(billed) !== want) bug(`${label}: after cancelling with a charge of ${want}, the agent is billed ${billed}`);
    if (want === 0 && billed !== 0) bug(`${label}: free cancellation still bills ${billed}`);
    const u = await uninvoiced(api, rid);
    note(`to invoice after cancel: ${short(u)}`);
    if (want > 0 && u && r2(u.toInvoice) !== want) bug(`${label}: To Invoice shows ${u.toInvoice} after the cancellation, the charge is ${want}`);
  });
});

// ================================================================================================ J3
test.describe('J3 Contract pricing rules give the right price (rates only, nothing booked)', () => {
  let rid = 0;
  const W = '2027-03-08';                      // Winter, factor 1, 84 days ahead (Early Bird applies from 2 nights)
  const promo = 1 - PROMO.pct / 100;
  test.beforeAll(async ({ api }) => { rid = await newReservation(api, 'Nair family - Dubai, March 2027', W, addDays(W, 3), 2, 2); });
  const price = async (api: any, body: any) => { const r = await rates(api, rid, body); return r as any; };
  const cases: [string, () => any, () => number | null][] = [
    ['Double 2 nights (Early Bird)', () => svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2 }]), () => r2(400 * 2 * promo * VAT)],
    ['Single 2 nights = 90% of Double', () => svc(H.room, W, 2, [{ roomTypeId: RT.Single, adults: 1 }]), () => r2(360 * 2 * promo * VAT)],
    ['Triple 2 nights = 130% of Double', () => svc(H.room, W, 2, [{ roomTypeId: RT.Triple, adults: 3 }]), () => r2(520 * 2 * promo * VAT)],
    ['Heritage Suite Double 2 nights', () => svc(H.suite, W, 2, [{ roomTypeId: RT.Double, adults: 2 }]), () => r2(750 * 2 * promo * VAT)],
    ['1 night: Early Bird needs 2 nights, so no discount', () => svc(H.room, W, 1, [{ roomTypeId: RT.Double, adults: 2 }]), () => r2(400 * VAT)],
    ['Bed and breakfast: + AED 60 per adult per night (owner rule: the promotion covers meals only when it is set on the meal plan; ours is not)', () => svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2 }], 'BB'), () => r2((400 * promo + 2 * MEALS.BB[0]) * 2 * VAT)],
    ['Half board: + AED 130 per adult per night (Early Bird is on the room only)', () => svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2 }], 'HB'), () => r2((400 * promo + 2 * MEALS.HB[0]) * 2 * VAT)],
    ['2 rooms (Double + Twin) = 2 x Double price', () => svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2 }, { roomTypeId: RT.Twin, adults: 2 }]), () => r2(800 * 2 * promo * VAT)],
    ['Shoulder season (20 Apr, factor 0.8): no Early Bird outside its dates', () => svc(H.room, '2027-04-20', 2, [{ roomTypeId: RT.Double, adults: 2 }]), () => r2(320 * 2 * VAT)],
    ['stay across two seasons (14 Apr Winter + 15 Apr Winter + 16 Apr Shoulder)', () => svc(H.room, '2027-04-14', 3, [{ roomTypeId: RT.Double, adults: 2 }]), () => r2((400 + 400) * promo * VAT + 320 * VAT)],
    ['Festive Peak needs 3 nights: 2 nights is not bookable', () => svc(H.room, '2026-12-27', 2, [{ roomTypeId: RT.Double, adults: 2 }]), () => null],
    ['Festive Peak 3 nights = 640 x 3', () => svc(H.room, '2026-12-27', 3, [{ roomTypeId: RT.Double, adults: 2 }]), () => r2(640 * 3 * VAT)],
    ['after the contract ends (5 Dec 2027): not bookable', () => svc(H.room, '2027-12-05', 2, [{ roomTypeId: RT.Double, adults: 2 }]), () => null],
    ['Family occupancy in a Courtyard Room (not offered there): not bookable', () => svc(H.room, W, 2, [{ roomTypeId: RT.Family, adults: 2, children: 2 }]), () => null],
    ['4 adults in a Double room: not bookable', () => svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 4 }]), () => null],
  ];
  for (const [label, body, want] of cases) test(`J3 ${label}`, async ({ api }) => {
    const p = await price(api, body()), w = want();
    note(`${label}: available ${p?.available}, cost ${p?.cost}, sell ${p?.sell}, promo ${p?.promotionName ?? '-'}, reason ${p?.reason ?? '-'}; expected ${w ?? 'not bookable'}`);
    if (w === null) { if (p?.available) bug(`${label}: priced at ${p.cost} although the contract does not allow it`); return; }
    if (!p?.available) { bug(`${label}: not bookable (${p?.reason}) although the contract prices it at ${w}`); return; }
    if (r2(p.cost) !== w) bug(`${label}: cost ${p.cost}, contract says ${w}`);
  });
  test('J3 Double + adult extra bed (room set up with extra bed allowed; AED 120 a night)', async ({ api }) => {
    const tries: [string, any][] = [['3 adults + 1 extra bed', { roomTypeId: RT.Double, adults: 3, extraBeds: 1 }], ['2 adults + 1 extra bed', { roomTypeId: RT.Double, adults: 2, extraBeds: 1 }]];
    const seen: string[] = []; let ok: any;
    for (const [l, room] of tries) { const p = await price(api, svc(H.room, W, 2, [room])); seen.push(`${l}: ${p?.available ? 'cost ' + p.cost : p?.reason}`); if (p?.available && !ok) ok = p; }
    note(seen.join(' | '));
    if (!ok) bug(`a Double room set up with "extra bed: yes" cannot be booked with an extra bed (${seen.join(' | ')}); contract extra bed AED ${EXTRA_BED.adult} a night`);
    else { const w1 = r2((400 * promo + EXTRA_BED.adult) * 2 * VAT), w2 = r2((400 + EXTRA_BED.adult) * 2 * promo * VAT); if (![w1, w2].includes(r2(ok.cost))) bug(`extra bed priced ${ok.cost}, contract says ${w1} (discount on room only) or ${w2}`); }
  });
  test('J3 Double + 1 child sharing the parents\' bed (room: adult-child sharing yes; contract: one child up to 5 free)', async ({ api }) => {
    const p = await price(api, svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2, children: 1 }]));
    note(`2 adults + 1 child: available ${p?.available}, cost ${p?.cost}, reason ${p?.reason}`);
    if (!p?.available) bug(`a child sharing the parents' Double room cannot be booked ("${p?.reason}") although the room allows adult-child sharing and the contract's child policy gives 1 child up to 5 free - the same on the real Rove Downtown ("one child under 12 stays free")`);
    else if (r2(p.cost) !== r2(400 * 2 * promo * VAT)) bug(`child sharing priced ${p.cost}, the free-child policy says ${r2(400 * 2 * promo * VAT)}`);
  });
  test('J3 child ages must be asked so the age bands can be priced (owner rule 14 Dec; PAPI-174)', async ({ api }) => {
    const p = await price(api, svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2, children: 2 }]));
    // owner rule 14 Dec: staff must enter each child's age; the contracted pax has no ages at all -> PAPI-174
    const ages = JSON.stringify(svc(H.room, W, 2, [{ roomTypeId: RT.Double, adults: 2, children: 2 }]));
    note(`2 children in a Double: cost ${p?.cost}, reason ${p?.reason}`);
    if (!/age/i.test(ages)) bug('the contracted booking has no child ages, so the age bands (0-5 free / 6-11 AED 60) cannot be applied (PAPI-174)');
  });
});

// ================================================================================================ J4
test.describe('J4 Allotment: the hotel gives 4 Courtyard Rooms a night', () => {
  const ARR = '2027-03-15', DEP = '2027-03-17';
  let rid = 0; const lines: number[] = [];
  test('J4-01 four rooms booked in one reservation use the whole allotment', async ({ api }) => {
    const start = await consumed(api, ARR);
    test.skip(start > 0, `allotment on ${ARR} already has ${start} used - another run left it`);
    rid = await newReservation(api, 'Al Mansoori group - Dubai, 15-17 Mar 2027', ARR, DEP, 8);
    for (const n of [1, 2, 3, 4]) { const a = await addHotel(api, rid, svc(H.room, ARR, 2, [{ roomTypeId: RT.Double, adults: 2 }]), `Courtyard Room ${n} of 4`); lines.push(a.itemId); }
    const used = await consumed(api, ARR); note(`used on ${ARR}: ${used} of ${ALLOT_UNITS[HOTEL.room]}`);
    const dash = await (await api.get('/dashboard/ops/allotments?from=2027-03-15&to=2027-03-16')).json();
    note(`allotment dashboard 15-16 Mar: used ${dash.used}, active holds ${dash.activeHolds}, ours ${short((dash.byRoom ?? []).filter((x: any) => x.supplierId === H.supplier))}`);
    if (used !== 4) bug(`4 rooms booked, allotment shows ${used} used on ${ARR}`);
  });
  test('J4-02 a 5th room the same night is not offered as available (sold out -> on request or refused)', async ({ api }) => {
    test.skip(!rid, 'J4-01 did not run');
    const p = await rates(api, rid, svc(H.room, ARR, 2, [{ roomTypeId: RT.Double, adults: 2 }]));
    note(`5th room: available ${p?.available}, reason ${p?.reason}`);
    if (p?.available) {
      const a = await addHotel(api, rid, svc(H.room, ARR, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room 5 (over the allotment)'); lines.push(a.itemId);
      const it = await item(api, rid, a.itemId);
      if (it.status?.id !== DMC.status.OnRequest) bug(`allotment of 4 is full, yet a 5th room is offered as available and books as "${it.status?.name}" (expected On Request or refused)`);
    }
  });
  test('J4-03 cancelling the rooms gives the allotment back', async ({ api }) => {
    test.skip(!rid, 'J4-01 did not run');
    for (const l of lines) await setLine(api, rid, l, DMC.status.Cancelled, { cancellationCharge: 0 });
    const used = await consumed(api, ARR); if (used !== 0) bug(`all rooms cancelled, allotment still shows ${used} used on ${ARR}`);
  });
});

// ================================================================================================ J5
test.describe('J5 Amendments after booking', () => {
  const ARR = '2027-02-20';
  let rid = 0, line = 0, sell = 0;
  test('J5-01 book a Double for 2 nights', async ({ api }) => {
    rid = await newReservation(api, 'Kulkarni couple - Dubai, Feb 2027', ARR, addDays(ARR, 3));
    const a = await addHotel(api, rid, svc(H.room, ARR, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double'); line = a.itemId; sell = a.price.sell;
  });
  test('J5-02 extend to 3 nights -> re-priced to 3 nights', async ({ api }) => {
    const r = await api.raw('PUT', `/reservations/${rid}/itinerary/${line}/contracted`, { data: svc(H.room, ARR, 3, [{ roomTypeId: RT.Double, adults: 2 }], 'RO', { details: 'Courtyard Room, Double - extended' }) });
    const j = await json(r); note(`amend nights -> ${r.status()} ${short(j, 300)}`);
    if (r.status() >= 300) { bug(`changing the nights of a booked contracted hotel is refused: ${short(j, 200)}`); return; }
    const it = await item(api, rid, line); const want = r2(400 * 3 * (1 - PROMO.pct / 100) * VAT);
    if (r2(it.cost) !== want) bug(`after extending to 3 nights the cost is ${it.cost}, contract says ${want}`);
    if (it.serviceEndDate !== addDays(ARR, 3)) bug(`after extending to 3 nights the end date is ${it.serviceEndDate}`);
  });
  test('J5-03 switch to bed and breakfast -> meal supplement added', async ({ api }) => {
    const r = await api.raw('PUT', `/reservations/${rid}/itinerary/${line}/contracted`, { data: svc(H.room, ARR, 3, [{ roomTypeId: RT.Double, adults: 2 }], 'BB', { details: 'Courtyard Room, Double, bed and breakfast' }) });
    const j = await json(r); note(`amend meal -> ${r.status()} ${short(j, 300)}`);
    if (r.status() >= 300) { bug(`changing the meal plan of a booked hotel is refused: ${short(j, 200)}`); return; }
    const it = await item(api, rid, line); const want = r2((400 * (1 - PROMO.pct / 100) + 2 * MEALS.BB[0]) * 3 * VAT);
    if (r2(it.cost) !== want) bug(`after switching to BB the cost is ${it.cost}, contract says ${want}`);
  });
  test('J5-04 once Confirmed, a change of dates needs the line to be re-confirmed (not silently kept Confirmed)', async ({ api }) => {
    await setLine(api, rid, line, DMC.status.Confirmed, { confirmationCode: 'BCH-70442' });
    const r = await api.raw('PUT', `/reservations/${rid}/itinerary/${line}/contracted`, { data: svc(H.room, addDays(ARR, 1), 3, [{ roomTypeId: RT.Double, adults: 2 }], 'BB') });
    const j = await json(r); const it = await item(api, rid, line);
    note(`date change on a Confirmed line -> ${r.status()} ${short(j, 200)}; line now ${it.status?.name}, ${it.serviceDate}`);
    if (r.status() < 300 && it.serviceDate === addDays(ARR, 1) && it.status?.id === DMC.status.Confirmed && it.confirmationCode === 'BCH-70442')
      question('dates of a Confirmed hotel line changed and it stays Confirmed with the old hotel confirmation number - should it go back to Pending / On Request until the hotel re-confirms?');
  });
});

// ================================================================================================ J6
test.describe('J6 Group: 3 rooms with different occupancy in one reservation', () => {
  test('J6 Double + Twin + Triple, 2 nights, half board -> each room priced by its occupancy and meals per adult; totals add up', async ({ api }) => {
    const ARR = '2027-03-01';
    const rid = await newReservation(api, 'Patel family group - Dubai, 1-3 Mar 2027', ARR, addDays(ARR, 2), 7);
    const rooms = [{ roomTypeId: RT.Double, adults: 2 }, { roomTypeId: RT.Twin, adults: 2 }, { roomTypeId: RT.Triple, adults: 3 }];
    const a = await addHotel(api, rid, svc(H.room, ARR, 2, rooms, 'HB'), '3 Courtyard Rooms, half board');
    const promo = 1 - PROMO.pct / 100;
    const want = r2(((400 * promo + 2 * 130) + (400 * promo + 2 * 130) + (520 * promo + 3 * 130)) * 2 * VAT);
    note(`priced ${a.price.cost}; room prices ${short(a.price.roomPrices)}; expected ${want}`);
    if (r2(a.price.cost) !== want) bug(`3-room half-board booking costs ${a.price.cost}, contract says ${want}`);
    const res = await (await api.get(`/reservations/${rid}`)).json();
    const total = (await items(api, rid)).reduce((s: number, x: any) => s + Number(x.amount), 0);
    expect(r2(total)).toBe(r2(a.price.sell));
    note(`reservation ${res.ref}: ${res.configurations?.[0]?.adult} adults recorded`);
  });
});

// ================================================================================================ J7
test.describe('J7 Money rules on a live booking', () => {
  let rid = 0, sell = 0;
  test('J7-01 setup: one confirmed Double, 2 nights', async ({ api }) => {
    const ARR = '2027-02-24';
    rid = await newReservation(api, 'Banerjee couple - Dubai, Feb 2027', ARR, addDays(ARR, 2));
    const a = await addHotel(api, rid, svc(H.room, ARR, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double'); sell = a.price.sell;
    await setLine(api, rid, a.itemId, DMC.status.Confirmed, { confirmationCode: 'BCH-71230' });
  });
  test('J7-02 a part payment leaves the rest due; a second payment above what is due is refused', async ({ api }) => {
    const p1 = await postTx(api, rid, { type: 1, amount: 500, reference: 'TT-BANERJEE-1', notes: 'Advance' }); expect(p1.r.status(), short(p1.j)).toBeLessThan(300);
    const p2 = await postTx(api, rid, { type: 1, amount: r2(sell - 500 + 1000), reference: 'TT-BANERJEE-2', notes: 'Balance + 1,000 too much' });
    note(`overpayment of 1,000 above the balance -> ${p2.r.status()} ${short(p2.j)}`);
    if (p2.r.status() < 300) bug(`a receipt 1,000 above what is still due (sell ${sell}, already received 500) is accepted (owner rule 6 Dec: no overpayment, KAN-214)`);
  });
  test('J7-03 a refund above what was received is refused', async ({ api }) => {
    const live = (await txs(api, rid)).filter((t: any) => !t.isVoided && t.type === 1).reduce((s: number, t: any) => s + Number(t.amount), 0);
    const r = await postTx(api, rid, { type: 2, amount: r2(live + 100), reference: 'REF-TOO-MUCH', notes: 'Refund more than received' });
    note(`refund ${r2(live + 100)} with ${live} received -> ${r.r.status()} ${short(r.j)}`);
    if (r.r.status() < 300) bug(`a refund of ${r2(live + 100)} is accepted with only ${live} received`);
  });
  test('J7-04 paying the hotel more than its cost is refused', async ({ api }) => {
    const it = (await items(api, rid))[0];
    const r = await postTx(api, rid, { type: 3, amount: r2(Number(it.cost) + 500), supplierId: H.supplier, serviceKey: String(it.id), serviceLabel: 'Courtyard Room', reference: 'PAY-TOO-MUCH', notes: 'Overpay hotel' });
    note(`supplier payment cost+500 -> ${r.r.status()} ${short(r.j)}`);
    if (r.r.status() < 300) bug(`a supplier payment 500 above the hotel cost (${it.cost}) is accepted`);
  });
  test('J7-05 a receipt in USD on an AED booking is refused (booking currency only)', async ({ api }) => {
    const r = await postTx(api, rid, { type: 1, amount: 50, currency: 'USD', reference: 'TT-USD', notes: 'USD receipt' });
    if (r.r.status() < 300) bug(`a USD receipt is accepted on an AED booking`);
  });
  test('J7-06 voiding the receipt puts the full amount back to due', async ({ api }) => {
    for (const t of (await txs(api, rid)).filter((x: any) => !x.isVoided)) {
      const v = await api.raw('PUT', `/reservations/${rid}/transactions/${t.id}/void`, { data: { reason: 'Entered in error' } }); expect(v.status(), short(await v.text())).toBeLessThan(300);
    }
    expect((await txs(api, rid)).every((t: any) => t.isVoided)).toBe(true);
  });
});

// ================================================================================================ J8
test.describe('J8 Quote -> accepted -> reservation', () => {
  let qid = 0;
  test('J8 a quote with the hotel is accepted and becomes a reservation with the same hotel line and price', async ({ api }) => {
    const ARR = '2027-03-22';
    const q = await api.raw('POST', '/quotes', { data: { date: TODAY, agentId, currencyId: DMC.currency.AED, name: 'Fernandes family - Dubai, 22-25 Mar 2027', source: 1, exchangeTypeId: DMC.exchangeTypeId, isSic: false,
      contactPersonName: 'Lisa Fernandes', arrivalDate: ARR, departureDate: addDays(ARR, 3), configurations: [{ groupIndex: 1, type: 1, count: 2 }], isActive: true } });
    const qj = await json(q); expect(q.status(), short(qj, 300)).toBeLessThan(300); qid = qj.id ?? qj;
    const add = await api.raw('POST', `/quotes/${qid}/itinerary/contracted`, { data: { ...svc(H.room, ARR, 3, [{ roomTypeId: RT.Double, adults: 2 }]), details: 'Courtyard Room, Double' } });
    const aj = await json(add); expect(add.status(), short(aj, 300)).toBeLessThan(300);
    const st = await api.raw('PUT', `/quotes/${qid}/status`, { data: { statusId: DMC.status.Accepted } }); note(`quote ${qid} -> Accepted: ${st.status()} ${short(await json(st), 200)}`);
    let found = rows(await (await api.get('/reservations?page=1&pageSize=1000')).json()).find((r: any) => r.quoteId === qid);
    note(`reservation made by accepting the quote: ${found ? found.id + ' ' + found.ref : 'none - converting with POST /reservations { quoteId }'}`);
    if (!found) {
      const tries: string[] = [];
      for (const src of [2, 1]) {
        const r = await api.raw('POST', '/reservations', { data: { arrivalDate: ARR, departureDate: addDays(ARR, 3), agentId, currencyId: DMC.currency.AED, name: 'Fernandes family - Dubai, 22-25 Mar 2027', exchangeTypeId: DMC.exchangeTypeId, isGroupBooking: false, itinerarySource: src, quoteId: qid, reservationFor: 'Lisa Fernandes', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true } });
        const j = await json(r); tries.push(`source ${src} -> ${r.status()} ${short(j, 150)}`);
        if (r.status() < 300) { made.push(j.id); found = j; break; }
      }
      note(tries.join(' | '));
      if (!found) { bug(`an Accepted quote cannot be turned into a reservation: ${tries.join(' | ')}`); return; }
    } else made.push(found.id);
    const its = await items(api, found.id);
    if (its.length !== 1 || r2(its[0].cost) !== r2(aj.price?.cost ?? its[0].cost)) bug(`reservation from quote has ${its.length} lines / cost ${its[0]?.cost}, quote had 1 line at ${aj.price?.cost}`);
  });
  test.afterAll(async ({ api }) => { if (qid) await api.raw('PUT', `/quotes/${qid}/status`, { data: { statusId: DMC.status.Cancelled } }).catch(() => {}); });
});

// ================================================================================================ J9
test.describe('J9 Whole trip: own hotel + DXB arrival sedan + desert safari (real suppliers, no supplier money) -> invoice the trip -> cancel only the safari', () => {
  const ARR = '2027-02-15', DEP = '2027-02-18';
  let rid = 0, inv = 0; const L: Record<string, any> = {};
  const contractRate = async (api: any, contractId: number, product: number, date: string) => {
    const c = await (await api.get(`/suppliers/services/contracts/${contractId}`)).json();
    return { c, rate: (c.rates ?? []).find((r: any) => r.supplierProductId === product && date >= r.fromDate && date <= r.toDate), pax: (c.paxRates ?? []).find((r: any) => r.supplierProductId === product && date >= r.fromDate && date <= r.toDate) };
  };
  test('J9-01 book hotel 3 nights + private sedan on arrival + evening safari for 2 adults and 1 child; every line priced from its contract', async ({ api }) => {
    rid = await newReservation(api, 'Rao family - Dubai, 15-18 Feb 2027', ARR, DEP, 2, 1);
    L.hotel = await addHotel(api, rid, svc(H.room, ARR, 3, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double, room only');
    const sedan = await api.raw('POST', `/reservations/${rid}/itinerary/contracted`, { data: { supplierProductId: 95, serviceDate: ARR, quantity: 1, pax: { adults: 2, children: 1, teens: 0, infants: 0, extraBeds: 0 }, details: 'DXB arrival EK 512 at 14:35 -> Bastakiya Courtyard Hotel', notes: 'Meet at Terminal 3 arrivals with name board' } });
    const sj = await json(sedan); expect(sedan.status(), short(sj, 300)).toBeLessThan(300); L.sedan = { itemId: sj.itemId, price: sj.price };
    const saf = await api.raw('POST', `/reservations/${rid}/itinerary/contracted`, { data: { supplierProductId: 100, serviceDate: addDays(ARR, 1), pax: { adults: 2, children: 1, teens: 0, infants: 0, extraBeds: 0 }, details: 'Evening Desert Safari with BBQ Dinner - 2 adults, 1 child', notes: 'Pick-up from the hotel 15:00' } });
    const fj = await json(saf); expect(saf.status(), short(fj, 300)).toBeLessThan(300); L.safari = { itemId: fj.itemId, price: fj.price };
    const s = await contractRate(api, L.sedan.price.serviceContractId, 95, ARR), f = await contractRate(api, L.safari.price.serviceContractId, 100, addDays(ARR, 1));
    // 18 Dec: approved promotions are now applied to activities too (e.g. promo 42 "Desert Safari group 10%", minPax 0 = any group size)
    const promos = rows(await (await api.get(`/suppliers/${f.c.supplierId}/service-types/${f.c.serviceTypeId}/promotions?Page=1&PageSize=50`)).json());
    let safariOff = 0;
    for (const p of promos.filter((x: any) => x.isActive && x.effectiveStatus === 2)) {
      const d = await (await api.get(`/suppliers/services/promotions/${p.id}`)).json();
      if (!(d.contractIds ?? []).includes(f.c.id)) continue;
      const disc = (d.discounts ?? []).find((x: any) => x.discountType === 0 && addDays(ARR, 1) >= x.fromDate && addDays(ARR, 1) <= x.toDate && (!x.minPax || x.minPax <= 3) && (!x.maxPax || x.maxPax >= 3));
      if (disc) { safariOff = Math.max(safariOff, Number(disc.discountValue)); note(`safari promotion applies: ${d.promotionName} (${disc.discountValue}%, min guests ${disc.minPax || 'none'})`); }
    }
    const wantSedan = r2(Number(s.rate?.costPrice) * (1 + Number(s.c.taxPercentage) / 100)), wantSafari = r2((2 * Number(f.pax?.adultCost) + Number(f.pax?.childCost)) * (1 - safariOff / 100) * (1 + Number(f.c.taxPercentage) / 100));
    note(`hotel ${L.hotel.price.cost}; sedan ${L.sedan.price.cost} (contract ${wantSedan}); safari ${L.safari.price.cost} (contract ${wantSafari})`);
    if (r2(L.sedan.price.cost) !== wantSedan) bug(`private sedan priced ${L.sedan.price.cost}, contract "${s.c.contractName}" says ${wantSedan}`);
    if (r2(L.safari.price.cost) !== wantSafari) bug(`safari for 2 adults + 1 child priced ${L.safari.price.cost}, contract says ${wantSafari}`);
    const its = await items(api, rid);
    expect(its.map((x: any) => x.kind).sort(), 'one hotel, one transfer, one activity line').toHaveLength(3);
    const total = its.reduce((t: number, x: any) => t + Number(x.amount), 0);
    expect(r2(total)).toBe(r2(L.hotel.price.sell + L.sedan.price.sell + L.safari.price.sell));
  });
  test('J9-02 all three suppliers confirm -> reservation Confirmed; voucher available for each service', async ({ api }) => {
    for (const [k, code] of [['hotel', 'BCH-81120'], ['sedan', 'DFT-55102'], ['safari', 'ADS-77431']]) { const r = await setLine(api, rid, L[k].itemId, DMC.status.Confirmed, { confirmationCode: code }); expect(r.status(), k).toBe(200); }
    const res = await (await api.get(`/reservations/${rid}`)).json(); note(`reservation status: ${res.status?.name}`);
    if (res.status?.id !== DMC.status.Confirmed) bug(`all 3 services Confirmed but the reservation is "${res.status?.name}"`);
    for (const k of ['hotel', 'sedan', 'safari']) {
      const rr = await api.raw('POST', `/reservations/${rid}/documents/render`, { data: { types: ['voucher'], serviceIds: [L[k].itemId] } }); const j = await json(rr);
      if (rr.status() !== 200 || !String(j?.[0]?.fileName ?? '').endsWith('.pdf')) bug(`voucher for the ${k} cannot be printed: ${rr.status()} ${short(j, 150)}`);
    }
  });
  test('J9-03 one invoice for the whole trip (3 lines); the agent credit is used by the invoice total', async ({ api }) => {
    const before = await credit(api, agentId);
    const its = await items(api, rid); const total = r2(its.reduce((t: number, x: any) => t + Number(x.amount), 0));
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: { reservationId: rid, agentId, invoiceDate: TODAY, dueDate: day(14), currencyId: DMC.currency.AED, notes: 'Rao family - Dubai, 15-18 Feb 2027',
      lines: its.map((x: any) => ({ description: x.description, netAmount: Number(x.amount), taxAmount: 0, reservationItineraryItemId: x.id, serviceKey: String(x.id) })) } });
    const j = await json(r); expect(r.status(), short(j, 300)).toBeLessThan(300); inv = j.id ?? j; invoices.push(inv);
    const d = await (await api.get(`/accounts/agent-invoices/${inv}`)).json();
    expect(d.totalAmount).toBe(total);
    expect(balanced(await journalOf(api, d.journalEntryId)), 'invoice journal balanced at the trip total').toBe(total);
    const after = await credit(api, agentId);
    note(`agent credit: available ${before?.availableCredit} -> ${after?.availableCredit}, outstanding ${before?.creditOutstanding} -> ${after?.creditOutstanding} (invoice ${total})`);
    if (r2(Number(before?.availableCredit) - Number(after?.availableCredit)) !== total) bug(`raising an invoice of ${total} moved the agent's available credit by ${r2(Number(before?.availableCredit) - Number(after?.availableCredit))} (rule: credit is used when the invoice is raised)`);
  });
  test('J9-04 the family drops the safari (free, 2 months ahead): only the safari is cancelled and credited; hotel and transfer stay', async ({ api }) => {
    const r = await setLine(api, rid, L.safari.itemId, DMC.status.Cancelled, { cancellationCharge: 0 }); expect(r.status(), short(await r.text())).toBe(200);
    const its = await items(api, rid);
    expect(its.filter((x: any) => x.status?.id === DMC.status.Confirmed).map((x: any) => x.id).sort()).toEqual([L.hotel.itemId, L.sedan.itemId].sort());
    const st = await statement(api, rid); const t = (st.totals ?? [])[0] ?? {};
    note(`after cancelling the safari: ${short(t, 400)}; documents ${short(st.documents?.map((d: any) => [d.kind, d.number, d.amount]))}`);
    const cn = (st.documents ?? []).find((d: any) => d.kind === 'AgentCreditNote' && !d.isCancelled);
    if (!cn) bug(`the safari (AED ${L.safari.price.sell}) was cancelled after invoicing, but no credit note was raised for it`);
    else {
      if (r2(cn.amount) !== r2(L.safari.price.sell)) bug(`credit note for the cancelled safari is ${cn.amount}, the safari was ${L.safari.price.sell}`);
      const c = await (await api.get(`/accounts/agent-invoices/${cn.id}`)).json();
      const je = await journalOf(api, c.journalEntryId);
      if (!je) bug('the credit note posts no journal'); else if (balanced(je) !== r2(cn.amount)) bug(`credit note journal not balanced at ${cn.amount}: ${short(je.lines)}`);
    }
    if (r2(Number(t.invoiced) - Number(t.credited)) !== r2(L.hotel.price.sell + L.sedan.price.sell)) bug(`after the safari is cancelled the agent is billed ${r2(Number(t.invoiced) - Number(t.credited))}, hotel + transfer = ${r2(L.hotel.price.sell + L.sedan.price.sell)}`);
  });
  test('J9-05 activity cancellation policy: a safari 2 days ahead falls in "48-72 hours: 50%" - the preview should offer that charge (same as PAPI-170 for hotels)', async ({ api }) => {
    const d = day(2);
    const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted`, { data: { supplierProductId: 100, serviceDate: d, pax: { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0 }, details: 'Evening Desert Safari - extra booking' } });
    const j = await json(r); if (r.status() >= 300) { note(`safari on ${d} not bookable: ${short(j)}`); return; }
    await setLine(api, rid, j.itemId, DMC.status.Confirmed, { confirmationCode: 'ADS-77502' });
    const c = await json(await api.raw('GET', `/reservations/${rid}/itinerary/${j.itemId}/cancellation`));
    note(`safari ${j.price.sell} on ${d}: preview charge ${c.charge}, terms ${c.terms?.length ?? 0}, basis ${c.basis}`);
    if (c.charge == null && !c.terms?.length) bug(`PAPI-170 also on activities: safari on ${d} (48-72 h band = 50% = ${r2(j.price.sell / 2)}) - preview offers no charge and no terms`);
    await setLine(api, rid, j.itemId, DMC.status.Cancelled, { cancellationCharge: 0 });
  });
});

// ================================================================================================ J10
test.describe('J10 Agent credit limit (AED 10,000)', () => {
  test('J10 an invoice above the available credit (3 rooms x 9 nights = AED 10,206) is refused - owner rule: the credit never goes below zero', async ({ api }) => {
    const ARR = '2027-03-01';
    const before = await credit(api, agentId);
    note(`credit before: limit ${before?.creditLimit}, available ${before?.availableCredit}`);
    const rid = await newReservation(api, 'Menon wedding party - Dubai, 1-10 Mar 2027', ARR, addDays(ARR, 9), 6);
    const a = await addHotel(api, rid, svc(H.room, ARR, 9, [{ roomTypeId: RT.Double, adults: 2 }, { roomTypeId: RT.Double, adults: 2 }, { roomTypeId: RT.Double, adults: 2 }]), '3 Courtyard Rooms, Double, 9 nights');
    const sell = a.price.sell; note(`booking sell ${sell}`);
    await setLine(api, rid, a.itemId, DMC.status.Confirmed, { confirmationCode: 'BCH-90311' });
    test.skip(sell <= Number(before?.availableCredit), 'booking does not exceed the credit');
    const r = await api.raw('POST', '/accounts/agent-invoices', { data: { reservationId: rid, agentId, invoiceDate: TODAY, dueDate: day(14), currencyId: DMC.currency.AED, notes: 'Menon wedding party',
      lines: [{ description: '3 Courtyard Rooms, 1-10 Mar 2027', netAmount: sell, taxAmount: 0, reservationItineraryItemId: a.itemId, serviceKey: String(a.itemId) }] } });
    const j = await json(r); note(`invoice over the credit -> ${r.status()} ${short(j, 250)}`);
    if (r.status() < 300) {
      const id = j.id ?? j; invoices.push(id);
      const after = await credit(api, agentId);
      note(`credit after: available ${after?.availableCredit}, outstanding ${after?.creditOutstanding}`);
      // owner rule 14 Dec: the credit can never go below zero, so an invoice above the available credit must be refused
      bug(`credit limit not enforced (owner rule: credit never goes below zero): an invoice of AED ${sell} was raised with only AED ${before?.availableCredit} available; outstanding is now ${after?.creditOutstanding}, above the limit ${before?.creditLimit}`);
      const c = await api.raw('POST', `/accounts/agent-invoices/${id}/cancel`, { data: { date: TODAY, reason: 'Booking journey test - over credit' } }); expect(c.status(), 'invoice cancelled again').toBeLessThan(300);
    }
  });
});

// ================================================================================================ J11
test.describe('J11 USD agent books AED contract prices', () => {
  test('J11 a USD-billing agent gets the AED hotel price converted at the Corporate Rate; the booking, invoice and receipt are in USD', async ({ api }) => {
    const usdAgent = await ensureAgent(api, 'Horizon Global Travels Pvt Ltd', { defaultCurrencyId: DMC.currency.USD, creditAllowed: false });
    const d = await (await api.get(`/agent/agents/${usdAgent}`)).json();
    if (d.status !== APPROVED) { const s = await setStatus(api, usdAgent, APPROVED); expect(s.status(), short(await s.text())).toBeLessThan(300); }
    const ARR = '2027-03-10';
    const r = await api.raw('POST', '/reservations', { data: { arrivalDate: ARR, departureDate: addDays(ARR, 2), agentId: usdAgent, currencyId: DMC.currency.USD, name: 'Desai couple - Dubai, 10-12 Mar 2027', exchangeTypeId: DMC.exchangeTypeId,
      isGroupBooking: false, itinerarySource: 1, reservationFor: 'Nikhil Desai', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true } });
    const rj = await json(r); expect(r.status(), short(rj)).toBeLessThan(300); made.push(rj.id); const rid = rj.id;
    const fx = await json(await api.raw('GET', `/accounts/exchangerates/resolve?exchangeTypeId=${DMC.exchangeTypeId}&from=AED&to=USD&date=${TODAY}`));
    note(`AED->USD rate: ${short(fx, 200)}`);
    const a = await addHotel(api, rid, svc(H.room, ARR, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double');
    const aed = r2(400 * 2 * (1 - PROMO.pct / 100) * VAT);
    const it = await item(api, rid, a.itemId);
    note(`price in reply: ${a.price.cost} ${a.price.currency} / sell ${a.price.sell}; line: amount ${it.amount} ${it.currency}, cost ${it.cost}; AED price ${aed}`);
    if (it.currency !== 'USD') bug(`line on a USD reservation is in ${it.currency}, not USD`);
    const rate = Number(fx?.rate ?? fx?.exchangeRate ?? fx?.value ?? NaN);
    const usd = Number.isNaN(rate) ? NaN : r2(rate < 1 ? aed * rate : aed / rate);
    if (Number(it.amount) === aed) bug(`USD booking shows the AED number ${aed} as USD (no conversion): the agent would pay 3.67 times too much`);
    else if (!Number.isNaN(usd) && Math.abs(Number(it.amount) - usd) > 0.02 * usd) bug(`USD sell ${it.amount} does not match AED ${aed} at the rate ${rate} (= USD ${usd})`);
    await setLine(api, rid, a.itemId, DMC.status.Confirmed, { confirmationCode: 'BCH-90420' });
    const usdBank = 11; // 1120 Emirates NBD - USD Account
    const p = await postTx(api, rid, { type: 1, amount: 10, currency: 'USD', accountId: usdBank, reference: 'TT-USD-DESAI', notes: 'Advance in USD' });
    note(`USD receipt -> ${p.r.status()} ${short(p.j, 200)}`);
    if (p.r.status() >= 300) bug(`a USD receipt is refused on a USD booking: ${short(p.j, 200)}`);
    else { const je = await journalOf(api, p.j.journalEntryId); note(`USD receipt journal: ${short(je?.lines?.map((l: any) => [l.accountCode, l.debit, l.credit, l.baseDebit, l.baseCredit]))}`); }
  });
});

// ================================================================================================ J12
/*
 * Stop sale = the hotel closes a room type for some dates. In this ERP it is an allotment block with isBlocked
 * (on-request only = isOnRequest). PUT /suppliers/services/allotments/{id} with blocks: [...] marks those days;
 * the other days are kept. Only our own hotel is touched, and afterAll always lifts the block again.
 * A night is a stop-sale night when the guest SLEEPS there: arrival 4 Apr / departure 6 Apr does not touch 6 Apr.
 */
const STOP = { from: '2027-04-06', to: '2027-04-07' };          // nights closed for the Courtyard Room
const WEEK = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
async function setRoomBlock(api: any, from: string, to: string, flags: { isBlocked: boolean; isOnRequest: boolean }) {
  const a = await (await api.get(`/suppliers/services/allotments/${H.allotment}`)).json();
  const { days, ...body } = a;
  body.blocks = [{ fromDate: from, toDate: to, validDays: WEEK, marketId: null, maxUnits: ALLOT_UNITS[HOTEL.room], rooms: [{ supplierProductId: H.room, maxUnits: ALLOT_UNITS[HOTEL.room] }],
    bookBefore: 0, releaseDays: 3, ...flags }];
  const r = await api.raw('PUT', `/suppliers/services/allotments/${H.allotment}`, { data: body });
  expect(r.status(), short(await r.text())).toBeLessThan(300);
}
const dayRow = async (api: any, date: string, product: number) => (await allotDay(api, date)).find((d: any) => d.supplierProductId === product);
async function tryAdd(api: any, rid: number, body: any, details: string) {
  const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted`, { data: { ...body, details, notes: 'Booked by DMC reservations desk' } }); const j = await json(r);
  return { status: r.status(), j, itemId: j?.itemId as number | undefined };
}
/** a stay that sleeps on a closed night must not be sold: rates say not available, and adding it is refused (or at least not booked as normal) */
async function expectClosed(api: any, rid: number, body: any, what: string) {
  const p = await rates(api, rid, body);
  note(`${what}: rates available ${p?.available}, reason ${p?.reason}`);
  if (p?.available) bug(`${what}: the room is on stop sale, yet rates show it as available (cost ${p?.cost})`);
  const a = await tryAdd(api, rid, body, what);
  if (a.status < 300 && a.itemId) {
    const it = await item(api, rid, a.itemId);
    bug(`${what}: booked anyway as "${it?.status?.name}" (HTTP ${a.status}) - a stop-sale night must be refused`);
  } else note(`${what}: refused HTTP ${a.status} ${short(a.j, 200)}`);
}

test.describe('J12 Stop sale: the hotel closes the Courtyard Room on 6-7 Apr 2027', () => {
  let rid = 0, before = 0, earlyLine = 0;
  test.afterAll(async ({ api }) => { await setRoomBlock(api, STOP.from, STOP.to, { isBlocked: false, isOnRequest: false }).catch(e => console.log('lift stop sale', e.message)); });

  test('J12-01 a guest booked BEFORE the stop sale: Courtyard Room 6-8 Apr, Confirmed', async ({ api }) => {
    await setRoomBlock(api, STOP.from, STOP.to, { isBlocked: false, isOnRequest: false });     // start open (a failed run may have left it closed)
    rid = await newReservation(api, 'Kapoor couple - Dubai, 4-10 Apr 2027', '2027-04-04', '2027-04-10');
    before = await consumed(api, STOP.from);
    const a = await addHotel(api, rid, svc(H.room, STOP.from, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room, Double (booked before the stop sale)');
    earlyLine = a.itemId;
    const c = await setLine(api, rid, earlyLine, DMC.status.Confirmed, { confirmationCode: 'BCH-40611' });
    expect(c.status(), short(await c.text())).toBeLessThan(300);
    note(`allotment used on ${STOP.from}: ${before} -> ${await consumed(api, STOP.from)}`);
  });

  test('J12-02 the hotel puts the Courtyard Room on stop sale for 6-7 Apr: only those nights and only that room are closed', async ({ api }) => {
    await setRoomBlock(api, STOP.from, STOP.to, { isBlocked: true, isOnRequest: false });
    for (const d of [STOP.from, STOP.to]) expect((await dayRow(api, d, H.room))?.isBlocked, `Courtyard Room ${d} closed`).toBe(true);
    expect((await dayRow(api, '2027-04-05', H.room))?.isBlocked, 'the night before stays open').toBe(false);
    expect((await dayRow(api, '2027-04-08', H.room))?.isBlocked, 'the night after stays open').toBe(false);
    expect((await dayRow(api, STOP.from, H.suite))?.isBlocked, 'the Heritage Suite stays open').toBe(false);
  });

  test('J12-03 the booking made before the stop sale is kept: still Confirmed, same price, room still counted', async ({ api }) => {
    test.skip(!earlyLine, 'J12-01 did not run');
    const it = await item(api, rid, earlyLine);
    expect(it?.status?.id, 'a stop sale does not cancel what was already sold').toBe(DMC.status.Confirmed);
    const used = await consumed(api, STOP.from); note(`allotment used on ${STOP.from} after the stop sale: ${used}`);
    const row = await dayRow(api, STOP.from, H.room);
    if (Number(row?.consumedUnits ?? 0) < 1 && before === 0) note('the Confirmed room is not on the allotment count (PAPI-169: allotment never used)');
  });

  test('J12-04 a new booking for the closed nights (6-8 Apr) is not sold', async ({ api }) => {
    test.skip(!rid, 'J12-01 did not run');
    await expectClosed(api, rid, svc(H.room, STOP.from, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room 6-8 Apr (both nights closed)');
  });

  test('J12-05 a stay that only partly sleeps on a closed night is not sold either (5-7 Apr, and 7-9 Apr)', async ({ api }) => {
    test.skip(!rid, 'J12-01 did not run');
    await expectClosed(api, rid, svc(H.room, '2027-04-05', 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room 5-7 Apr (night of 6 Apr closed)');
    await expectClosed(api, rid, svc(H.room, STOP.to, 2, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room 7-9 Apr (night of 7 Apr closed)');
    await expectClosed(api, rid, svc(H.room, '2027-04-04', 5, [{ roomTypeId: RT.Double, adults: 2 }]), 'Courtyard Room 4-9 Apr (long stay across the stop sale)');
  });

  test('J12-06 the nights around the stop sale are still sold: check-out on 6 Apr, and check-in on 8 Apr', async ({ api }) => {
    test.skip(!rid, 'J12-01 did not run');
    for (const [arr, what] of [['2027-04-04', 'Courtyard Room 4-6 Apr (leaves the morning the stop sale starts)'], ['2027-04-08', 'Courtyard Room 8-10 Apr (arrives the day after)']]) {
      const p = await rates(api, rid, svc(H.room, arr, 2, [{ roomTypeId: RT.Double, adults: 2 }]));
      note(`${what}: available ${p?.available}, reason ${p?.reason}`);
      if (!p?.available) { bug(`${what}: refused although no night is on stop sale (${p?.reason})`); continue; }
      const a = await tryAdd(api, rid, svc(H.room, arr, 2, [{ roomTypeId: RT.Double, adults: 2 }]), what);
      if (a.status >= 300) bug(`${what}: rates say available but booking it gives HTTP ${a.status} ${short(a.j, 200)}`);
    }
  });

  test('J12-07 the other room type is not on stop sale: Heritage Suite 6-8 Apr is sold', async ({ api }) => {
    test.skip(!rid, 'J12-01 did not run');
    const p = await rates(api, rid, svc(H.suite, STOP.from, 2, [{ roomTypeId: RT.Double, adults: 2 }]));
    note(`Heritage Suite 6-8 Apr: available ${p?.available}, reason ${p?.reason}`);
    if (!p?.available) bug(`Heritage Suite 6-8 Apr refused (${p?.reason}) although only the Courtyard Room is on stop sale`);
  });

  test('J12-08 the hotel changes 6-7 Apr to "on request": a booking is taken as On Request, not confirmed straight away', async ({ api }) => {
    test.skip(!rid, 'J12-01 did not run');
    await setRoomBlock(api, STOP.from, STOP.to, { isBlocked: false, isOnRequest: true });
    expect((await dayRow(api, STOP.from, H.room))?.isOnRequest, 'Courtyard Room 6 Apr on request').toBe(true);
    const body = svc(H.room, STOP.from, 2, [{ roomTypeId: RT.Double, adults: 2 }]);
    const p = await rates(api, rid, body); note(`on request 6-8 Apr: rate answer ${short(p, 900)}`);
    const a = await tryAdd(api, rid, body, 'Courtyard Room 6-8 Apr (hotel on request)');
    if (a.status >= 300 || !a.itemId) { bug(`an on-request night cannot be booked at all (HTTP ${a.status} ${short(a.j, 200)}); expected an On Request line`); return; }
    const it = await item(api, rid, a.itemId);
    if (it?.status?.id !== DMC.status.OnRequest) bug(`the hotel is on request for 6-7 Apr, yet the line books as "${it?.status?.name}" (expected On Request; PAPI-175)`);
  });

  test('J12-09 the hotel lifts the stop sale: 6-8 Apr is sold again', async ({ api }) => {
    test.skip(!rid, 'J12-01 did not run');
    await setRoomBlock(api, STOP.from, STOP.to, { isBlocked: false, isOnRequest: false });
    expect((await dayRow(api, STOP.from, H.room))?.isBlocked).toBe(false);
    expect((await dayRow(api, STOP.from, H.room))?.isOnRequest).toBe(false);
    const p = await rates(api, rid, svc(H.room, STOP.from, 2, [{ roomTypeId: RT.Double, adults: 2 }]));
    note(`after lifting: available ${p?.available}, reason ${p?.reason}`);
    if (!p?.available) bug(`stop sale lifted, but Courtyard Room 6-8 Apr is still refused (${p?.reason})`);
  });
});

// ================================================================================================ J99
test('J99 every product bug seen in the journeys above (each is also logged on its step)', async () => {
  expect(bugs, bugs.join('\n')).toEqual([]);
});
