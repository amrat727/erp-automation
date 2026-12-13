import { test, expect, rows } from '../_helpers/api-fixtures';
import { AG, make, retireAll, APPROVED, RUN } from '../_helpers/agent-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Products API (8 Dec build): external search (Flight / Hotel / Transfer / Activity), ContractedItinerary (options, price, rates, reprice),
 * ExcursionSetup (products, timeslots, availability, bookings), ServiceCommercial reads, Internal (service-to-service) endpoints.
 * SAFETY:
 *  - search calls only, few per product (<= 10), Dubai, dates 30-60 days ahead, 1-2 adults. BOOK / ticket / hold: ONLY invalid input (fake session, fake ids).
 *  - contracted price / options / rates are read-only calculations on existing products (excursion 2 "Desert Safari", hotel room 21 "Superior Room").
 *  - rates / reprice only on a QA quote / reservation of a QA agent made here. One contracted line is added to the QA QUOTE (no allotment on a quote) and removed in the same test.
 *  - timeslot writes only on the QA product 63 "QA Auto Excursion KRKSRS" (QA supplier 18), every timeslot made is deleted. Real products: invalid input only.
 *  - ServiceCommercial writes: invalid input only, on QA supplier 18 or unknown suppliers.
 *  - Internal endpoints: only obviously invalid bodies.
 * Cleanup: QA quotes deleted (switched off), QA reservations Cancelled, the QA agent Blocked + inactive, QA timeslots deleted.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };
const note = (d: string) => test.info().annotations.push({ type: 'note', description: d });
const short = (t: string, n = 200) => t.slice(0, n).replace(/\s+/g, ' ');

// dates: today is the run date; searches use 30-60 days ahead
const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const D40 = day(40), D42 = day(42), PAST = day(-20), PAST2 = day(-18);
const Q = '?agentId=1&currency=AED';

// known products (read from /contracted/grid/services on 8 Dec)
const EXC = 2;      // Desert Safari (Ace Travels) - excursion, approved contract, priced per adult
const HOTEL = 21;   // Superior Room (Corniche Grand Hotel, supplier 12) - hotel room, BB, approved contract
const QA_PRODUCT = 63; // QA Auto Excursion KRKSRS on QA supplier 18 (timeslot writes only here)
const REAL_EXC_WITH_SLOTS = 23; // Desert Safari with BBQ Dinner - real, read + invalid only

const made: number[] = [];
const quoteIds: number[] = [], resIds: number[] = [], slotIds: number[] = [];
let agentId: number;

test.beforeAll(async ({ api }) => {
  const m = await make(api, 'products', {}, made); agentId = m.id!;
  await api.raw('PUT', `${AG}/${agentId}`, { data: { ...m.body, status: APPROVED } });
});
test.afterAll(async ({ api }) => {
  for (const id of slotIds) await api.raw('DELETE', `/excursions/setup/timeslots/${id}`);
  // any QA slot left on the QA product (e.g. created by a check that should have been refused)
  const left = await api.raw('GET', `/excursions/setup/products/${QA_PRODUCT}/timeslots`);
  if (left.status() === 200) for (const s of await left.json()) if (s.id) await api.raw('DELETE', `/excursions/setup/timeslots/${s.id}`);
  for (const id of quoteIds) {
    const it = await api.raw('GET', `/quotes/${id}/itinerary`);
    if (it.status() === 200) for (const x of rows(await it.json())) await api.raw('DELETE', `/quotes/${id}/itinerary/${x.id}`);
    await api.raw('DELETE', `/quotes/${id}`);
  }
  for (const id of resIds) {
    const it = await api.raw('GET', `/reservations/${id}/itinerary`);
    if (it.status() === 200) for (const x of rows(await it.json())) await api.raw('DELETE', `/reservations/${id}/itinerary/${x.id}`);
    await api.raw('PUT', `/reservations/${id}/status`, { data: { statusId: 2 } });
  }
  await retireAll(api, made);
});

const quoteBody = (over: object = {}) => ({ date: day(0), agentId, currencyId: 161, name: `QA Auto API products quote ${RUN} ${Math.random().toString(36).slice(2, 6)}`, source: 1, exchangeTypeId: 1, isSic: false, contactPersonName: 'QA', configurations: [{ groupIndex: 1, type: 1, count: 2 }], isActive: true, ...over });
const resBody = (over: object = {}) => ({ arrivalDate: D40, departureDate: day(44), agentId, currencyId: 161, name: `QA Auto API products reservation ${RUN} ${Math.random().toString(36).slice(2, 6)}`, exchangeTypeId: 1, isGroupBooking: false, itinerarySource: 1, reservationFor: 'QA Lead', configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true, ...over });
async function mkQuote(api: any) { const r = await api.raw('POST', '/quotes', { data: quoteBody() }); const t = await r.text(); const id = idOf(t); if (id) quoteIds.push(id); expect(r.status(), t).toBeLessThan(300); return id as number; }
async function mkRes(api: any) { const r = await api.raw('POST', '/reservations', { data: resBody() }); const t = await r.text(); const id = idOf(t); if (id) resIds.push(id); expect(r.status(), t).toBeLessThan(300); return id as number; }

const pax = (adults = 2, over: object = {}) => ({ adults, children: 0, teens: 0, infants: 0, extraBeds: 0, ...over });

// =====================================================================================================================
// HOTEL search (<= 10 search calls)
// =====================================================================================================================
const hotelBody = (over: object = {}) => ({ cityCode: 'DXB', checkIn: D40, checkOut: D42, guestNationality: 'AE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], ...over });

test.describe.serial('Products API: hotel search (valid) and details', () => {
  let session: string, hotel: any;
  test('hotel search Dubai, 2 nights, 2 adults: offers with price > 0, currency, a session id; no 500', async ({ api }) => {
    const r = await api.raw('POST', '/hotel/search' + Q, { data: hotelBody() }); const t = await r.text();
    expect(r.status(), short(t)).toBe(200);
    const j = JSON.parse(t);
    expect(typeof j.shoppingSessionId).toBe('string'); expect(j.shoppingSessionId.length).toBeGreaterThan(5);
    expect(Array.isArray(j.hotels)).toBe(true); expect(j.hotels.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const h of j.hotels) {
      if (!h.hotelId || !h.name) bad.push(`hotel without id/name: ${JSON.stringify(h).slice(0, 80)}`);
      if (!(h.totalPrice > 0)) bad.push(`${h.name}: totalPrice ${h.totalPrice}`);
      if (!h.currency) bad.push(`${h.name}: no currency`);
      for (const room of h.rooms ?? []) {
        if (!(room.totalPrice > 0)) bad.push(`${h.name}/${room.name}: room price ${room.totalPrice}`);
        if (!room.currency) bad.push(`${h.name}/${room.name}: room without currency`);
        if (!room.roomId) bad.push(`${h.name}/${room.name}: no roomId`);
      }
      // the hotel price is the cheapest room
      const min = Math.min(...(h.rooms ?? []).map((x: any) => x.totalPrice));
      if (h.rooms?.length && Math.abs(min - h.totalPrice) > 0.01) bad.push(`${h.name}: hotel price ${h.totalPrice} is not the cheapest room ${min}`);
    }
    expect(bad).toEqual([]);
    session = j.shoppingSessionId; hotel = j.hotels[0];
  });
  test('hotel details and room detail with the session answer (no 500); a wrong hotel / room id is refused', async ({ api }) => {
    const d = await api.raw('POST', '/hotel/details', { data: { shoppingSessionId: session, hotelId: hotel.hotelId } });
    note(`details -> ${d.status()} ${short(await d.text(), 150)}`);
    expect(d.status()).toBe(200);
    const rd = await api.raw('POST', '/hotel/room-detail' + Q, { data: { shoppingSessionId: session, roomId: hotel.rooms[0].roomId } }); const rt = await rd.text();
    note(`room-detail -> ${rd.status()} ${short(rt, 200)}`);
    expect(rd.status(), short(rt)).toBe(200);
    const bad: string[] = [];
    for (const [l, p, b] of [['details unknown hotel', '/hotel/details', { shoppingSessionId: session, hotelId: 'QA-NOPE-1' }], ['details unknown session', '/hotel/details', { shoppingSessionId: '00000000-0000-0000-0000-000000000000', hotelId: hotel.hotelId }],
      ['room-detail unknown room', '/hotel/room-detail' + Q, { shoppingSessionId: session, roomId: 'QA.NOPE' }], ['room-detail unknown session', '/hotel/room-detail' + Q, { shoppingSessionId: 'nope', roomId: hotel.rooms[0].roomId }],
      ['details empty body', '/hotel/details', {}], ['room-detail empty body', '/hotel/room-detail', {}]] as [string, string, any][]) {
      const r = await api.raw('POST', p, { data: b }); if (!isRefused(r.status())) bad.push(`${l} -> ${r.status()} ${short(await r.text(), 100)}`);
    }
    expect(bad, 'must be 4xx').toEqual([]);
  });
  test('contracted images: unknown hotel / room / product never 500', async ({ api }) => {
    for (const q of ['', 'hotelId=QA-NOPE', 'productId=999999999', 'productId=abc', `hotelId=${encodeURIComponent(hotel.hotelId)}`]) {
      const r = await api.get('/hotel/contracted-images?' + q); expect(r.status(), q).toBeLessThan(500);
    }
  });
});

test.describe('Products API: hotel search input that must be refused (each is one search)', () => {
  const cases: [string, object][] = [
    ['check-in in the past', { checkIn: PAST, checkOut: PAST2 }],
    ['check-out before check-in', { checkIn: D42, checkOut: D40 }],
    ['check-out = check-in (0 nights)', { checkIn: D40, checkOut: D40 }],
    ['0 adults in the room', { rooms: [{ adults: 0, children: 0, childrenAges: [] }] }],
    ['-1 adults', { rooms: [{ adults: -1, children: 0, childrenAges: [] }] }],
  ];
  for (const [label, over] of cases) test(`hotel search refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/hotel/search' + Q, { data: hotelBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), 'never 500').toBeLessThan(500);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  for (const [label, over] of [['99 adults in one room', { rooms: [{ adults: 99, children: 0, childrenAges: [] }] }], ['stay of 365 nights', { checkIn: D40, checkOut: day(405) }]] as [string, object][]) test(`BUG PAPI-158 (rule 8 Dec): hotel search ${label} -> 400 validation error`, async ({ api }) => {
    const r = await api.raw('POST', '/hotel/search' + Q, { data: hotelBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status()).toBeLessThan(500);
    expect(r.status(), 'owner rule 8 Dec: refused with a validation message, not an empty result').toBe(400);
  });
  test('hotel search: unknown city code answers no hotels or 4xx, never 500', async ({ api }) => {
    const r = await api.raw('POST', '/hotel/search' + Q, { data: hotelBody({ cityCode: 'QQZ' }) }); const t = await r.text();
    note(`unknown city -> ${r.status()} ${short(t)}`);
    expect(r.status()).toBeLessThan(500);
    if (r.status() === 200) expect(rows(JSON.parse(t).hotels).length).toBe(0);
  });
  test('hotel search: missing required fields / broken bodies are 400 (model validation, no search runs)', async ({ api }) => {
    const bad: string[] = [];
    for (const [l, b] of [['empty object', {}], ['no city', { ...hotelBody(), cityCode: undefined }], ['no nationality', { ...hotelBody(), guestNationality: undefined }], ['rooms not an array', { ...hotelBody(), rooms: 'x' }], ['check-in not a date', { ...hotelBody(), checkIn: 'abc' }]] as [string, any][]) {
      const r = await api.raw('POST', '/hotel/search' + Q, { data: b }); if (r.status() !== 400) bad.push(`${l} -> ${r.status()}`);
    }
    for (const raw of ['', '{', 'null', '[]']) { const r = await api.raw('POST', '/hotel/search' + Q, { data: raw, headers: { 'content-type': 'application/json' } }); if (r.status() >= 500) bad.push(`raw ${raw} -> ${r.status()}`); }
    expect(bad).toEqual([]);
  });
});

// =====================================================================================================================
// TRANSFER search (<= 10)
// =====================================================================================================================
const trBody = (over: object = {}) => ({ cityCode: 'DXB', date: D40, direction: 'Arrival', adults: 2, childAges: [], infants: 0, ...over });
test.describe('Products API: transfer search', () => {
  test('transfer search Dubai arrival, 2 adults: offers with price > 0, currency, rate key; no 500', async ({ api }) => {
    const r = await api.raw('POST', '/transfer/search' + Q, { data: trBody() }); const t = await r.text();
    expect(r.status(), short(t)).toBe(200);
    const j = JSON.parse(t);
    expect(j).toMatchObject({ cityCode: 'DXB', date: D40, adults: 2 });
    expect(Array.isArray(j.offers)).toBe(true); expect(j.offers.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const o of j.offers) {
      if (!(o.price > 0)) bad.push(`${o.name}: price ${o.price}`);
      if (!o.currency) bad.push(`${o.name}: no currency`);
      if (!o.rateKey && !o.offerId) bad.push(`${o.name}: no rate key / offer id`);
      if (o.cost > o.price) bad.push(`${o.name}: cost ${o.cost} above sell ${o.price}`);
    }
    expect(bad).toEqual([]);
  });
  const cases: [string, object][] = [
    ['date in the past', { date: PAST }], ['0 adults (min 1 in the API definition)', { adults: 0 }], ['-1 adults', { adults: -1 }], ['21 adults (max 20)', { adults: 21 }],
    ['99 adults', { adults: 99 }], ['infants -1', { infants: -1 }], ['infants 10 (max 9)', { infants: 10 }], ['child age 25', { childAges: [25] }],
  ];
  for (const [label, over] of cases) test(`transfer search refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/transfer/search' + Q, { data: trBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), 'never 500').toBeLessThan(500);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  test('transfer search: unknown city -> no offers or 4xx, never 500; missing city / 1 MB pickup -> 400', async ({ api }) => {
    const u = await api.raw('POST', '/transfer/search' + Q, { data: trBody({ cityCode: 'QQZ' }) }); const ut = await u.text();
    note(`unknown city -> ${u.status()} ${short(ut)}`);
    expect(u.status()).toBeLessThan(500);
    if (u.status() === 200) expect(rows(JSON.parse(ut).offers).length).toBe(0);
    const bad: string[] = [];
    for (const [l, b] of [['empty object', {}], ['city of 21 characters (max 20)', trBody({ cityCode: 'D'.repeat(21) })], ['pickup of 1 MB (max 200)', trBody({ pickup: 'P'.repeat(1_000_000) })], ['date not a date', trBody({ date: 'abc' })]] as [string, any][]) {
      const r = await api.raw('POST', '/transfer/search' + Q, { data: b }); if (!isRefused(r.status())) bad.push(`${l} -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
});

// =====================================================================================================================
// ACTIVITY search (<= 10)
// =====================================================================================================================
const actBody = (over: object = {}) => ({ cityCode: 'DXB', date: D40, travelers: { adults: 2, children: 0, childrenAges: [] }, ...over });
test.describe.serial('Products API: activity search and detail', () => {
  let session: string, rateKey: string;
  test('activity search Dubai, 2 adults: excursions with price > 0, currency, rate keys; no 500', async ({ api }) => {
    const r = await api.raw('POST', '/activity/search' + Q, { data: actBody() }); const t = await r.text();
    expect(r.status(), short(t)).toBe(200);
    const j = JSON.parse(t);
    expect(typeof j.shoppingSessionId).toBe('string');
    expect(Array.isArray(j.excursions)).toBe(true); expect(j.excursions.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const e of j.excursions) {
      if (!e.currency) bad.push(`${e.name}: no currency`);
      if (!(e.fromPrice > 0)) bad.push(`${e.name}: fromPrice ${e.fromPrice}`);
      for (const rt of e.rates ?? []) { if (!(rt.totalPrice > 0)) bad.push(`${e.name}/${rt.modalityName}: price ${rt.totalPrice}`); if (!rt.rateKey) bad.push(`${e.name}: rate without key`); }
      const min = Math.min(...(e.rates ?? []).map((x: any) => x.totalPrice));
      if (e.rates?.length && Math.abs(min - e.fromPrice) > 0.01) bad.push(`${e.name}: fromPrice ${e.fromPrice} is not the cheapest rate ${min}`);
    }
    expect(bad).toEqual([]);
    session = j.shoppingSessionId; rateKey = j.excursions.find((e: any) => e.rates?.length).rates[0].rateKey;
  });
  test('activity detail with the session answers; unknown session / rate key is refused', async ({ api }) => {
    const d = await api.raw('POST', '/activity/detail' + Q, { data: { shoppingSessionId: session, rateKey } }); const dt = await d.text();
    note(`detail -> ${d.status()} ${short(dt)}`);
    expect(d.status(), short(dt)).toBe(200);
    const bad: string[] = [];
    for (const [l, b] of [['unknown rate key', { shoppingSessionId: session, rateKey: 'PX.999999999.0.0.20270101.2.-' }], ['garbage rate key', { shoppingSessionId: session, rateKey: 'nope' }], ['unknown session', { shoppingSessionId: 'nope', rateKey }], ['empty', {}]] as [string, any][]) {
      const r = await api.raw('POST', '/activity/detail' + Q, { data: b }); if (!isRefused(r.status())) bad.push(`${l} -> ${r.status()} ${short(await r.text(), 100)}`);
    }
    expect(bad, 'must be 4xx').toEqual([]);
  });
});
test.describe('Products API: activity search input that must be refused', () => {
  const cases: [string, object][] = [
    ['date in the past', { date: PAST }], ['0 adults and 0 children', { travelers: { adults: 0, children: 0, childrenAges: [] } }], ['-1 adults', { travelers: { adults: -1, children: 0, childrenAges: [] } }],
    ['1 child but no child age', { travelers: { adults: 1, children: 1, childrenAges: [] } }],
  ];
  for (const [label, over] of cases) test(`activity search refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/activity/search' + Q, { data: actBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), 'never 500').toBeLessThan(500);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  test('BUG PAPI-158 (rule 8 Dec): activity search with 99 adults -> 400 (max group size)', async ({ api }) => {
    const r = await api.raw('POST', '/activity/search' + Q, { data: actBody({ travelers: { adults: 99, children: 0, childrenAges: [] } }) }); const t = await r.text();
    note(`99 adults -> ${r.status()} ${short(t, 300)}`);
    expect(r.status()).toBe(400);
  });
  test('activity search: unknown city -> none or 4xx; empty body -> 400; never 500', async ({ api }) => {
    const u = await api.raw('POST', '/activity/search' + Q, { data: actBody({ cityCode: 'QQZ' }) }); const ut = await u.text();
    note(`unknown city -> ${u.status()} ${short(ut)}`);
    expect(u.status()).toBeLessThan(500);
    if (u.status() === 200) expect(rows(JSON.parse(ut).excursions).length).toBe(0);
    expect((await api.raw('POST', '/activity/search' + Q, { data: {} })).status()).toBe(400);
  });
});

// =====================================================================================================================
// FLIGHT search (<= 10)
// =====================================================================================================================
const flBody = (over: object = {}) => ({ origin: 'DXB', destination: 'BOM', departureDate: D40, tripType: 'OneWay', cabin: 'Economy', passengers: { adults: 1, children: 0, infants: 0 }, ...over });
test('BUG: flight search DXB->BOM one way, 1 adult, 40 days ahead gives HTTP 500 (no offers and no clear error)', async ({ api }) => {
  const r = await api.raw('POST', '/flight/search' + Q, { data: flBody() }); const t = await r.text();
  note(`valid flight search -> ${r.status()} ${short(t)}`);
  expect(r.status(), `valid search must never be a 500: ${short(t)}`).toBeLessThan(500);
  expect(r.status()).toBe(200);
});
test.describe('Products API: flight search input that must be refused', () => {
  const cases: [string, object][] = [
    ['departure in the past', { departureDate: PAST }], ['round trip with return before departure', { tripType: 'RoundTrip', returnDate: day(35) }], ['0 adults', { passengers: { adults: 0, children: 0, infants: 0 } }],
    ['99 adults', { passengers: { adults: 99, children: 0, infants: 0 } }], ['more infants than adults', { passengers: { adults: 1, children: 0, infants: 2 } }], ['origin = destination', { destination: 'DXB' }],
  ];
  for (const [label, over] of cases) test(`flight search refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/flight/search' + Q, { data: flBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), `never 500: ${short(t)}`).toBeLessThan(500);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  test('flight search: missing required fields -> 400 naming them', async ({ api }) => {
    const r = await api.raw('POST', '/flight/search' + Q, { data: {} }); const t = await r.text();
    expect(r.status()).toBe(400);
    for (const f of ['Origin', 'Destination', 'TripType', 'Cabin']) expect(t).toContain(f);
  });
  test('fare rule / SSR with a session and offer that do not exist are refused (4xx, never 500)', async ({ api }) => {
    const bad: string[] = [];
    for (const p of ['/flight/fare-rule', '/flight/ssr' + Q]) for (const b of [{ shoppingSessionId: 'QA-NOPE', offerId: 'QA-NOPE' }, { shoppingSessionId: '00000000-0000-0000-0000-000000000000', offerId: '1' }]) {
      const r = await api.raw('POST', p, { data: b }); const t = await r.text(); note(`${p} ${JSON.stringify(b)} -> ${r.status()} ${short(t, 100)}`);
      if (!isRefused(r.status())) bad.push(`${p} ${b.shoppingSessionId} -> ${r.status()} ${short(t, 80)}`);
    }
    for (const p of ['/flight/fare-rule', '/flight/ssr']) { const r = await api.raw('POST', p, { data: {} }); if (r.status() !== 400) bad.push(`${p} empty -> ${r.status()}`); }
    expect(bad, 'must be 4xx').toEqual([]);
  });
});

// =====================================================================================================================
// BOOK / ticket: invalid input only
// =====================================================================================================================
test.describe('Products API: book and ticket calls with invalid input are refused (never a real booking, never 500)', () => {
  const contact = { email: 'qa.api.products@example.com', mobile: '+971500000000' };
  const BOOKS: [string, string, any][] = [
    ['flight book: empty body', '/flight/book' + Q, {}],
    ['flight book: session / offer that do not exist', '/flight/book' + Q, { shoppingSessionId: 'QA-NOPE', offerId: 'QA-NOPE', contact, passengers: [{ passengerType: 1, title: 'Mr', firstName: 'QA', lastName: 'Auto', gender: 1 }] }],
    ['flight book: no passengers', '/flight/book' + Q, { shoppingSessionId: 'QA-NOPE', offerId: 'QA-NOPE', contact, passengers: [] }],
    ['flight book: contact e-mail not valid', '/flight/book' + Q, { shoppingSessionId: 'QA-NOPE', offerId: 'QA-NOPE', contact: { email: 'nope', mobile: 'x' }, passengers: [{ passengerType: 1, title: 'Mr', firstName: 'QA', lastName: 'Auto', gender: 1 }] }],
    ['flight ticket: empty body', '/flight/ticket' + Q, {}],
    ['flight ticket: booking that does not exist', '/flight/ticket' + Q, { bookingId: 'QA-NOPE-999999999' }],
    ['hotel book: empty body', '/hotel/book' + Q, {}],
    ['hotel book: session / room that do not exist', '/hotel/book' + Q, { shoppingSessionId: 'QA-NOPE', roomId: 'QA.NOPE', contact, guests: [{ title: 'Mr', firstName: 'QA', lastName: 'Auto', type: 'Adult' }] }],
    ['hotel book: client reference of 101 characters (max 100)', '/hotel/book' + Q, { shoppingSessionId: 'QA-NOPE', roomId: 'QA.NOPE', clientReferenceId: 'C'.repeat(101) }],
    ['transfer book: empty body', '/transfer/book' + Q, {}],
    ['transfer book: unknown product, contract, session and rate key', '/transfer/book' + Q, { search: trBody(), shoppingSessionId: 'QA-NOPE', rateKey: 'QA-NOPE', supplierProductId: 999999999, contractId: 999999999, mobile: '+971500000000', email: 'qa.api.products@example.com', travellers: [{ title: 'Mr', firstName: 'QA', lastName: 'Auto', type: 'Adult' }] }],
    ['transfer book: search with 0 adults', '/transfer/book' + Q, { search: trBody({ adults: 0 }), supplierProductId: 999999999, contractId: 999999999 }],
    ['transfer book: luggage 51 (max 50)', '/transfer/book' + Q, { search: trBody(), supplierProductId: 999999999, contractId: 999999999, luggage: 51 }],
    ['transfer book: notes of 1001 characters (max 1000)', '/transfer/book' + Q, { search: trBody(), supplierProductId: 999999999, contractId: 999999999, notes: 'N'.repeat(1001) }],
    ['activity book: empty body', '/activity/book' + Q, {}],
    ['activity book: session / rate key that do not exist', '/activity/book' + Q, { shoppingSessionId: 'QA-NOPE', rateKey: 'PX.999999999.0.0.20270101.2.-', contact, travelers: [{ title: 'Mr', firstName: 'QA', lastName: 'Auto', type: 'Adult', age: 30 }] }],
  ];
  for (const [label, path, body] of BOOKS) test(`${label} -> 4xx`, async ({ api }) => {
    const r = await api.raw('POST', path, { data: body }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), `never 500: ${short(t)}`).toBeLessThan(500);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  test('broken JSON bodies on every book call never give a 500', async ({ api }) => {
    const bad: string[] = [];
    for (const p of ['/flight/book', '/flight/ticket', '/hotel/book', '/transfer/book', '/activity/book']) for (const raw of ['', '{', 'null', '[]', '"x"'])
      { const r = await api.raw('POST', p + Q, { data: raw, headers: { 'content-type': 'application/json' } }); if (r.status() >= 500) bad.push(`${p} ${JSON.stringify(raw)} -> ${r.status()}`); }
    expect(bad).toEqual([]);
  });
});

test.describe('Products API: no token -> 401 on every search / book / contracted / setup / commercial call', () => {
  test('anonymous calls are all 401', async ({ anon }) => {
    const calls: [string, string][] = [
      ['POST', '/flight/search'], ['POST', '/flight/fare-rule'], ['POST', '/flight/ssr'], ['POST', '/flight/book'], ['POST', '/flight/ticket'], ['POST', '/hotel/search'], ['POST', '/hotel/details'], ['POST', '/hotel/room-detail'], ['POST', '/hotel/book'], ['GET', '/hotel/contracted-images'],
      ['POST', '/transfer/search'], ['POST', '/transfer/book'], ['POST', '/activity/search'], ['POST', '/activity/detail'], ['POST', '/activity/book'],
      ['GET', `/contracted/products/${HOTEL}/options`], ['POST', '/contracted/price'], ['POST', '/contracted/grid/services'], ['POST', '/reservations/1/itinerary/contracted/rates'], ['POST', '/reservations/1/itinerary/contracted/reprice'], ['POST', '/quotes/1/itinerary/contracted/rates'], ['POST', '/quotes/1/itinerary/contracted/reprice'],
      ['GET', '/excursions/setup/products'], ['GET', `/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/timeslots`], ['POST', `/excursions/setup/products/${QA_PRODUCT}/timeslots`], ['PUT', '/excursions/setup/timeslots/1'], ['DELETE', '/excursions/setup/timeslots/1'], ['GET', `/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/availability`], ['GET', `/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/bookings`],
      ['GET', '/suppliers/12/service-types/1/occupancies'], ['GET', '/suppliers/12/service-types/1/meal-plans'], ['GET', '/suppliers/12/service-types/1/room-categories'], ['GET', '/suppliers/12/service-types/1/product-options'], ['POST', '/suppliers/12/service-types/1/rate-quote'],
    ];
    const bad: string[] = [];
    for (const [m, p] of calls) { const r = await anon.raw(m, p, m === 'GET' || m === 'DELETE' ? {} : { data: {} }); if (r.status() !== 401) bad.push(`${m} ${p} -> ${r.status()}`); }
    expect(bad, 'must all be 401').toEqual([]);
  });
});

// =====================================================================================================================
// ContractedItinerary: options, price, grid
// =====================================================================================================================
test.describe('Products API: contracted product options', () => {
  test('hotel room 21: meal plans and room types with names, max adults > 0', async ({ api }) => {
    const r = await api.get(`/contracted/products/${HOTEL}/options?date=${D40}`); expect(r.status()).toBe(200);
    const j = await r.json();
    expect(j.mealPlans.length).toBeGreaterThan(0); expect(j.roomTypes.length).toBeGreaterThan(0);
    for (const m of j.mealPlans) { expect(m.code).toBeTruthy(); expect(m.name).toBeTruthy(); }
    for (const t of j.roomTypes) { expect(t.id).toBeGreaterThan(0); expect(t.name).toBeTruthy(); expect(t.maxAdults).toBeGreaterThan(0); }
    expect(j.mealPlans.map((m: any) => m.code)).toContain('BB');
  });
  test('excursion 2: no meal plans / room types (not a hotel); no date also answers', async ({ api }) => {
    expect(await (await api.get(`/contracted/products/${EXC}/options?date=${D40}`)).json()).toEqual({ mealPlans: [], roomTypes: [] });
    expect((await api.get(`/contracted/products/${HOTEL}/options`)).status()).toBe(200);
  });
  test('unknown product -> 404; bad date -> 400; 0 / -1 / text / huge ids never 500', async ({ api }) => {
    expect((await api.get(`/contracted/products/999999999/options?date=${D40}`)).status()).toBe(404);
    expect((await api.get(`/contracted/products/${HOTEL}/options?date=abc`)).status()).toBe(400);
    expect((await api.get(`/contracted/products/${HOTEL}/options?date=2027-13-45`)).status()).toBe(400);
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) { const r = await api.get(`/contracted/products/${b}/options`); expect(r.status(), b).toBeLessThan(500); expect(isRefused(r.status()), `${b} -> ${r.status()}`).toBe(true); }
  });
  test('options for a date with no contract (1990): noted, never 500', async ({ api }) => {
    const r = await api.get(`/contracted/products/${HOTEL}/options?date=1990-01-01`); note(`1990 -> ${r.status()} ${short(await r.text())}`);
    expect(r.status()).toBeLessThan(500);
  });
});

const priceBody = (over: object = {}) => ({ supplierProductId: EXC, serviceDate: D40, adults: 2, childAges: [], infants: 0, ...over });
test.describe('Products API: contracted price', () => {
  test('excursion 2, 2 adults: available, sell = adults x unit sell, cost <= sell, currency, contract id', async ({ api }) => {
    const r = await api.raw('POST', '/contracted/price', { data: priceBody() }); const t = await r.text(); expect(r.status(), short(t)).toBe(200);
    const j = JSON.parse(t);
    expect(j).toMatchObject({ available: true, supplierProductId: EXC, serviceDate: D40 });
    expect(j.sell).toBeGreaterThan(0); expect(j.cost).toBeGreaterThan(0); expect(j.cost).toBeLessThanOrEqual(j.sell);
    expect(j.currency).toMatch(/^[A-Z]{3}$/); expect(j.serviceContractId).toBeGreaterThan(0);
    const adult = j.paxPrices.find((p: any) => p.paxType === 'Adult'); expect(adult.count).toBe(2);
    const sum = j.paxPrices.reduce((s: number, p: any) => s + p.count * p.unitSell, 0); expect(Math.abs(sum - j.sell)).toBeLessThan(0.01);
  });
  test('excursion 2: 1 adult costs half of 2 adults (per person rate)', async ({ api }) => {
    const one = await (await api.raw('POST', '/contracted/price', { data: priceBody({ adults: 1 }) })).json();
    const two = await (await api.raw('POST', '/contracted/price', { data: priceBody({ adults: 2 }) })).json();
    expect(one.available && two.available).toBe(true);
    expect(Math.abs(two.sell - 2 * one.sell)).toBeLessThan(0.01);
  });
  test('hotel room 21, 2 nights BB, 1 adult: available, nights 2, end date = start + 2, price > 0', async ({ api }) => {
    const r = await api.raw('POST', '/contracted/price', { data: priceBody({ supplierProductId: HOTEL, nights: 2, adults: 1, rooms: 1, mealPlanCode: 'BB' }) }); const t = await r.text(); expect(r.status(), short(t)).toBe(200);
    const j = JSON.parse(t);
    expect(j).toMatchObject({ available: true, nights: 2, serviceEndDate: D42, mealPlanCode: 'BB' });
    expect(j.sell).toBeGreaterThan(0); expect(j.currency).toBeTruthy();
  });
  test('a date with no approved contract (past) answers available=false with a reason, price 0', async ({ api }) => {
    const j = await (await api.raw('POST', '/contracted/price', { data: priceBody({ serviceDate: '2020-01-20' }) })).json();
    expect(j.available).toBe(false); expect(j.reason).toBeTruthy(); expect(j.sell).toBe(0);
  });
  test('BUG?: a service date in the past that IS inside a contract is priced (should a past date be sellable?)', async ({ api }) => {
    // QUESTION, not asserted as bug: rule "back-dated reservation ok" (7 Dec) - only noted
    const j = await (await api.raw('POST', '/contracted/price', { data: priceBody({ serviceDate: day(-5) }) })).json();
    note(`5 days ago -> available=${j.available} sell=${j.sell} reason=${j.reason}`);
    expect(typeof j.available).toBe('boolean');
  });
  test('unknown product -> 404', async ({ api }) => {
    const r = await api.raw('POST', '/contracted/price', { data: priceBody({ supplierProductId: 999999999 }) }); expect(r.status()).toBe(404);
  });
  const REFUSE: [string, object][] = [
    ['0 adults and no child', { adults: 0 }], ['-1 adults', { adults: -1 }], ['infants -1', { infants: -1 }], ['child age -1', { childAges: [-1] }],
    ['hotel with 0 nights', { supplierProductId: HOTEL, nights: 0, adults: 1, rooms: 1 }], ['hotel with -1 nights', { supplierProductId: HOTEL, nights: -1, adults: 1, rooms: 1 }], ['hotel with 0 rooms', { supplierProductId: HOTEL, nights: 2, adults: 1, rooms: 0 }],
    ['quantity 0', { quantity: 0 }], ['quantity -1', { quantity: -1 }], ['service date not a date', { serviceDate: 'abc' }], ['product id 0', { supplierProductId: 0 }],
  ];
  for (const [label, over] of REFUSE) test(`contracted price refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/contracted/price', { data: priceBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), 'never 500').toBeLessThan(500);
    // a "not available" 200 answer is an acceptable refusal too
    const ok = isRefused(r.status()) || (r.status() === 200 && JSON.parse(t).available === false);
    expect(ok, `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  const EXTREME: [string, object][] = [
    ['100000 adults', { adults: 100000 }], ['quantity 100000', { quantity: 100000 }], ['hotel 400 nights', { supplierProductId: HOTEL, nights: 400, adults: 1, rooms: 1 }],
    ['hotel 99 adults in 1 room', { supplierProductId: HOTEL, nights: 2, adults: 99, rooms: 1 }], ['meal plan that does not exist', { supplierProductId: HOTEL, nights: 2, adults: 1, rooms: 1, mealPlanCode: 'ZZZ' }],
    ['contract that does not exist', { serviceContractId: 999999999 }], ['agent that does not exist', { agentId: 999999999 }],
  ];
  for (const [label, over] of EXTREME) test(`contracted price extreme input: ${label} -> refused or not available, never 500`, async ({ api }) => {
    const r = await api.raw('POST', '/contracted/price', { data: priceBody(over) }); const t = await r.text();
    note(`${label} -> ${r.status()} ${short(t, 300)}`);
    expect(r.status(), 'never 500').toBeLessThan(500);
    const ok = isRefused(r.status()) || (r.status() === 200 && JSON.parse(t).available === false);
    expect(ok, `priced although invalid: HTTP ${r.status()} ${short(t, 300)}`).toBe(true);
  });
  test('BUG PAPI-158 (rule 8 Dec): contracted price refuses child age 99 and 99 adults (400)', async ({ api }) => {
    const c = await api.raw('POST', '/contracted/price', { data: priceBody({ childAges: [99] }) }); const ct = await c.text();
    const a = await api.raw('POST', '/contracted/price', { data: priceBody({ adults: 99 }) }); const at = await a.text();
    note(`child age 99 -> ${c.status()} ${short(ct, 700)}`); note(`99 adults -> ${a.status()} sell=${JSON.parse(at).sell}`);
    expect.soft(c.status(), 'child age 99').toBe(400); expect(a.status(), '99 adults').toBe(400);
  });
  test('broken bodies never 500; empty object is refused', async ({ api }) => {
    const bad: string[] = [];
    for (const raw of ['', '{', 'null', '[]', '"x"', '{"adults":"x"}', '{"childAges":"x"}']) { const r = await api.raw('POST', '/contracted/price', { data: raw, headers: { 'content-type': 'application/json' } }); if (r.status() >= 500) bad.push(`${raw} -> ${r.status()}`); }
    const e = await api.raw('POST', '/contracted/price', { data: {} }); note(`{} -> ${e.status()} ${short(await e.text())}`);
    if (!isRefused(e.status())) bad.push(`{} -> ${e.status()}`);
    expect(bad).toEqual([]);
  });
});

test.describe('Products API: contracted grid services (read-only search of contracted services)', () => {
  test('Dubai excursions 40 days ahead: rows with a price block; available rows have sell > 0 and a currency', async ({ api }) => {
    const r = await api.raw('POST', '/contracted/grid/services', { data: { productTypeId: 2, cityId: 1, serviceDate: D40, pax: pax(2) } }); expect(r.status()).toBe(200);
    const l = await r.json(); expect(l.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const x of l) { if (x.price?.available) { if (!(x.price.sell > 0)) bad.push(`${x.title}: sell ${x.price.sell}`); if (!x.price.currency) bad.push(`${x.title}: no currency`); } else if (x.price && !x.price.reason) bad.push(`${x.title}: not available but no reason`); if (x.cityId !== 1) bad.push(`${x.title}: city ${x.cityId} not Dubai`); if (x.productTypeId !== 2) bad.push(`${x.title}: type ${x.productTypeId}`); }
    expect(bad).toEqual([]);
  });
  test('odd grid input never 500 (no service date, 0 pax, -1 pax, unknown city/type/supplier, bad date)', async ({ api }) => {
    const bad: string[] = [];
    for (const [l, b] of [['empty', {}], ['bad date', { serviceDate: 'abc', pax: pax(2) }], ['0 pax', { productTypeId: 2, serviceDate: D40, pax: pax(0) }], ['-1 pax', { productTypeId: 2, serviceDate: D40, pax: pax(-1) }], ['unknown city', { cityId: 999999999, serviceDate: D40, pax: pax(2) }], ['unknown type', { productTypeId: 999999, serviceDate: D40, pax: pax(2) }], ['unknown supplier', { supplierId: 999999999, serviceDate: D40, pax: pax(2) }], ['hotel -5 nights', { productTypeId: 1, serviceDate: D40, nights: -5, pax: pax(1, { rooms: 1 }) }]] as [string, any][]) {
      const r = await api.raw('POST', '/contracted/grid/services', { data: b }); note(`${l} -> ${r.status()} ${short(await r.text(), 120)}`); if (r.status() >= 500) bad.push(`${l} -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
});

// =====================================================================================================================
// ContractedItinerary: rates / reprice on a QA quote and a QA reservation
// =====================================================================================================================
const ratesBody = (over: object = {}) => ({ supplierProductId: EXC, serviceDate: D40, pax: pax(2), ...over });
test.describe.serial('Products API: contracted rates and reprice on a QA quote', () => {
  let qid: number, itemId: number | undefined;
  test('rates on the QA quote: hotel room 21 lists contracts with priced room rates (incl. room 21, same price as /contracted/price); excursion 2 lists its contract', async ({ api }) => {
    qid = await mkQuote(api);
    const h = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/rates`, { data: ratesBody({ supplierProductId: HOTEL, nights: 2, mealPlanCode: 'BB', pax: pax(1, { rooms: 1 }) }) }); const ht = await h.text();
    note(`hotel rates -> ${h.status()} ${short(ht, 500)}`); expect(h.status(), short(ht)).toBe(200);
    const hj = JSON.parse(ht);
    expect(hj.currentServiceContractId).toBeGreaterThan(0);
    expect(hj.contracts.some((c: any) => c.serviceContractId === hj.currentServiceContractId), 'current contract is in the list').toBe(true);
    const rates = hj.contracts.flatMap((c: any) => c.rates);
    const mine = rates.find((x: any) => x.supplierProductId === HOTEL); expect(mine, 'room 21 itself is among the rates').toBeTruthy();
    for (const x of rates.filter((x: any) => x.available)) { expect(x.sell).toBeGreaterThan(0); expect(x.cost).toBeLessThanOrEqual(x.sell); expect(x.currency).toBeTruthy(); }
    const pr = await (await api.raw('POST', '/contracted/price', { data: priceBody({ supplierProductId: HOTEL, nights: 2, adults: 1, rooms: 1, mealPlanCode: 'BB' }) })).json();
    expect(mine.sell, 'rates and price agree').toBe(pr.sell);
    const e = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/rates`, { data: ratesBody() }); const et = await e.text();
    note(`excursion rates -> ${e.status()} ${short(et, 400)}`); expect(e.status()).toBe(200);
    const ej = JSON.parse(et); expect(ej.contracts.some((c: any) => c.serviceContractId === ej.currentServiceContractId)).toBe(true);
  });
  test('rates refused: unknown quote 404, unknown product 404, 0 / -1 adults, bad date; never 500', async ({ api }) => {
    const bad: string[] = [];
    const u = await api.raw('POST', `/quotes/999999999/itinerary/contracted/rates`, { data: ratesBody() }); if (u.status() !== 404) bad.push(`unknown quote -> ${u.status()}`);
    const p = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/rates`, { data: ratesBody({ supplierProductId: 999999999 }) }); if (p.status() !== 404) bad.push(`unknown product -> ${p.status()} ${short(await p.text(), 100)}`);
    for (const [l, b] of [['0 adults', ratesBody({ pax: pax(0) })], ['-1 adults', ratesBody({ pax: pax(-1) })], ['bad date', ratesBody({ serviceDate: 'abc' })], ['empty', {}], ['quantity -1', ratesBody({ quantity: -1 })]] as [string, any][]) {
      const r = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/rates`, { data: b }); const t = await r.text(); note(`${l} -> ${r.status()} ${short(t, 150)}`);
      const ok = isRefused(r.status()) || (r.status() === 200 && !/"available":true/.test(t));
      if (!ok) bad.push(`${l} -> ${r.status()} ${short(t, 100)}`);
    }
    expect(bad).toEqual([]);
  });
  test('add excursion 2 to the QA quote, reprice it (same price), then remove it again', async ({ api }) => {
    const add = await api.raw('POST', `/quotes/${qid}/itinerary/contracted`, { data: { ...ratesBody(), details: 'QA Auto API reprice line', notes: 'QA' } }); const at = await add.text();
    note(`add -> ${add.status()} ${short(at, 300)}`);
    expect(add.status(), short(at)).toBeLessThan(300);
    const it = rows(await (await api.get(`/quotes/${qid}/itinerary`)).json());
    itemId = idOf(at) ?? it[it.length - 1]?.id; expect(itemId).toBeTruthy();
    const before = it.find((x: any) => x.id === itemId);
    try {
      const rp = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/reprice`, { data: { itemIds: [itemId] } }); const rt = await rp.text();
      note(`reprice -> ${rp.status()} ${short(rt, 300)}`);
      expect(rp.status(), short(rt)).toBeLessThan(300);
      const after = rows(await (await api.get(`/quotes/${qid}/itinerary`)).json()).find((x: any) => x.id === itemId);
      for (const k of ['amount', 'sell', 'totalSell', 'sellPrice', 'cost']) if (before?.[k] !== undefined) expect(after?.[k], `${k} changed on reprice with the same contract`).toBe(before[k]);
      // reprice of an item that is not on this quote / empty list
      const bad: string[] = [];
      for (const [l, b] of [['unknown item', { itemIds: [999999999] }], ['empty list', { itemIds: [] }], ['item -1', { itemIds: [-1] }], ['not a list', { itemIds: 'x' }]] as [string, any][]) {
        const r = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/reprice`, { data: b }); const t = await r.text(); note(`reprice ${l} -> ${r.status()} ${short(t, 150)}`); if (r.status() >= 500) bad.push(`${l} -> ${r.status()}`);
      }
      const unk = await api.raw('POST', `/quotes/999999999/itinerary/contracted/reprice`, { data: { itemIds: [itemId] } }); if (unk.status() !== 404) bad.push(`unknown quote -> ${unk.status()}`);
      expect(bad).toEqual([]);
    } finally {
      expect((await api.raw('DELETE', `/quotes/${qid}/itinerary/${itemId}`)).status()).toBeLessThan(300);
    }
    expect(rows(await (await api.get(`/quotes/${qid}/itinerary`)).json()).some((x: any) => x.id === itemId)).toBe(false);
  });
});

test.describe('Products API: reprice of an item that is not on the quote', () => {
  test('reprice on quote A of a line id that does not belong to it is refused or ignored (no 500, no change)', async ({ api }) => {
    const qid = await mkQuote(api);
    const r = await api.raw('POST', `/quotes/${qid}/itinerary/contracted/reprice`, { data: { itemIds: [999999999] } }); const t = await r.text();
    note(`-> ${r.status()} ${short(t)}`);
    expect(r.status()).toBeLessThan(500);
    if (r.status() < 300) expect(rows(await (await api.get(`/quotes/${qid}/itinerary`)).json()).length).toBe(0);
  });
});

test.describe.serial('Products API: contracted rates and reprice on a QA reservation (no service added)', () => {
  let rid: number;
  test('rates for excursion 2 and hotel room 21 on the QA reservation answer with priced rates', async ({ api }) => {
    rid = await mkRes(api);
    const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted/rates`, { data: ratesBody() }); const t = await r.text();
    note(`exc rates -> ${r.status()} ${short(t, 300)}`); expect(r.status(), short(t)).toBe(200);
    expect(JSON.parse(t).contracts.length).toBeGreaterThan(0);
    const h = await api.raw('POST', `/reservations/${rid}/itinerary/contracted/rates`, { data: ratesBody({ supplierProductId: HOTEL, nights: 2, mealPlanCode: 'BB', pax: pax(1, { rooms: 1 }) }) }); const ht = await h.text();
    note(`hotel rates -> ${h.status()} ${short(ht, 300)}`); expect(h.status(), short(ht)).toBe(200);
    expect(JSON.parse(ht).contracts.flatMap((c: any) => c.rates).some((x: any) => x.supplierProductId === HOTEL && x.sell > 0)).toBe(true);
    // nothing was added to the itinerary
    expect(rows(await (await api.get(`/reservations/${rid}/itinerary`)).json()).length).toBe(0);
  });
  test('rates / reprice refused: unknown reservation 404, unknown product 404, bad pax, reprice of unknown item; never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const [l, p, b, want] of [
      ['rates unknown reservation', `/reservations/999999999/itinerary/contracted/rates`, ratesBody(), 404], ['rates unknown product', `/reservations/${rid}/itinerary/contracted/rates`, ratesBody({ supplierProductId: 999999999 }), 404],
      ['reprice unknown reservation', `/reservations/999999999/itinerary/contracted/reprice`, { itemIds: [1] }, 404],
    ] as [string, string, any, number][]) { const r = await api.raw('POST', p, { data: b }); if (r.status() !== want) bad.push(`${l} -> ${r.status()} (want ${want}) ${short(await r.text(), 100)}`); }
    for (const [l, b] of [['rates 0 adults', ratesBody({ pax: pax(0) })], ['rates -1 adults', ratesBody({ pax: pax(-1) })], ['rates bad date', ratesBody({ serviceDate: 'abc' })]] as [string, any][]) {
      const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted/rates`, { data: b }); const t = await r.text(); note(`${l} -> ${r.status()} ${short(t, 150)}`);
      const ok = isRefused(r.status()) || (r.status() === 200 && !/"available":true/.test(t));
      if (!ok) bad.push(`${l} -> ${r.status()} ${short(t, 100)}`);
    }
    for (const [l, b] of [['reprice unknown item', { itemIds: [999999999] }], ['reprice empty list', { itemIds: [] }], ['reprice body empty', {}], ['reprice broken', '{']] as [string, any][]) {
      const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted/reprice`, typeof b === 'string' ? { data: b, headers: { 'content-type': 'application/json' } } : { data: b }); note(`${l} -> ${r.status()} ${short(await r.text(), 150)}`);
      if (r.status() >= 500) bad.push(`${l} -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
  test('rates on a Cancelled QA reservation: noted (should a cancelled booking still be priced?), never 500', async ({ api }) => {
    await api.raw('PUT', `/reservations/${rid}/status`, { data: { statusId: 2 } });
    const r = await api.raw('POST', `/reservations/${rid}/itinerary/contracted/rates`, { data: ratesBody() }); note(`cancelled -> ${r.status()} ${short(await r.text(), 150)}`);
    expect(r.status()).toBeLessThan(500);
    const a = await api.raw('POST', `/reservations/${rid}/itinerary/contracted`, { data: ratesBody() }); const at = await a.text(); note(`add to cancelled -> ${a.status()} ${short(at, 150)}`);
    if (a.status() < 300) { const it = rows(await (await api.get(`/reservations/${rid}/itinerary`)).json()); for (const x of it) await api.raw('DELETE', `/reservations/${rid}/itinerary/${x.id}`); }
    expect(isRefused(a.status()), `adding a service to a Cancelled reservation must be refused: HTTP ${a.status()} ${short(at)}`).toBe(true);
  });
});

// =====================================================================================================================
// ExcursionSetup
// =====================================================================================================================
const ALL = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
const slotBody = (over: object = {}) => ({ startTime: '09:00:00', endTime: '12:00:00', capacity: 5, validFrom: day(30), validTo: day(60), days: ALL, isActive: true, sortOrder: 1, ...over });
test.describe('Products API: excursion setup reads', () => {
  test('product list: excursions only, id / name / supplier, counts >= 0; search narrows the list', async ({ api }) => {
    const l = await (await api.get('/excursions/setup/products')).json(); expect(l.length).toBeGreaterThan(0);
    for (const p of l) { expect(p.id).toBeGreaterThan(0); expect(p.name).toBeTruthy(); expect(p.supplierId).toBeGreaterThan(0); expect(p.timeslotCount).toBeGreaterThanOrEqual(0); expect(p.optionCount).toBeGreaterThanOrEqual(0); expect(p.hasOptions).toBe(p.optionCount > 0); }
    const s = await (await api.get('/excursions/setup/products?search=Desert')).json();
    expect(s.length).toBeGreaterThan(0); expect(s.every((p: any) => /desert/i.test(p.name + ' ' + p.supplierName))).toBe(true);
    expect((await (await api.get('/excursions/setup/products?search=zzzQAnothing')).json()).length).toBe(0);
  });
  test('product list odd search never 500', async ({ api }) => {
    for (const q of ['a'.repeat(5000), "x' OR '1'='1", '%', '测试 🏨', '<script>']) expect((await api.get('/excursions/setup/products?search=' + encodeURIComponent(q))).status(), q.slice(0, 20)).toBeLessThan(500);
  });
  test('timeslot count in the list = number of timeslots of the product', async ({ api }) => {
    const p = (await (await api.get('/excursions/setup/products')).json()).find((x: any) => x.id === REAL_EXC_WITH_SLOTS);
    const slots = await (await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/timeslots`)).json();
    expect(p.timeslotCount).toBe(slots.length);
    for (const s of slots) { expect(s.startTime).toMatch(/^\d\d:\d\d/); expect(s.capacity).toBeGreaterThan(0); }
  });
  test('availability: one row per active slot per day, seatsLeft = capacity - seatsBooked', async ({ api }) => {
    const from = D40, to = day(42);
    const l = await (await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/availability?from=${from}&to=${to}`)).json();
    const slots = (await (await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/timeslots`)).json()).filter((s: any) => s.isActive);
    expect(l.length).toBe(slots.length * 3);
    for (const a of l) { expect(a.seatsLeft).toBe(a.capacity - a.seatsBooked); expect(a.serviceDate >= from && a.serviceDate <= to).toBe(true); }
  });
  test('availability odd ranges: bad date -> 400; 10 years / 1990 noted; never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const q of ['from=abc&to=abc', `from=${D40}&to=${day(3690)}`, `from=1990-01-01&to=1990-01-03`]) {
      const r = await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/availability?${q}`); const t = await r.text(); note(`?${q} -> ${r.status()} ${t.length}b ${short(t, 100)}`);
      if (r.status() >= 500) bad.push(`?${q} -> ${r.status()}`);
      if (q.startsWith('from=abc') && r.status() !== 400) bad.push(`bad date -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
  test('BUG: availability with from AFTER to returns rows (should be 400 or empty)', async ({ api }) => {
    const r = await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/availability?from=${day(42)}&to=${D40}`); const t = await r.text();
    note(`-> ${r.status()} ${short(t, 300)}`);
    expect(r.status()).toBeLessThan(500);
    if (r.status() === 200) expect(JSON.parse(t).map((x: any) => x.serviceDate), 'rows for a reversed range').toEqual([]);
  });
  test('BUG: availability without from / to returns rows dated 0001-01-01 (should be 400 or a default range)', async ({ api }) => {
    const r = await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/availability`); const t = await r.text();
    note(`-> ${r.status()} ${short(t, 300)}`);
    expect(r.status()).toBeLessThan(500);
    if (r.status() === 200) expect(JSON.parse(t).filter((x: any) => x.serviceDate < '2000-01-01').map((x: any) => x.serviceDate)).toEqual([]);
  });
  test('bookings: list answers, filters by reference / dates never 500', async ({ api }) => {
    for (const q of ['', 'reference=QA-NOPE', `from=${D40}&to=${D42}`, 'from=abc', `from=${D42}&to=${D40}`]) { const r = await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/bookings?${q}`); expect(r.status(), q).toBeLessThan(500); }
  });
  test('unknown product -> 404 on timeslots, availability, bookings; odd ids never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const s of ['timeslots', `availability?from=${D40}&to=${D42}`, 'bookings']) { const r = await api.get(`/excursions/setup/products/999999999/${s}`); if (r.status() !== 404) bad.push(`${s} -> ${r.status()}`); }
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) { const r = await api.get(`/excursions/setup/products/${b}/timeslots`); if (r.status() >= 500 || r.status() === 200) bad.push(`id ${b} -> ${r.status()}`); }
    expect(bad).toEqual([]);
  });
  test('a hotel room id (21) is not an excursion: timeslots -> 404 or empty, never 500', async ({ api }) => {
    const r = await api.get(`/excursions/setup/products/${HOTEL}/timeslots`); note(`hotel 21 timeslots -> ${r.status()} ${short(await r.text())}`);
    expect(r.status()).toBeLessThan(500);
  });
});

test.describe.serial('Products API: timeslot writes on the QA product only', () => {
  let sid: number;
  test('create a timeslot on QA product 63: id back, listed, count goes up, availability shows it', async ({ api }) => {
    const r = await api.raw('POST', `/excursions/setup/products/${QA_PRODUCT}/timeslots`, { data: slotBody() }); const t = await r.text();
    expect(r.status(), short(t)).toBeLessThan(300); sid = idOf(t)!; expect(sid).toBeGreaterThan(0); slotIds.push(sid);
    const l = await (await api.get(`/excursions/setup/products/${QA_PRODUCT}/timeslots`)).json();
    expect(l.find((s: any) => s.id === sid)).toMatchObject({ startTime: '09:00:00', endTime: '12:00:00', capacity: 5, isActive: true });
    const p = (await (await api.get('/excursions/setup/products')).json()).find((x: any) => x.id === QA_PRODUCT); expect(p.timeslotCount).toBe(l.length);
    const a = await (await api.get(`/excursions/setup/products/${QA_PRODUCT}/availability?from=${D40}&to=${D40}`)).json();
    expect(a.some((x: any) => x.timeslotId === sid && x.capacity === 5 && x.seatsLeft === 5)).toBe(true);
  });
  test('availability outside the slot validity (after validTo) does not show it', async ({ api }) => {
    const a = await (await api.get(`/excursions/setup/products/${QA_PRODUCT}/availability?from=${day(70)}&to=${day(71)}`)).json();
    expect(a.some((x: any) => x.timeslotId === sid), 'slot valid until day 60 shown on day 70').toBe(false);
  });
  test('edit: capacity and times are saved', async ({ api }) => {
    const r = await api.raw('PUT', `/excursions/setup/timeslots/${sid}`, { data: slotBody({ id: sid, capacity: 7, startTime: '10:00:00', endTime: '13:00:00' }) }); expect(r.status(), await r.text()).toBeLessThan(300);
    expect((await (await api.get(`/excursions/setup/products/${QA_PRODUCT}/timeslots`)).json()).find((s: any) => s.id === sid)).toMatchObject({ capacity: 7, startTime: '10:00:00', endTime: '13:00:00' });
  });
  test('edit refused: capacity -1, end before start, valid-to before valid-from, time not a time; slot unchanged', async ({ api }) => {
    const bad: string[] = [];
    for (const [l, o] of [['capacity -1', { capacity: -1 }], ['capacity 0', { capacity: 0 }], ['end before start', { startTime: '15:00:00', endTime: '09:00:00' }], ['valid-to before valid-from', { validFrom: day(60), validTo: day(30) }], ['start not a time', { startTime: 'abc' }], ['start 25:00', { startTime: '25:00:00' }], ['no day of the week', { days: { monday: false, tuesday: false, wednesday: false, thursday: false, friday: false, saturday: false, sunday: false } }], ['capacity 100000000', { capacity: 100000000 }]] as [string, any][]) {
      const r = await api.raw('PUT', `/excursions/setup/timeslots/${sid}`, { data: slotBody({ id: sid, capacity: 7, startTime: '10:00:00', endTime: '13:00:00', ...o }) }); const t = await r.text(); note(`PUT ${l} -> ${r.status()} ${short(t, 120)}`);
      if (!isRefused(r.status())) bad.push(`${l} -> ${r.status()} ${short(t, 80)}`);
    }
    // put the slot back (in case one slipped through) so later checks start clean
    await api.raw('PUT', `/excursions/setup/timeslots/${sid}`, { data: slotBody({ id: sid, capacity: 7, startTime: '10:00:00', endTime: '13:00:00' }) });
    expect(bad, 'must be 4xx').toEqual([]);
  });
  test('delete: gone from the list; a second delete -> 404', async ({ api }) => {
    expect((await api.raw('DELETE', `/excursions/setup/timeslots/${sid}`)).status()).toBeLessThan(300);
    expect((await (await api.get(`/excursions/setup/products/${QA_PRODUCT}/timeslots`)).json()).some((s: any) => s.id === sid)).toBe(false);
    expect((await api.raw('DELETE', `/excursions/setup/timeslots/${sid}`)).status()).toBe(404);
  });
});
test.describe('Products API: timeslot create input that must be refused', () => {
  const cases: [string, object][] = [
    ['capacity -1', { capacity: -1 }], ['capacity 0', { capacity: 0 }], ['end before start', { startTime: '15:00:00', endTime: '09:00:00' }], ['valid-to before valid-from', { validFrom: day(60), validTo: day(30) }],
    ['start not a time', { startTime: 'abc' }], ['start 25:00', { startTime: '25:00:00' }], ['no day of the week', { days: { monday: false, tuesday: false, wednesday: false, thursday: false, friday: false, saturday: false, sunday: false } }],
    ['option (sub service) that does not exist', { productSubServiceId: 999999999 }], ['option of another product (13 = product 23)', { productSubServiceId: 13 }],
  ];
  for (const [label, over] of cases) test(`timeslot create refused on QA product: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', `/excursions/setup/products/${QA_PRODUCT}/timeslots`, { data: slotBody(over) }); const t = await r.text();
    const id = r.status() < 300 ? idOf(t) : undefined; if (id) { slotIds.push(id); await api.raw('DELETE', `/excursions/setup/timeslots/${id}`); }
    note(`${label} -> ${r.status()} ${short(t)}`);
    expect(r.status(), 'never 500').toBeLessThan(500);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
  });
  test('the same slot (same start, same days) twice on one product: noted (duplicate?)', async ({ api }) => {
    const a = await api.raw('POST', `/excursions/setup/products/${QA_PRODUCT}/timeslots`, { data: slotBody({ startTime: '07:00:00', endTime: '08:00:00' }) }); const at = await a.text(); const ida = idOf(at); if (ida) slotIds.push(ida);
    const b = await api.raw('POST', `/excursions/setup/products/${QA_PRODUCT}/timeslots`, { data: slotBody({ startTime: '07:00:00', endTime: '08:00:00' }) }); const bt = await b.text(); const idb = b.status() < 300 ? idOf(bt) : undefined; if (idb) slotIds.push(idb);
    for (const id of [ida, idb]) if (id) await api.raw('DELETE', `/excursions/setup/timeslots/${id}`);
    note(`first -> ${a.status()}, duplicate -> ${b.status()} ${short(bt)}`);
    expect(a.status()).toBeLessThan(300); expect(b.status()).toBeLessThan(500);
  });
  test('timeslot writes on unknown ids: POST unknown product 404, PUT / DELETE unknown timeslot 404', async ({ api }) => {
    const bad: string[] = [];
    for (const [m, p, d] of [['POST', '/excursions/setup/products/999999999/timeslots', slotBody()], ['PUT', '/excursions/setup/timeslots/999999999', slotBody({ id: 999999999 })], ['DELETE', '/excursions/setup/timeslots/999999999']] as [string, string, any?][]) {
      const r = await api.raw(m, p, d ? { data: d } : {}); if (r.status() !== 404) bad.push(`${m} ${p} -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
  test('a timeslot on a REAL product with invalid input only (capacity -1) is refused and the product is unchanged', async ({ api }) => {
    const before = (await (await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/timeslots`)).json()).length;
    const r = await api.raw('POST', `/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/timeslots`, { data: slotBody({ capacity: -1 }) }); const t = await r.text();
    const id = r.status() < 300 ? idOf(t) : undefined; if (id) await api.raw('DELETE', `/excursions/setup/timeslots/${id}`);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${short(t)}`).toBe(true);
    expect((await (await api.get(`/excursions/setup/products/${REAL_EXC_WITH_SLOTS}/timeslots`)).json()).length).toBe(before);
  });
  test('broken bodies on timeslot create never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const raw of ['', '{', 'null', '[]', '"x"', '{"capacity":"x"}', '{"days":"x"}']) {
      const r = await api.raw('POST', `/excursions/setup/products/${QA_PRODUCT}/timeslots`, { data: raw, headers: { 'content-type': 'application/json' } }); const t = await r.text();
      if (r.status() < 300) { const id = idOf(t); if (id) { slotIds.push(id); await api.raw('DELETE', `/excursions/setup/timeslots/${id}`); } }
      if (r.status() >= 500 || r.status() < 300) bad.push(`${JSON.stringify(raw)} -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
});

// =====================================================================================================================
// ServiceCommercial reads (+ invalid writes)
// =====================================================================================================================
test.describe('Products API: service commercial reads', () => {
  test('hotel supplier 12: occupancies / meal plans / room categories / product options have the documented shape', async ({ api }) => {
    const occ = await (await api.get('/suppliers/12/service-types/1/occupancies')).json(); expect(occ.length).toBeGreaterThan(0);
    for (const o of occ) { expect(o.roomId).toBeGreaterThan(0); expect(o.total).toBe(o.adults + o.children + o.infants); expect(o.adults).toBeGreaterThanOrEqual(0); }
    const mp = await (await api.get('/suppliers/12/service-types/1/meal-plans')).json(); expect(mp.length).toBeGreaterThan(0);
    for (const m of mp) { expect(m.code).toBeTruthy(); if (m.isActive) expect(m.name, `active meal plan ${m.code} without a name`).toBeTruthy(); }
    note(`meal plans: ${mp.length} rows, ${mp.filter((m: any) => !m.isActive).length} inactive, empty names: ${mp.filter((m: any) => !m.name).map((m: any) => m.code).join(',')}`);
    expect(new Set(mp.map((m: any) => m.code)).size, 'meal plan codes unique').toBe(mp.length);
    const rc = await (await api.get('/suppliers/12/service-types/1/room-categories')).json(); expect(rc.length).toBeGreaterThan(0);
    for (const c of rc) { expect(c.supplierProductId).toBeGreaterThan(0); expect(c.name).toBeTruthy(); expect(c.childFrom).toBeLessThanOrEqual(c.childTo); }
    expect(rc.some((c: any) => c.supplierProductId === HOTEL)).toBe(true);
    expect((await api.get('/suppliers/12/service-types/1/product-options')).status()).toBe(200);
  });
  test('QA supplier 18 excursion: product options list the same products as the product list', async ({ api }) => {
    const po = await (await api.get('/suppliers/18/service-types/2/product-options')).json();
    const pr = await (await api.get('/suppliers/18/service-types/2/products')).json();
    expect(po.map((x: any) => x.supplierProductId).sort()).toEqual(pr.map((x: any) => x.id).sort());
  });
  test('BUG: unknown supplier -> 404 on every commercial read (meal-plans answers 200 with the company list)', async ({ api }) => {
    const bad: string[] = [];
    for (const k of ['occupancies', 'meal-plans', 'room-categories', 'product-options', 'contracts', 'allotments', 'promotions', 'products']) { const r = await api.get(`/suppliers/999999999/service-types/1/${k}`); if (r.status() !== 404) bad.push(`${k} -> ${r.status()}`); }
    expect(bad).toEqual([]);
  });
  test('BUG: unknown service type on a real supplier -> 404 (answers an empty 200)', async ({ api }) => {
    const res: string[] = [];
    for (const k of ['occupancies', 'meal-plans', 'room-categories', 'product-options']) { const r = await api.get(`/suppliers/12/service-types/999999999/${k}`); res.push(`${k} -> ${r.status()} ${short(await r.text(), 40)}`); }
    note(res.join(' | '));
    expect(res.filter(x => !/-> 404/.test(x)), 'unknown service type answered').toEqual([]);
  });
  test('odd ids (0, -1, text, huge) never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) for (const p of [`/suppliers/${b}/service-types/1/meal-plans`, `/suppliers/12/service-types/${b}/occupancies`]) { const r = await api.get(p); if (r.status() >= 500) bad.push(`${p} -> ${r.status()}`); }
    expect(bad).toEqual([]);
  });
  test('rate quote (read-only calculation) for hotel room 21, 2 nights, 1 adult: available, nights listed, total > 0', async ({ api }) => {
    const r = await api.raw('POST', '/suppliers/12/service-types/1/rate-quote', { data: { supplierProductId: HOTEL, mealPlanCode: 'BB', checkIn: D40, nights: 2, rooms: 1, adults: 1, childAges: [] } }); const t = await r.text();
    note(`rate-quote -> ${r.status()} ${short(t, 400)}`); expect(r.status(), short(t)).toBe(200);
    const j = JSON.parse(t);
    if (j.availability === 0 || j.availability === 'Available') { expect(j.total).toBeGreaterThan(0); expect(j.nights.length).toBe(2); expect(j.currencyCode).toBeTruthy(); }
    else expect(j.reason, 'not available needs a reason').toBeTruthy();
  });
  test('rate quote refused: 0 nights, -1 adults, 0 rooms, unknown product, bad date; never 500', async ({ api }) => {
    const b0 = { supplierProductId: HOTEL, mealPlanCode: 'BB', checkIn: D40, nights: 2, rooms: 1, adults: 1, childAges: [] };
    const bad: string[] = [];
    for (const [l, o] of [['0 nights', { nights: 0 }], ['-1 nights', { nights: -1 }], ['-1 adults', { adults: -1 }], ['0 rooms', { rooms: 0 }], ['unknown product', { supplierProductId: 999999999 }], ['bad date', { checkIn: 'abc' }], ['child age 99', { childAges: [99] }]] as [string, any][]) {
      const r = await api.raw('POST', '/suppliers/12/service-types/1/rate-quote', { data: { ...b0, ...o } }); const t = await r.text(); note(`${l} -> ${r.status()} ${short(t, 150)}`);
      const ok = isRefused(r.status()) || (r.status() === 200 && JSON.parse(t).availability !== 0 && JSON.parse(t).availability !== 'Available');
      if (!ok) bad.push(`${l} -> ${r.status()} ${short(t, 100)}`);
    }
    expect(bad).toEqual([]);
  });
  test('commercial writes with invalid input only (QA supplier 18 / unknown supplier) are refused, nothing created', async ({ api }) => {
    const before = (await (await api.get('/suppliers/18/service-types/2/contracts')).json()).length;
    const bad: string[] = [];
    for (const [l, p, d] of [
      ['contract on unknown supplier', '/suppliers/999999999/service-types/2/contracts', { supplierId: 999999999, serviceTypeId: 2, contractName: 'QA Auto API invalid', validFrom: '2027-01-01', validTo: '2027-12-31' }],
      ['contract valid-to before valid-from', '/suppliers/18/service-types/2/contracts', { supplierId: 18, serviceTypeId: 2, contractName: 'QA Auto API invalid', validFrom: '2027-12-31', validTo: '2027-01-01', rateBasis: 99 }],
      ['contract empty body', '/suppliers/18/service-types/2/contracts', {}],
      ['allotment empty body', '/suppliers/18/service-types/2/allotments', {}],
      ['allotment on unknown supplier', '/suppliers/999999999/service-types/2/allotments', { supplierId: 999999999, serviceTypeId: 2, allotmentName: 'QA Auto API invalid', validFrom: '2027-01-01', validTo: '2027-12-31' }],
      ['promotion empty body', '/suppliers/18/service-types/2/promotions', {}],
      ['promotion on unknown supplier', '/suppliers/999999999/service-types/2/promotions', { supplierId: 999999999, serviceTypeId: 2, promotionName: 'QA Auto API invalid' }],
    ] as [string, string, any][]) {
      const r = await api.raw('POST', p, { data: d }); const t = await r.text(); note(`${l} -> ${r.status()} ${short(t, 120)}`);
      if (!isRefused(r.status())) bad.push(`${l} -> ${r.status()} ${short(t, 80)}`);
      // safety: switch off anything that slipped through
      const id = r.status() < 300 ? idOf(t) : undefined;
      if (id && /contracts/.test(p)) await api.raw('DELETE', `/suppliers/services/contracts/${id}`);
      if (id && /allotments/.test(p)) await api.raw('POST', `/suppliers/services/allotments/${id}/deactivate`);
      if (id && /promotions/.test(p)) await api.raw('POST', `/suppliers/services/promotions/${id}/deactivate`);
    }
    expect((await (await api.get('/suppliers/18/service-types/2/contracts')).json()).length).toBe(before);
    expect(bad).toEqual([]);
  });
});

// =====================================================================================================================
// Internal (service-to-service) endpoints: must be refused for anon AND the company admin
// =====================================================================================================================
test.describe('Products API: internal endpoints are refused for anonymous and for the company admin', () => {
  const INTERNAL: [string, string, any][] = [
    ['POST', '/internal/bookings', { agentId: 0, services: [], travellers: [] }],
    ['POST', '/internal/allotment-holds', { reference: 'QA-AUTO-API-NOPE', lines: [] }],
    ['POST', '/internal/allotment-holds/QA-AUTO-API-NOPE/release', {}],
    ['POST', '/internal/reservations/999999999/amendments', { agentId: 0, changes: [], quoteAmount: 0 }],
    ['POST', '/internal/agents/999999999/image', { multipart: { file: { name: 'qa.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') } } }],
    ['DELETE', '/internal/agents/999999999/image', undefined],
  ];
  for (const [m, p, d] of INTERNAL) {
    test(`${m} ${p}: anonymous -> 401, company admin -> 401/403 (never 2xx, never 500)`, async ({ api, anon }) => {
      const o = d === undefined ? {} : d.multipart ? { multipart: d.multipart } : { data: d };
      const a = await anon.raw(m, p, o); const ad = await api.raw(m, p, o);
      const at = await ad.text();
      note(`anon -> ${a.status()}; admin -> ${ad.status()} ${short(at, 120)}`);
      expect(a.status(), 'anonymous').toBe(401);
      expect([401, 403], `company admin got HTTP ${ad.status()} ${short(at)}`).toContain(ad.status());
    });
  }
  test('a made-up internal key header does not open them', async ({ api }) => {
    const bad: string[] = [];
    for (const h of [{ 'X-Internal-Key': 'qa-nope' }, { 'X-Api-Key': 'qa-nope' }, { 'X-Service-Token': 'qa-nope' }] as Record<string, string>[]) {
      const r = await api.raw('POST', '/internal/bookings', { data: { agentId: 0 }, headers: h }); if (![401, 403].includes(r.status())) bad.push(`${Object.keys(h)[0]} -> ${r.status()}`);
    }
    expect(bad).toEqual([]);
  });
});
