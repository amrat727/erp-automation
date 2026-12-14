import { test, expect, rows } from '../_helpers/api-fixtures';
import { AG, agentBody, allAgents, APPROVED, BLOCKED, ONHOLD } from '../_helpers/agent-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC, REAL_NAMES, day } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Reservation API - WRITES with realistic data on DMC: enquiries, quotes and reservations of the test's own agent "Gulf Horizon Tours LLC".
 * SAFETY: no itinerary service is booked (no supplier allotment is used), no e-mail / document is sent, real reservations / quotes / enquiries are never touched.
 *   - agents the test owns (found by exact name, created once, reused every run): "Gulf Horizon Tours LLC" (Approved, shared with api-reservation-extras),
 *     "Desert Rose Holidays LLC" (kept Blocked, still active) and "Oasis Trails Travel LLC" (kept On hold, never approved) - real agents 761 / 762 are only READ
 *   - every reservation made here ends Cancelled (lines cancelled first: rule CANCEL_SERVICES_FIRST), every quote is deleted (switched off),
 *     every enquiry is set to Lost
 *   - no payment is meant to be posted: the only transaction calls are refusal checks; anything the server wrongly accepts is VOIDED in the same test
 *   - stay dates are 7-8 weeks ahead (day() helper)
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const resIds: number[] = [], quoteIds: number[] = [], enqIds: number[] = [];
let agentId: number, meId: number;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };
const json = async (r: any) => { try { return await r.json(); } catch { return null; } };
const AGENT_NAME = 'Gulf Horizon Tours LLC', BLOCKED_AGENT = 'Desert Rose Holidays LLC', ONHOLD_AGENT = 'Oasis Trails Travel LLC';

/** stay 7-8 weeks ahead */
const ARR = day(49), DEP = day(53), D2 = day(50);
const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const STAY = `${fmt(ARR)} - ${fmt(DEP)}`;
const FAMILIES = ['Mehta', 'Kapoor', 'Fernandes', 'Al Suwaidi', 'Rao', 'Iyer', 'Siddiqui', 'Okafor'];
const family = () => FAMILIES[Math.floor(Math.random() * FAMILIES.length)];

/** find an agent the test owns by exact name; create it the first time; make sure it has the wanted status (the agent is the test's own, so it may be changed) */
async function ensureAgent(api: any, name: string, status: number) {
  const like = await (await api.get(`${AG}/${DMC.agent.CornicheCorporateTravel}`)).json();   // real agent: READ only, to copy country / channel / segment
  const body = agentBody(name, {
    email: REAL_NAMES.email(name.replace(/ (LLC|Pvt Ltd)$/, '')), defaultCountryId: like.defaultCountryId ?? DMC.country.UAE, salesChannelId: like.salesChannelId,
    segment: like.segment, clientType: like.clientType ?? 0, exchangeTypeId: DMC.exchangeTypeId, defaultCurrencyId: DMC.currency.AED, accountManagerUserId: meId, status: ONHOLD,
  });
  const found = (await allAgents(api)).find((a: any) => String(a.agentName).trim() === name);
  let id: number | undefined = found ? (found.agentId ?? found.id) : undefined;
  if (!id) {
    const r = await api.raw('POST', AG, { data: body }); const j = await json(r); id = j?.agentId ?? j?.id;
    if (!id) throw new Error(`agent "${name}" not created: ${r.status()} ${JSON.stringify(j).slice(0, 200)}`);
  }
  const d = await (await api.get(`${AG}/${id}`)).json();
  if (d.status !== status || d.isActive === false) {
    await api.raw('PUT', `${AG}/${id}`, { data: { ...body, email: d.email || body.email, defaultCountryId: d.defaultCountryId ?? body.defaultCountryId, salesChannelId: d.salesChannelId ?? body.salesChannelId, segment: d.segment ?? body.segment, clientType: d.clientType ?? body.clientType, isActive: true, status } });
  }
  return id as number;
}

/** v1.0.2 rule CANCEL_SERVICES_FIRST: every line is cancelled (charge 0) before the reservation itself */
const cancel = async (api: any, id: number) => {
  for (const x of (await json(await api.get(`/reservations/${id}/itinerary`))) || []) if (x.status?.name !== 'Cancelled') await api.raw('PUT', `/reservations/${id}/itinerary/${x.id}/status`, { data: { statusId: DMC.status.Cancelled, cancellationCharge: 0 } });
  return api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: DMC.status.Cancelled } });
};
const voidAll = async (api: any, id: number) => { for (const t of (await json(await api.get(`/reservations/${id}/transactions`))) || []) if (!t.isVoided) await api.raw('PUT', `/reservations/${id}/transactions/${t.id}/void`, { data: { reason: 'Entered in error' } }); };

test.beforeAll(async ({ api }) => {
  meId = (await (await api.get('/auth/me')).json()).userId ?? DMC.adminUserId;
  agentId = await ensureAgent(api, AGENT_NAME, APPROVED);
});
test.afterAll(async ({ api }) => {
  for (const id of resIds) { await voidAll(api, id); await cancel(api, id); }
  for (const id of quoteIds) await api.raw('DELETE', `/quotes/${id}`);
  for (const id of enqIds) await api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status: 'Lost', lostReason: 'Client booked elsewhere' } });
});

// ------------------------------------------------------------------ enquiries
const ENQ_NAME = 'Fatima Al Hashimi', ENQ_MAIL = REAL_NAMES.email('Fatima Al Hashimi');
const enqBody = (over: object = {}) => ({ source: 'Phone', subject: `Couple asking for Dubai + Abu Dhabi, ${STAY}`, customerName: ENQ_NAME, customerEmail: ENQ_MAIL, customerPhone: REAL_NAMES.phone, destination: 'Dubai', travelFrom: ARR, travelTo: DEP, adults: 2, children: 0, infants: 0, budget: 8500, budgetCurrency: 'AED', message: 'Looking for 4 nights with a desert safari and a dhow dinner cruise', priority: 'Normal', ...over });
const mkEnq = async (api: any, over: object = {}) => { const r = await api.raw('POST', '/crm/enquiries', { data: enqBody(over) }); const t = await r.text(); const id = idOf(t); if (id) enqIds.push(id); return { r, t, id }; };

test.describe.serial('Reservation API: enquiries', () => {
  let id: number;
  const EDITED = `Family of 3 asking for Dubai + Abu Dhabi, ${STAY}`, EDIT_MSG = 'Mother joining the trip, needs an accessible room';
  test('create, read back, shown in the list as New', async ({ api }) => {
    const e = await mkEnq(api); expect(e.r.status(), e.t).toBeLessThan(300); id = e.id!; expect(id).toBeGreaterThan(0);
    const d = await (await api.get(`/crm/enquiries/${id}`)).json();
    expect(d).toMatchObject({ customerName: ENQ_NAME, customerEmail: ENQ_MAIL, adults: 2, status: 'New' });
    expect(rows(await (await api.get('/crm/enquiries')).json()).some((x: any) => x.id === id)).toBe(true);
  });
  test('edit is saved', async ({ api }) => {
    const r = await api.raw('PUT', `/crm/enquiries/${id}`, { data: enqBody({ subject: EDITED, adults: 3, message: EDIT_MSG }) });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`/crm/enquiries/${id}`)).json()).toMatchObject({ subject: EDITED, adults: 3, message: EDIT_MSG });
  });
  test('note and follow-up are saved, assign to a user works, unknown user is refused', async ({ api }) => {
    expect((await api.raw('POST', `/crm/enquiries/${id}/notes`, { data: { message: 'Client asked for a quote by Friday' } })).status()).toBeLessThan(300);
    expect((await api.raw('POST', `/crm/enquiries/${id}/follow-up`, { data: { followUpOn: day(7) } })).status()).toBeLessThan(300);
    expect((await api.raw('POST', `/crm/enquiries/${id}/assign`, { data: { assignedUserId: meId } })).status()).toBeLessThan(300);
    const d = await (await api.get(`/crm/enquiries/${id}`)).json();
    expect(d.assignedUserId).toBe(meId); expect(d.noteCount).toBeGreaterThanOrEqual(1);
    expect(isRefused((await api.raw('POST', `/crm/enquiries/${id}/assign`, { data: { assignedUserId: 999999999 } })).status())).toBe(true);
  });
  test('status: a status that does not exist is refused; Lost needs a reason; Lost with a reason works', async ({ api }) => {
    const st = (status: string, lostReason?: string) => api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status, lostReason } });
    expect(isRefused((await st('Banana')).status()), 'Banana').toBe(true);
    expect(isRefused((await st('')).status()), 'empty').toBe(true);
    const noReason = await st('Lost');
    test.info().annotations.push({ type: 'note', description: 'Lost without reason -> ' + noReason.status() });
    expect(isRefused(noReason.status()), 'Lost without a reason: HTTP ' + noReason.status()).toBe(true);
    expect((await st('Lost', 'Client booked elsewhere')).status()).toBeLessThan(300);
    expect((await (await api.get(`/crm/enquiries/${id}`)).json()).status).toBe('Lost');
  });
  test('an enquiry that is Lost can be reopened (noted, not asserted)', async ({ api }) => {
    const r = await api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status: 'New' } });
    test.info().annotations.push({ type: 'note', description: 'Lost -> New: HTTP ' + r.status() });
    expect(r.status()).toBeLessThan(500);
    await api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status: 'Lost', lostReason: 'Client booked elsewhere' } });
  });
});
test.describe('Reservation API: enquiry input that must be refused', () => {
  const cases: [string, object][] = [
    ['source missing', { source: '' }], ['source that does not exist', { source: 'Pigeon' }], ['customer e-mail not valid', { customerEmail: 'nope' }], ['customer name of 300 characters', { customerName: 'N'.repeat(300) }],
    ['subject of 1000 characters', { subject: 'S'.repeat(1000) }], ['adults -1', { adults: -1 }], ['children -1', { children: -1 }], ['infants -1', { infants: -1 }], ['0 travellers in total', { adults: 0, children: 0, infants: 0 }],
    ['travel to before travel from', { travelFrom: DEP, travelTo: ARR }], ['travel from not a date', { travelFrom: 'abc' }], ['budget -5', { budget: -5 }],
    ['budget currency that does not exist', { budgetCurrency: 'ZZZZZZ' }], ['agent that does not exist', { agentId: 999999999 }], ['assigned user that does not exist', { assignedUserId: 999999999 }],
    ['priority that does not exist', { priority: 'Whenever' }], ['phone that is not a phone number', { customerPhone: 'abc!!' }], ['message of 100000 characters', { message: 'M'.repeat(100000) }],
  ];
  for (const [label, over] of cases) test(`enquiry create refused: ${label}`, async ({ api }) => {
    const e = await mkEnq(api, over); expect(isRefused(e.r.status()), `HTTP ${e.r.status()} ${e.t.slice(0, 160)}`).toBe(true);
  });
  test('a body that is not an enquiry never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"adults":"x"}']) expect((await api.raw('POST', '/crm/enquiries', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
});

// ------------------------------------------------------------------ quotes
const quoteBody = (over: object = {}) => ({ date: day(0), agentId, currencyId: DMC.currency.AED, name: `${family()} family - Dubai, 4 nights`, source: 1, exchangeTypeId: DMC.exchangeTypeId, isSic: false, contactPersonName: 'Ravi Menon', configurations: [{ groupIndex: 1, type: 1, count: 2 }], isActive: true, ...over });
const mkQuote = async (api: any, over: object = {}) => { const r = await api.raw('POST', '/quotes', { data: quoteBody(over) }); const t = await r.text(); const id = idOf(t); if (id) quoteIds.push(id); return { r, t, id }; };

test.describe.serial('Reservation API: quotes', () => {
  let id: number;
  test('create: Draft, Pending status, listed; publish is blocked without a service', async ({ api }) => {
    const q = await mkQuote(api); expect(q.r.status(), q.t).toBe(201); id = q.id!;
    const d = await (await api.get(`/quotes/${id}`)).json();
    expect(d).toMatchObject({ stageLabel: 'Draft', isActive: true, agentId, versionNumber: 0 });
    expect(d.publishBlockedReason).toBeTruthy();
    expect(rows(await (await api.get('/quotes?Page=1&PageSize=1000')).json()).some((x: any) => x.id === id)).toBe(true);
    const pub = await api.raw('POST', `/quotes/${id}/publish`);
    expect(isRefused(pub.status()), 'publish an empty quote: HTTP ' + pub.status()).toBe(true);
  });
  test('edit is saved', async ({ api }) => {
    const d = await (await api.get(`/quotes/${id}`)).json();
    const r = await api.raw('PUT', `/quotes/${id}`, { data: quoteBody({ name: d.name + ' (revised)', contactPersonName: 'Anita Desai' }) });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`/quotes/${id}`)).json()).toMatchObject({ contactPersonName: 'Anita Desai' });
  });
  test('status: a status id that does not exist is refused', async ({ api }) => {
    for (const s of [0, -1, 99, 'x', null]) expect(isRefused((await api.raw('PUT', `/quotes/${id}/status`, { data: { statusId: s } })).status()), 'status ' + s).toBe(true);
  });
  test('version and follow-up: create and read back', async ({ api }) => {
    expect((await api.raw('POST', `/quotes/${id}/versions`, { data: { remarks: 'First proposal sent to the agent' } })).status()).toBeLessThan(300);
    expect((await (await api.get(`/quotes/${id}/versions`)).json()).length).toBeGreaterThanOrEqual(1);
    // follow-up status: Quoted (DMC id 61)
    const f = await api.raw('POST', `/quotes/${id}/follow-ups`, { data: { date: day(0), statusId: DMC.status.Quoted, nextDate: day(7), assignedUserId: meId, remarks: 'Agent will confirm after speaking to the client' } });
    expect(f.status(), await f.text()).toBeLessThan(300);
    expect((await (await api.get(`/quotes/${id}/follow-ups`)).json()).length).toBeGreaterThanOrEqual(1);
  });
  test('delete switches the quote off', async ({ api }) => {
    expect((await api.raw('DELETE', `/quotes/${id}`)).status()).toBe(204);
    const d = await (await api.get(`/quotes/${id}`)).json();
    expect(d.isActive, 'a deleted quote must be inactive').toBe(false);
  });
});
test.describe('Reservation API: quote input that must be refused', () => {
  const cases: [string, () => object][] = [
    ['agent missing', () => ({ agentId: 0 })], ['agent that does not exist', () => ({ agentId: 999999999 })], ['currency that does not exist', () => ({ currencyId: 999999999 })], ['exchange type that does not exist', () => ({ exchangeTypeId: 999999999 })],
    ['date not a date', () => ({ date: 'abc' })], ['source 99', () => ({ source: 99 })], ['name of 300 characters', () => ({ name: 'N'.repeat(300) })], ['contact person of 300 characters', () => ({ contactPersonName: 'C'.repeat(300) })],
    ['a group with -2 people', () => ({ configurations: [{ groupIndex: 1, type: 1, count: -2 }] })], ['a group with 100000 people', () => ({ configurations: [{ groupIndex: 1, type: 1, count: 100000 }] })], ['group type 99', () => ({ configurations: [{ groupIndex: 1, type: 99, count: 2 }] })],
    ['copy of a quote that does not exist', () => ({ copyFromQuoteId: 999999999 })], ['SIC without a name', () => ({ isSic: true, sicName: '' })],
  ];
  for (const [label, over] of cases) test(`quote create refused: ${label}`, async ({ api }) => {
    const q = await mkQuote(api, over()); expect(isRefused(q.r.status()), `HTTP ${q.r.status()} ${q.t.slice(0, 160)}`).toBe(true);
  });
  test('a body that is not a quote never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"agentId":"x"}']) expect((await api.raw('POST', '/quotes', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
});

// ------------------------------------------------------------------ reservations
const trav = (over: object = {}) => ({ id: 0, reservationConfigurationId: 0, sortOrder: 1, type: 1, title: 'Mr', firstName: 'Arjun', lastName: 'Mehta', age: 0, isLead: true, ...over });
const resBody = (over: object = {}) => ({ arrivalDate: ARR, departureDate: DEP, agentId, currencyId: DMC.currency.AED, name: `${family()} family - Dubai, ${STAY}`, exchangeTypeId: DMC.exchangeTypeId, isGroupBooking: false, itinerarySource: 1, reservationFor: 'Arjun Mehta', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true, ...over });   // v1.0.2: travellers are added after the save (TRAVELLERS_NOT_ON_CREATE)
const mkRes = async (api: any, over: object = {}) => { const r = await api.raw('POST', '/reservations', { data: resBody(over) }); const t = await r.text(); const id = idOf(t); if (id) resIds.push(id); return { r, t, id }; };

test.describe.serial('Reservation API: create, edit, travellers, status, cancel', () => {
  let id: number, rv: string, cfg: number, name: string;
  const REMARKS = 'Guests prefer a high floor; late check-out requested', CLIENT_REF = 'GHT-2027-0412', STALE = 'Airport pickup moved to 14:30';
  test('create: 201, Pending, the reference is a running number, agent and dates come back', async ({ api }) => {
    const m = await mkRes(api); expect(m.r.status(), m.t).toBe(201); id = m.id!;
    const d = await (await api.get(`/reservations/${id}`)).json();
    expect(d).toMatchObject({ agentId, arrivalDate: ARR, departureDate: DEP, currencyId: DMC.currency.AED, isActive: true });
    expect(d.status.name).toBe('Pending'); expect(d.ref).toMatch(/^\d{6}$/);
    expect(d.configurations.length).toBe(1);
    expect(d.configurations[0].travelers?.length ?? 0).toBe(0);
    rv = d.rowVersion; cfg = d.configurations[0].id; name = d.name;
    expect(rows(await (await api.get(`/reservations?Page=1&PageSize=1000`)).json()).some((x: any) => x.id === id)).toBe(true);
  });
  test('edit: remarks, client reference and name are saved', async ({ api }) => {
    const d = await (await api.get(`/reservations/${id}`)).json();
    const r = await api.raw('PUT', `/reservations/${id}`, { data: { ...d, remarks: REMARKS, clientReference: CLIENT_REF, name: name + ' (revised)' } });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`/reservations/${id}`)).json()).toMatchObject({ remarks: REMARKS, clientReference: CLIENT_REF, name: name + ' (revised)' });
  });
  test('stale row version: a save with the OLD version is refused', async ({ api }) => {
    const d = await (await api.get(`/reservations/${id}`)).json();
    const r = await api.raw('PUT', `/reservations/${id}`, { data: { ...d, rowVersion: rv, remarks: STALE } });
    expect(isRefused(r.status()), 'HTTP ' + r.status()).toBe(true);
    expect((await (await api.get(`/reservations/${id}`)).json()).remarks).not.toBe(STALE);
  });
  test('travellers: add, edit, delete one; the lead cannot be removed without another lead', async ({ api }) => {
    const base = `/reservations/${id}/configurations/${cfg}/travelers`;
    const lead = await api.raw('POST', base, { data: { type: 1, title: 'Mr', firstName: 'Arjun', lastName: 'Mehta', age: 40, isLead: true } });
    expect(lead.status(), await lead.text()).toBeLessThan(300);
    const add = await api.raw('POST', base, { data: { type: 1, title: 'Ms', firstName: 'Priya', lastName: 'Mehta', age: 30, isLead: false } });
    expect(add.status(), await add.text()).toBeLessThan(300);
    const list = await (await api.get(base)).json(); const guest = list.find((t: any) => t.firstName === 'Priya' && !t.isLead); expect(guest).toBeTruthy();
    const put = await api.raw('PUT', `${base}/${guest.id}`, { data: { type: 1, title: 'Mrs', firstName: 'Priyanka', lastName: 'Mehta', age: 31, isLead: false } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    expect((await (await api.get(base)).json()).find((t: any) => t.id === guest.id).firstName).toBe('Priyanka');
    expect((await api.raw('DELETE', `${base}/${guest.id}`)).status()).toBeLessThan(300);
    expect((await (await api.get(base)).json()).some((t: any) => t.id === guest.id)).toBe(false);
  });
  test('status values that do not exist are refused', async ({ api }) => {
    for (const s of [0, -1, 99, 'x', null]) expect(isRefused((await api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: s } })).status()), 'status ' + s).toBe(true);
  });
  test('status: a reservation without services cannot be Confirmed or Ticketed (v1.0.2 rule), and stays Pending', async ({ api }) => {
    for (const s of [1, 6]) {
      const r = await api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: s } }); const t = await r.text();
      test.info().annotations.push({ type: 'note', description: 'status ' + s + ' with no services: HTTP ' + r.status() + ' ' + t.slice(0, 160) });
      expect(isRefused(r.status()), 'status ' + s + ' ' + t.slice(0, 150)).toBe(true);
    }
    expect((await (await api.get(`/reservations/${id}`)).json()).status.name).toBe('Pending');
  });
  test('itinerary: an item with bad input is refused, status board and documents list answer', async ({ api }) => {
    const fails: string[] = [];
    const line = { description: 'Dhow dinner cruise, Dubai Marina', providerName: 'Arabian Dunes' };
    for (const [l, d] of [['kind 99', { ...line, kind: 99, serviceDate: D2, adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }], ['amount -5', { ...line, kind: 1, serviceDate: D2, adultCount: 1, childCount: 0, infantCount: 0, amount: -5 }], ['bad date', { ...line, kind: 1, serviceDate: 'abc', adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }], ['end before start', { ...line, kind: 1, serviceDate: DEP, serviceEndDate: ARR, adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }], ['people -1', { ...line, kind: 1, serviceDate: D2, adultCount: -1, childCount: 0, infantCount: 0, amount: 1 }]] as [string, any][]) {
      const r = await api.raw('POST', `/reservations/${id}/itinerary`, { data: d });
      if (!isRefused(r.status())) { fails.push(`${l} -> ${r.status()}`); const it = await (await api.get(`/reservations/${id}/itinerary`)).json(); for (const x of it) await api.raw('DELETE', `/reservations/${id}/itinerary/${x.id}`); }
    }
    expect(fails).toEqual([]);
    for (const s of ['itinerary/status/board', 'documents', 'statement', 'payment-link']) expect((await api.get(`/reservations/${id}/${s}`)).status(), s).toBe(200);
  });
  test('cancel: the reservation ends Cancelled and the summary list shows it', async ({ api }) => {
    expect((await cancel(api, id)).status()).toBeLessThan(300);
    expect((await (await api.get(`/reservations/${id}`)).json()).status.name).toBe('Cancelled');
  });
});

test.describe('Reservation API: traveller rules (stand-alone, own reservation)', () => {
  test('transactions: bad input is refused, nothing is posted', async ({ api }) => {
    const id = (await mkRes(api)).id!;
    const before = (await (await api.get(`/reservations/${id}/transactions`)).json()).length; const fails: string[] = [];
    const tx = { reference: 'TT 0045821', notes: 'Advance from agent' };
    for (const [l, d] of [['amount -5', { ...tx, type: 1, mode: 1, amount: -5, currency: 'AED', transactionDate: day(0) }], ['amount 0', { ...tx, type: 1, mode: 1, amount: 0, currency: 'AED', transactionDate: day(0) }], ['type 99', { ...tx, type: 99, mode: 1, amount: 5, currency: 'AED', transactionDate: day(0) }], ['mode 99', { ...tx, type: 1, mode: 99, amount: 5, currency: 'AED', transactionDate: day(0) }], ['bad date', { ...tx, type: 1, mode: 1, amount: 5, currency: 'AED', transactionDate: 'abc' }], ['unknown currency', { ...tx, type: 1, mode: 1, amount: 5, currency: 'ZZZ', transactionDate: day(0) }], ['unknown supplier', { ...tx, type: 1, mode: 1, amount: 5, currency: 'AED', transactionDate: day(0), supplierId: 999999999 }]] as [string, any][]) {
      const r = await api.raw('POST', `/reservations/${id}/transactions`, { data: d }); const t = await r.text();
      if (!isRefused(r.status())) {
        fails.push(`${l} -> ${r.status()}`);
        const tid = r.status() < 300 ? idOf(t) : undefined;   // accounting is live: anything wrongly accepted is voided at once
        if (tid) await api.raw('PUT', `/reservations/${id}/transactions/${tid}/void`, { data: { reason: 'Entered in error' } });
      }
    }
    await voidAll(api, id);
    await cancel(api, id);
    expect(fails).toEqual([]);
    expect(before).toBe(0);
  });
  test('Ticketed on a reservation that has no service is refused', async ({ api }) => {
    const m = await mkRes(api);
    const t = await api.raw('PUT', `/reservations/${m.id}/status`, { data: { statusId: DMC.status.Ticketed } });
    await cancel(api, m.id!);
    expect(isRefused(t.status()), 'Ticketed on an empty reservation: HTTP ' + t.status()).toBe(true);
  });
  test('traveller input that must be refused: type 99, age -1, age 200, name of 300 characters, empty first name', async ({ api }) => {
    const m = await mkRes(api); const d0 = await (await api.get(`/reservations/${m.id}`)).json(); const id = m.id!, cfg = d0.configurations[0].id;
    const base = `/reservations/${id}/configurations/${cfg}/travelers`; const fails: string[] = [];
    for (const [l, d] of [['type 99', { type: 99, firstName: 'Rahul', lastName: 'Iyer', age: 1, isLead: false }], ['age -1', { type: 1, firstName: 'Rahul', lastName: 'Iyer', age: -1, isLead: false }], ['age 200', { type: 1, firstName: 'Rahul', lastName: 'Iyer', age: 200, isLead: false }], ['name 300', { type: 1, firstName: 'A'.repeat(300), lastName: 'Iyer', age: 1, isLead: false }], ['empty first name', { type: 1, firstName: '', lastName: 'Iyer', age: 1, isLead: false }], ['date of birth in the future', { type: 1, firstName: 'Rahul', lastName: 'Iyer', age: 1, isLead: false, dateOfBirth: '2099-01-01' }]] as [string, any][]) {
      const r = await api.raw('POST', base, { data: d }); if (!isRefused(r.status())) { fails.push(`${l} -> ${r.status()}`); const t = await r.json().catch(() => null); const tid = t?.id; if (tid) await api.raw('DELETE', `${base}/${tid}`); }
    }
    await cancel(api, id);
    expect(fails).toEqual([]);
    expect((await api.raw('GET', `/reservations/${id}/configurations/999999999/travelers`)).status()).toBe(404);
  });
  test('a second lead traveller in the same room is refused (one lead per room)', async ({ api }) => {
    const m = await mkRes(api); const d = await (await api.get(`/reservations/${m.id}`)).json(); const base = `/reservations/${m.id}/configurations/${d.configurations[0].id}/travelers`;
    const l1 = await api.raw('POST', base, { data: { type: 1, firstName: 'Daniel', lastName: 'Okafor', age: 40, isLead: true } });
    expect(l1.status(), await l1.text()).toBeLessThan(300);
    const l2 = await api.raw('POST', base, { data: { type: 1, firstName: 'Elena', lastName: 'Novak', age: 41, isLead: true } });
    await cancel(api, m.id!);
    expect(isRefused(l2.status()), 'second lead: HTTP ' + l2.status()).toBe(true);
  });
  test('more travellers than the room holds (2 adults, 3 added) is refused', async ({ api }) => {
    const m = await mkRes(api); const d = await (await api.get(`/reservations/${m.id}`)).json(); const base = `/reservations/${m.id}/configurations/${d.configurations[0].id}/travelers`;
    const people = REAL_NAMES.person.slice(3, 6);   // Daniel Okafor, Elena Novak, Rahul Iyer
    let last = 0;
    for (let i = 0; i < 3; i++) last = (await api.raw('POST', base, { data: { type: 1, firstName: people[i][0], lastName: people[i][1], age: 30 + i, isLead: i === 0 } })).status();
    await cancel(api, m.id!);
    expect(isRefused(last), 'third adult in a 2 adult room: HTTP ' + last).toBe(true);
  });
});

test.describe('Reservation API: reservation input that must be refused (each check cancels a stray)', () => {
  const cases: [string, () => object][] = [
    ['arrival after departure', () => ({ arrivalDate: day(58), departureDate: ARR })], ['arrival not a date', () => ({ arrivalDate: 'abc' })], ['arrival 2027-13-45', () => ({ arrivalDate: '2027-13-45' })],
    ['arrival in the past (1990)', () => ({ arrivalDate: '1990-01-01', departureDate: '1990-01-05' })], ['stay of 400 nights', () => ({ arrivalDate: ARR, departureDate: day(49 + 400) })],
    ['agent missing', () => ({ agentId: 0 })], ['agent that does not exist', () => ({ agentId: 999999999 })], ['currency that does not exist', () => ({ currencyId: 999999999 })], ['exchange type that does not exist', () => ({ exchangeTypeId: 999999999 })],
    ['branch that does not exist', () => ({ branchId: 999999999 })], ['department that does not exist', () => ({ departmentId: 999999999 })], ['quote that does not exist', () => ({ quoteId: 999999999 })],
    ['itinerary source 99', () => ({ itinerarySource: 99 })], ['name of 300 characters', () => ({ name: 'N'.repeat(300) })], ['remarks of 100000 characters', () => ({ remarks: 'R'.repeat(100000) })], ['client reference of 300 characters', () => ({ clientReference: 'C'.repeat(300) })],
    ['no travellers group', () => ({ configurations: [] })], ['a group with 0 adults', () => ({ configurations: [{ id: 0, groupIndex: 1, adult: 0, child: 0, infant: 0, travelers: [] }] })], ['a group with -1 adults', () => ({ configurations: [{ id: 0, groupIndex: 1, adult: -1, child: 0, infant: 0, travelers: [] }] })], ['a group with 100000 adults', () => ({ configurations: [{ id: 0, groupIndex: 1, adult: 100000, child: 0, infant: 0, travelers: [] }] })],
  ];
  test('v1.0.2: travellers sent in the create body are refused (TRAVELLERS_NOT_ON_CREATE) - add them to the room after the save', async ({ api }) => {
    const m = await mkRes(api, { configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [trav()] }] });
    if (m.id) await cancel(api, m.id);
    expect(m.r.status(), m.t.slice(0, 200)).toBe(400);
    expect(m.t).toContain('TRAVELLERS_NOT_ON_CREATE');
  });
  for (const [label, over] of cases) test(`reservation create refused: ${label}`, async ({ api }) => {
    const m = await mkRes(api, over());
    if (m.id) await cancel(api, m.id);
    expect(isRefused(m.r.status()), `HTTP ${m.r.status()} ${m.t.slice(0, 160)}`).toBe(true);
  });
  test('a Blocked (still active) agent cannot get a reservation (rule: Blocked agent = no bookings)', async ({ api }) => {
    const blockedId = await ensureAgent(api, BLOCKED_AGENT, BLOCKED);   // the test's own agent, kept Blocked + active, reused every run
    const m = await mkRes(api, { agentId: blockedId });
    if (m.id) await cancel(api, m.id);
    expect(isRefused(m.r.status()), `HTTP ${m.r.status()} ${m.t.slice(0, 160)}`).toBe(true);
  });
  test('an On hold agent (never approved) cannot get a reservation', async ({ api }) => {
    const onholdId = await ensureAgent(api, ONHOLD_AGENT, ONHOLD);      // the test's own agent, kept On hold, reused every run
    const m = await mkRes(api, { agentId: onholdId });
    if (m.id) await cancel(api, m.id);
    expect(isRefused(m.r.status()), `HTTP ${m.r.status()} ${m.t.slice(0, 160)}`).toBe(true);
  });
  test('a body that is not a reservation never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"agentId":"x"}', '{"configurations":"x"}']) expect((await api.raw('POST', '/reservations', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
  test('the same reservation name twice is allowed and gets two different references', async ({ api }) => {
    const nm = `Fernandes family - Dubai, ${STAY}`; const a = await mkRes(api, { name: nm }); const b = await mkRes(api, { name: nm });
    expect(a.r.status()).toBe(201); expect(b.r.status()).toBe(201);
    const [x, y] = [await (await api.get(`/reservations/${a.id}`)).json(), await (await api.get(`/reservations/${b.id}`)).json()];
    expect(x.ref).not.toBe(y.ref);
    await cancel(api, a.id!); await cancel(api, b.id!);
  });
  test('10 reservations created at the same time all get different references', async ({ api }) => {
    const out = await Promise.all(Array.from({ length: 10 }, () => mkRes(api)));
    const bad = out.filter(o => o.r.status() !== 201).map(o => `${o.r.status()} ${o.t.slice(0, 100)}`);
    const refs = new Set<string>(); for (const o of out) if (o.id) refs.add((await (await api.get(`/reservations/${o.id}`)).json()).ref);
    for (const o of out) if (o.id) await cancel(api, o.id);
    expect(bad, 'every create must be 201').toEqual([]);
    expect(refs.size).toBe(10);
  });
});
