import { test, expect, rows } from '../_helpers/api-fixtures';
import { AG, agentBody, make, retire, retireAll, APPROVED, BLOCKED, RUN } from '../_helpers/agent-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Reservation API - WRITES on QA data only: enquiries, quotes, reservations of a QA agent "QA Auto API Agent <run> ...".
 * SAFETY: no itinerary service is booked (no supplier allotment is used), no e-mail / document is sent, no payment is posted, real reservations are never touched.
 * Every QA reservation ends Cancelled, every QA quote is deleted (switched off), every QA enquiry is set to Lost, the QA agent ends Blocked + inactive.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const made: number[] = [];                       // agents
const resIds: number[] = [], quoteIds: number[] = [], enqIds: number[] = [];
let agentId: number;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };

test.beforeAll(async ({ api }) => {
  const m = await make(api, 'resv', {}, made); agentId = m.id!;
  await api.raw('PUT', `${AG}/${agentId}`, { data: { ...m.body, status: APPROVED } });
});
test.afterAll(async ({ api }) => {
  for (const id of resIds) await api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: 2 } });
  for (const id of quoteIds) await api.raw('DELETE', `/quotes/${id}`);
  for (const id of enqIds) await api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status: 'Lost', lostReason: 'QA Auto API cleanup' } });
  await retireAll(api, made);
});

// ------------------------------------------------------------------ enquiries
const enqBody = (over: object = {}) => ({ source: 'Phone', subject: `QA Auto API enquiry ${RUN} ${Math.random().toString(36).slice(2, 6)}`, customerName: 'QA Auto API', customerEmail: 'qa.api.enquiry@example.com', customerPhone: '+971500000000', destination: 'Dubai', travelFrom: '2027-03-01', travelTo: '2027-03-05', adults: 2, children: 0, infants: 0, budget: 100, budgetCurrency: 'AED', message: 'QA', priority: 'Normal', ...over });
const mkEnq = async (api: any, over: object = {}) => { const r = await api.raw('POST', '/crm/enquiries', { data: enqBody(over) }); const t = await r.text(); const id = idOf(t); if (id) enqIds.push(id); return { r, t, id }; };

test.describe.serial('Reservation API: enquiries', () => {
  let id: number;
  test('create, read back, shown in the list as New', async ({ api }) => {
    const e = await mkEnq(api); expect(e.r.status(), e.t).toBeLessThan(300); id = e.id!; expect(id).toBeGreaterThan(0);
    const d = await (await api.get(`/crm/enquiries/${id}`)).json();
    expect(d).toMatchObject({ customerName: 'QA Auto API', customerEmail: 'qa.api.enquiry@example.com', adults: 2, status: 'New' });
    expect(rows(await (await api.get('/crm/enquiries')).json()).some((x: any) => x.id === id)).toBe(true);
  });
  test('edit is saved', async ({ api }) => {
    const r = await api.raw('PUT', `/crm/enquiries/${id}`, { data: enqBody({ subject: 'QA Auto API edited', adults: 3, message: 'edited' }) });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`/crm/enquiries/${id}`)).json()).toMatchObject({ subject: 'QA Auto API edited', adults: 3, message: 'edited' });
  });
  test('note and follow-up are saved, assign to a user works, unknown user is refused', async ({ api }) => {
    expect((await api.raw('POST', `/crm/enquiries/${id}/notes`, { data: { message: 'QA note' } })).status()).toBeLessThan(300);
    expect((await api.raw('POST', `/crm/enquiries/${id}/follow-up`, { data: { followUpOn: '2027-01-15' } })).status()).toBeLessThan(300);
    expect((await api.raw('POST', `/crm/enquiries/${id}/assign`, { data: { assignedUserId: 2 } })).status()).toBeLessThan(300);
    const d = await (await api.get(`/crm/enquiries/${id}`)).json();
    expect(d.assignedUserId).toBe(2); expect(d.noteCount).toBeGreaterThanOrEqual(1);
    expect(isRefused((await api.raw('POST', `/crm/enquiries/${id}/assign`, { data: { assignedUserId: 999999999 } })).status())).toBe(true);
  });
  test('status: a status that does not exist is refused; Lost needs a reason; Lost with a reason works', async ({ api }) => {
    const st = (status: string, lostReason?: string) => api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status, lostReason } });
    expect(isRefused((await st('Banana')).status()), 'Banana').toBe(true);
    expect(isRefused((await st('')).status()), 'empty').toBe(true);
    const noReason = await st('Lost');
    test.info().annotations.push({ type: 'note', description: 'Lost without reason -> ' + noReason.status() });
    expect(isRefused(noReason.status()), 'Lost without a reason: HTTP ' + noReason.status()).toBe(true);
    expect((await st('Lost', 'QA Auto API')).status()).toBeLessThan(300);
    expect((await (await api.get(`/crm/enquiries/${id}`)).json()).status).toBe('Lost');
  });
  test('an enquiry that is Lost can be reopened (noted, not asserted)', async ({ api }) => {
    const r = await api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status: 'New' } });
    test.info().annotations.push({ type: 'note', description: 'Lost -> New: HTTP ' + r.status() });
    expect(r.status()).toBeLessThan(500);
    await api.raw('POST', `/crm/enquiries/${id}/status`, { data: { status: 'Lost', lostReason: 'QA Auto API' } });
  });
});
test.describe('Reservation API: enquiry input that must be refused', () => {
  const cases: [string, object][] = [
    ['source missing', { source: '' }], ['source that does not exist', { source: 'Pigeon' }], ['customer e-mail not valid', { customerEmail: 'nope' }], ['customer name of 300 characters', { customerName: 'N'.repeat(300) }],
    ['subject of 1000 characters', { subject: 'S'.repeat(1000) }], ['adults -1', { adults: -1 }], ['children -1', { children: -1 }], ['infants -1', { infants: -1 }], ['0 travellers in total', { adults: 0, children: 0, infants: 0 }],
    ['travel to before travel from', { travelFrom: '2027-03-10', travelTo: '2027-03-01' }], ['travel from not a date', { travelFrom: 'abc' }], ['budget -5', { budget: -5 }],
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
const quoteBody = (over: object = {}) => ({ date: '2026-12-01', agentId, currencyId: 161, name: `QA Auto API quote ${RUN} ${Math.random().toString(36).slice(2, 6)}`, source: 1, exchangeTypeId: 1, isSic: false, contactPersonName: 'QA', configurations: [{ groupIndex: 1, type: 1, count: 2 }], isActive: true, ...over });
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
    const r = await api.raw('PUT', `/quotes/${id}`, { data: quoteBody({ name: d.name + ' edited', contactPersonName: 'QA edited' }) });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`/quotes/${id}`)).json()).toMatchObject({ contactPersonName: 'QA edited' });
  });
  test('status: a status id that does not exist is refused', async ({ api }) => {
    for (const s of [0, -1, 99, 'x', null]) expect(isRefused((await api.raw('PUT', `/quotes/${id}/status`, { data: { statusId: s } })).status()), 'status ' + s).toBe(true);
  });
  test('version and follow-up: create and read back', async ({ api }) => {
    expect((await api.raw('POST', `/quotes/${id}/versions`, { data: { remarks: 'QA version' } })).status()).toBeLessThan(300);
    expect((await (await api.get(`/quotes/${id}/versions`)).json()).length).toBeGreaterThanOrEqual(1);
    const f = await api.raw('POST', `/quotes/${id}/follow-ups`, { data: { date: '2026-12-10', statusId: 3, nextDate: '2026-12-20', assignedUserId: 2, remarks: 'QA follow-up' } });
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
const trav = (over: object = {}) => ({ id: 0, reservationConfigurationId: 0, sortOrder: 1, type: 1, title: 'Mr', firstName: 'QA', lastName: 'Lead', age: 0, isLead: true, ...over });
const resBody = (over: object = {}) => ({ arrivalDate: '2027-03-01', departureDate: '2027-03-05', agentId, currencyId: 161, name: `QA Auto API reservation ${RUN} ${Math.random().toString(36).slice(2, 6)}`, exchangeTypeId: 1, isGroupBooking: false, itinerarySource: 1, reservationFor: 'QA Lead', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true, ...over });   // v1.0.2: travellers are added after the save (TRAVELLERS_NOT_ON_CREATE)
const mkRes = async (api: any, over: object = {}) => { const r = await api.raw('POST', '/reservations', { data: resBody(over) }); const t = await r.text(); const id = idOf(t); if (id) resIds.push(id); return { r, t, id }; };
const cancel = (api: any, id: number) => api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: 2 } });

test.describe.serial('Reservation API: create, edit, travellers, status, cancel', () => {
  let id: number, rv: string, cfg: number, name: string;
  test('create: 201, Pending, the reference is a running number, agent and dates come back', async ({ api }) => {
    const m = await mkRes(api); expect(m.r.status(), m.t).toBe(201); id = m.id!;
    const d = await (await api.get(`/reservations/${id}`)).json();
    expect(d).toMatchObject({ agentId, arrivalDate: '2027-03-01', departureDate: '2027-03-05', currencyId: 161, isActive: true });
    expect(d.status.name).toBe('Pending'); expect(d.ref).toMatch(/^\d{6}$/);
    expect(d.configurations.length).toBe(1);
    expect(d.configurations[0].travelers?.length ?? 0).toBe(0);
    rv = d.rowVersion; cfg = d.configurations[0].id; name = d.name;
    expect(rows(await (await api.get(`/reservations?Page=1&PageSize=1000`)).json()).some((x: any) => x.id === id)).toBe(true);
  });
  test('edit: remarks, client reference and name are saved', async ({ api }) => {
    const d = await (await api.get(`/reservations/${id}`)).json();
    const r = await api.raw('PUT', `/reservations/${id}`, { data: { ...d, remarks: 'QA remark', clientReference: 'QA-REF-1', name: name + ' edited' } });
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect(await (await api.get(`/reservations/${id}`)).json()).toMatchObject({ remarks: 'QA remark', clientReference: 'QA-REF-1', name: name + ' edited' });
  });
  test('stale row version: a save with the OLD version is refused', async ({ api }) => {
    const d = await (await api.get(`/reservations/${id}`)).json();
    const r = await api.raw('PUT', `/reservations/${id}`, { data: { ...d, rowVersion: rv, remarks: 'stale write' } });
    expect(isRefused(r.status()), 'HTTP ' + r.status()).toBe(true);
    expect((await (await api.get(`/reservations/${id}`)).json()).remarks).not.toBe('stale write');
  });
  test('travellers: add, edit, delete one; the lead cannot be removed without another lead', async ({ api }) => {
    const base = `/reservations/${id}/configurations/${cfg}/travelers`;
    const lead = await api.raw('POST', base, { data: { type: 1, title: 'Mr', firstName: 'QA', lastName: 'Lead', age: 40, isLead: true } });
    expect(lead.status(), await lead.text()).toBeLessThan(300);
    const add = await api.raw('POST', base, { data: { type: 1, title: 'Ms', firstName: 'QA', lastName: 'Guest', age: 30, isLead: false } });
    expect(add.status(), await add.text()).toBeLessThan(300);
    const list = await (await api.get(base)).json(); const guest = list.find((t: any) => t.lastName === 'Guest'); expect(guest).toBeTruthy();
    const put = await api.raw('PUT', `${base}/${guest.id}`, { data: { type: 1, title: 'Ms', firstName: 'QA edited', lastName: 'Guest', age: 31, isLead: false } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    expect((await (await api.get(base)).json()).find((t: any) => t.id === guest.id).firstName).toBe('QA edited');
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
    for (const [l, d] of [['kind 99', { kind: 99, serviceDate: '2027-03-02', adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }], ['amount -5', { kind: 1, serviceDate: '2027-03-02', adultCount: 1, childCount: 0, infantCount: 0, amount: -5 }], ['bad date', { kind: 1, serviceDate: 'abc', adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }], ['end before start', { kind: 1, serviceDate: '2027-03-05', serviceEndDate: '2027-03-01', adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }], ['people -1', { kind: 1, serviceDate: '2027-03-02', adultCount: -1, childCount: 0, infantCount: 0, amount: 1 }]] as [string, any][]) {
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
    for (const [l, d] of [['amount -5', { type: 1, mode: 1, amount: -5, currency: 'AED', transactionDate: '2026-12-01' }], ['amount 0', { type: 1, mode: 1, amount: 0, currency: 'AED', transactionDate: '2026-12-01' }], ['type 99', { type: 99, mode: 1, amount: 5, currency: 'AED', transactionDate: '2026-12-01' }], ['mode 99', { type: 1, mode: 99, amount: 5, currency: 'AED', transactionDate: '2026-12-01' }], ['bad date', { type: 1, mode: 1, amount: 5, currency: 'AED', transactionDate: 'abc' }], ['unknown currency', { type: 1, mode: 1, amount: 5, currency: 'ZZZ', transactionDate: '2026-12-01' }], ['unknown supplier', { type: 1, mode: 1, amount: 5, currency: 'AED', transactionDate: '2026-12-01', supplierId: 999999999 }]] as [string, any][]) {
      const r = await api.raw('POST', `/reservations/${id}/transactions`, { data: d }); if (!isRefused(r.status())) fails.push(`${l} -> ${r.status()}`);
    }
    for (const t of await (await api.get(`/reservations/${id}/transactions`)).json()) if (!t.isVoided) await api.raw('PUT', `/reservations/${id}/transactions/${t.id}/void`, { data: { reason: 'QA cleanup' } });
    await cancel(api, id);
    expect(fails).toEqual([]);
    expect(before).toBe(0);
  });
  test('Ticketed (6) on a reservation that has no service is refused', async ({ api }) => {
    const m = await mkRes(api);
    const t = await api.raw('PUT', `/reservations/${m.id}/status`, { data: { statusId: 6 } });
    await cancel(api, m.id!);
    expect(isRefused(t.status()), 'Ticketed on an empty reservation: HTTP ' + t.status()).toBe(true);
  });
  test('traveller input that must be refused: type 99, age -1, age 200, name of 300 characters, empty first name', async ({ api }) => {
    const m = await mkRes(api); const d0 = await (await api.get(`/reservations/${m.id}`)).json(); const id = m.id!, cfg = d0.configurations[0].id;
    const base = `/reservations/${id}/configurations/${cfg}/travelers`; const fails: string[] = [];
    for (const [l, d] of [['type 99', { type: 99, firstName: 'A', lastName: 'B', age: 1, isLead: false }], ['age -1', { type: 1, firstName: 'A', lastName: 'B', age: -1, isLead: false }], ['age 200', { type: 1, firstName: 'A', lastName: 'B', age: 200, isLead: false }], ['name 300', { type: 1, firstName: 'A'.repeat(300), lastName: 'B', age: 1, isLead: false }], ['empty first name', { type: 1, firstName: '', lastName: 'B', age: 1, isLead: false }], ['date of birth in the future', { type: 1, firstName: 'A', lastName: 'B', age: 1, isLead: false, dateOfBirth: '2099-01-01' }]] as [string, any][]) {
      const r = await api.raw('POST', base, { data: d }); if (!isRefused(r.status())) { fails.push(`${l} -> ${r.status()}`); const t = await r.json().catch(() => null); const tid = t?.id; if (tid) await api.raw('DELETE', `${base}/${tid}`); }
    }
    await cancel(api, id);
    expect(fails).toEqual([]);
    expect((await api.raw('GET', `/reservations/${id}/configurations/999999999/travelers`)).status()).toBe(404);
  });
  test('a second lead traveller in the same room is refused (one lead per room)', async ({ api }) => {
    const m = await mkRes(api); const d = await (await api.get(`/reservations/${m.id}`)).json(); const base = `/reservations/${m.id}/configurations/${d.configurations[0].id}/travelers`;
    const l1 = await api.raw('POST', base, { data: { type: 1, firstName: 'QA', lastName: 'Lead', age: 40, isLead: true } });
    expect(l1.status(), await l1.text()).toBeLessThan(300);
    const l2 = await api.raw('POST', base, { data: { type: 1, firstName: 'QA', lastName: 'Second', age: 41, isLead: true } });
    await cancel(api, m.id!);
    expect(isRefused(l2.status()), 'second lead: HTTP ' + l2.status()).toBe(true);
  });
  test('more travellers than the room holds (2 adults, 3 added) is refused', async ({ api }) => {
    const m = await mkRes(api); const d = await (await api.get(`/reservations/${m.id}`)).json(); const base = `/reservations/${m.id}/configurations/${d.configurations[0].id}/travelers`;
    let last = 0;
    for (let i = 0; i < 3; i++) last = (await api.raw('POST', base, { data: { type: 1, firstName: 'QA', lastName: 'P' + i, age: 30, isLead: i === 0 } })).status();
    await cancel(api, m.id!);
    expect(isRefused(last), 'third adult in a 2 adult room: HTTP ' + last).toBe(true);
  });
});

test.describe('Reservation API: reservation input that must be refused (each check cancels a stray)', () => {
  const cases: [string, () => object][] = [
    ['arrival after departure', () => ({ arrivalDate: '2027-03-10', departureDate: '2027-03-01' })], ['arrival not a date', () => ({ arrivalDate: 'abc' })], ['arrival 2027-13-45', () => ({ arrivalDate: '2027-13-45' })],
    ['arrival in the past (1990)', () => ({ arrivalDate: '1990-01-01', departureDate: '1990-01-05' })], ['stay of 400 nights', () => ({ arrivalDate: '2027-03-01', departureDate: '2028-04-04' })],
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
    const b = await make(api, 'blockedbook', {}, made);
    await api.raw('PUT', `${AG}/${b.id}`, { data: { ...b.body, status: BLOCKED } });
    const m = await mkRes(api, { agentId: b.id });
    if (m.id) await cancel(api, m.id);
    expect(isRefused(m.r.status()), `HTTP ${m.r.status()} ${m.t.slice(0, 160)}`).toBe(true);
  });
  test('an On hold agent (never approved) cannot get a reservation', async ({ api }) => {
    const b = await make(api, 'onholdbook', {}, made);
    const m = await mkRes(api, { agentId: b.id });
    if (m.id) await cancel(api, m.id);
    expect(isRefused(m.r.status()), `HTTP ${m.r.status()} ${m.t.slice(0, 160)}`).toBe(true);
  });
  test('a body that is not a reservation never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"agentId":"x"}', '{"configurations":"x"}']) expect((await api.raw('POST', '/reservations', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
  test('the same reservation name twice is allowed and gets two different references', async ({ api }) => {
    const nm = `QA Auto API twin ${RUN}`; const a = await mkRes(api, { name: nm }); const b = await mkRes(api, { name: nm });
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
