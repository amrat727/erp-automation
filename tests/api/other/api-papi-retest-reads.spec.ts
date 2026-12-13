import { test, expect, rows } from '../_helpers/api-fixtures';

/*
 * Retest of open PAPI bugs that can be checked WITHOUT saving anything (safe on DMC, real data).
 * Only GET calls, plus price calculations (POST /contracted/price) and searches (POST /hotel|activity/search),
 * which save nothing. Each test expects the FIXED behaviour: a pass = fixed, a fail = still open.
 * Bugs that need writes (wrong data that would be saved if the bug is still there) are NOT here.
 */
const U = 999999999;
const note = (d: string) => test.info().annotations.push({ type: 'note', description: d });
const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const D40 = day(40), D42 = day(42);
const EXC_SUPPLIER = 405, HOTEL_SUPPLIER = 403;   // DMC: Arabian Dunes (Desert Safari), Rove Downtown

let agentId = 0, exc = 0, hotel = 0;
/** first product of a supplier that the contracted price endpoint prices (calculation only, max 6 tries) */
async function pricedProduct(api: any, supplierId: number, extra: object) {
  const list = rows(await (await api.get(`/suppliers/${supplierId}/products`)).json());
  for (const p of list.slice(0, 6)) {
    const id = p.id ?? p.supplierProductId;
    const r = await api.raw('POST', '/contracted/price', { data: { supplierProductId: id, serviceDate: D40, adults: 2, childAges: [], infants: 0, ...extra } });
    if (r.status() === 200 && (await r.json()).available) return id as number;
  }
  return 0;
}
test.beforeAll(async ({ api }) => {
  const ag = rows(await (await api.get('/agent/agents?page=1&pageSize=1000')).json()).find((a: any) => a.status === 1 && a.isActive);
  agentId = ag?.agentId ?? ag?.id ?? 0;
  exc = await pricedProduct(api, EXC_SUPPLIER, {});
  hotel = await pricedProduct(api, HOTEL_SUPPLIER, { nights: 2, adults: 1, rooms: 1 });
});

test.describe('Open PAPI bugs - read-only retest', () => {
  test('PAPI-44: sub-resources of a supplier that does not exist answer 404', async ({ api }) => {
    const got: string[] = [];
    for (const s of ['currencies', 'contacts', 'addresses', 'documents']) { const st = (await api.get(`/supplier/suppliers/${U}/${s}`)).status(); got.push(`${s} ${st}`); }
    note(got.join(', '));
    expect(got.filter(g => !g.endsWith(' 404')), 'should all be 404').toEqual([]);
  });

  test('PAPI-137: meal plans of an unknown supplier, and an unknown service type on a real supplier, answer 404', async ({ api }) => {
    const got: string[] = [];
    got.push(`unknown supplier meal-plans ${(await api.get(`/suppliers/${U}/service-types/1/meal-plans`)).status()}`);
    for (const s of ['occupancies', 'meal-plans', 'room-categories', 'product-options']) got.push(`supplier ${HOTEL_SUPPLIER} unknown type ${s} ${(await api.get(`/suppliers/${HOTEL_SUPPLIER}/service-types/${U}/${s}`)).status()}`);
    note(got.join(', '));
    expect(got.filter(g => !g.endsWith(' 404')), 'should all be 404').toEqual([]);
  });

  test('PAPI-136: excursion availability with from after to, or with no dates, gives no rows dated 0001', async ({ api }) => {
    const prods = rows(await (await api.get('/excursions/setup/products')).json());
    let pid = 0;
    for (const p of prods.slice(0, 10)) { const id = p.id ?? p.supplierProductId; const ts = await api.get(`/excursions/setup/products/${id}/timeslots`); if (ts.status() === 200 && rows(await ts.json()).length) { pid = id; break; } }
    test.skip(!pid, 'no DMC excursion product with timeslots');
    const back = await api.get(`/excursions/setup/products/${pid}/availability?from=${D42}&to=${D40}`); const bj = await back.json().catch(() => null);
    const none = await api.get(`/excursions/setup/products/${pid}/availability`); const nt = await none.text();
    note(`product ${pid}: from>to -> ${back.status()} ${Array.isArray(bj) ? bj.length + ' rows' : ''}; no dates -> ${none.status()} ${nt.slice(0, 120)}`);
    expect(back.status() === 400 || (Array.isArray(bj) && bj.length === 0), 'from after to: 400 or empty').toBe(true);
    expect(nt, 'no dates: never year 0001').not.toContain('0001-01-01');
  });

  test('PAPI-140: bank reconciliation and revaluation preview without a date never show 0001-01-01', async ({ api }) => {
    const coa = await (await api.get('/accounts/chartofaccounts')).json(); const flat: any[] = [];
    const walk = (l: any[]) => { for (const a of l) { flat.push(a); if (a.children) walk(a.children); } }; walk(rows(coa).length ? rows(coa) : coa);
    const bank = flat.find((a: any) => String(a.code ?? a.accountCode) === '1110');
    const br = await api.get(`/accounts/bank-reconciliation?accountId=${bank?.id}`); const bt = await br.text();
    const rv = await api.get('/accounts/revaluation/preview'); const rt = await rv.text();   // GET preview only - nothing is posted
    note(`bank reconciliation ${br.status()} ${bt.slice(0, 120)} | revaluation preview ${rv.status()} ${rt.slice(0, 120)}`);
    expect(bt, 'bank reconciliation').not.toContain('0001-01-01');
    expect(rt, 'revaluation preview').not.toContain('0001-01-01');
  });

  test('PAPI-145: moderation messages of a conversation that does not exist answer 404', async ({ api }) => {
    const r = await api.get(`/chat/moderation/conversations/${U}/messages`); note(`${r.status()} ${(await r.text()).slice(0, 120)}`);
    expect(r.status()).toBe(404);
  });

  test('PAPI-157: the reverse exchange rate is the inverse of the main rate', async ({ api }) => {
    const ex = await (await api.get('/accounts/exchangetypes')).json(); const t = (rows(ex).length ? rows(ex) : ex)[0].id;
    const a = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${t}&from=USD&to=AED&date=${day(0)}`)).json();
    const b = await (await api.get(`/accounts/exchangerates/resolve?exchangeTypeId=${t}&from=AED&to=USD&date=${day(0)}`)).json();
    note(`USD->AED ${JSON.stringify(a)} | AED->USD ${JSON.stringify(b)}`);
    expect(Number(a.rate) * Number(b.rate), 'rate x reverse rate = 1 (to 6 decimals)').toBeCloseTo(1, 6);
  });

  test('PAPI-134: contracted price refuses an agent that does not exist (calculation only)', async ({ api }) => {
    test.skip(!exc, 'no priced DMC excursion product found');
    const r = await api.raw('POST', '/contracted/price', { data: { supplierProductId: exc, serviceDate: D40, adults: 2, childAges: [], infants: 0, agentId: U } }); const t = await r.text();
    note(`product ${exc}: ${r.status()} ${t.slice(0, 150)}`);
    expect([400, 404], 'unknown agent must be refused').toContain(r.status());
  });

  test('PAPI-135: contracted price refuses infants -1 and a hotel with 0 rooms (calculation only)', async ({ api }) => {
    test.skip(!exc || !hotel, 'no priced DMC excursion / hotel product found');
    const a = await api.raw('POST', '/contracted/price', { data: { supplierProductId: exc, serviceDate: D40, adults: 2, childAges: [], infants: -1 } });
    const b = await api.raw('POST', '/contracted/price', { data: { supplierProductId: hotel, serviceDate: D40, nights: 2, adults: 1, childAges: [], rooms: 0 } });
    note(`infants -1 (product ${exc}) -> ${a.status()}; rooms 0 (product ${hotel}) -> ${b.status()}`);
    expect([a.status(), b.status()], 'both must be 400').toEqual([400, 400]);
  });

  test('PAPI-158: unrealistic input is refused - 99 adults, 365 nights, child age 99 (searches and calculations only)', async ({ api }) => {
    const Q = `?agentId=${agentId}&currency=AED`; const got: string[] = [];
    const hotelBody = (over: object = {}) => ({ cityCode: 'DXB', checkIn: D40, checkOut: D42, guestNationality: 'AE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], ...over });
    got.push(`hotel 99 adults ${(await api.raw('POST', '/hotel/search' + Q, { data: hotelBody({ rooms: [{ adults: 99, children: 0, childrenAges: [] }] }) })).status()}`);
    got.push(`hotel 365 nights ${(await api.raw('POST', '/hotel/search' + Q, { data: hotelBody({ checkOut: day(405) }) })).status()}`);
    got.push(`activity 99 adults ${(await api.raw('POST', '/activity/search' + Q, { data: { cityCode: 'DXB', date: D40, travelers: { adults: 99, children: 0, childrenAges: [] } } })).status()}`);
    if (exc) {
      got.push(`price child age 99 ${(await api.raw('POST', '/contracted/price', { data: { supplierProductId: exc, serviceDate: D40, adults: 2, childAges: [99], infants: 0 } })).status()}`);
      got.push(`price 99 adults ${(await api.raw('POST', '/contracted/price', { data: { supplierProductId: exc, serviceDate: D40, adults: 99, childAges: [], infants: 0 } })).status()}`);
    }
    note(got.join(', '));
    expect(got.filter(g => !g.endsWith(' 400')), 'should all be 400').toEqual([]);
  });

  test('PAPI-23 (data only): who created the existing Flex rows', async ({ api }) => {
    const seen: string[] = [];
    for (let i = 1; i <= 10; i++) { const r = await api.get(`/core/application/flex-id/${i}`); if (r.status() !== 200) continue; for (const x of rows(await r.json()).slice(0, 3)) seen.push(`flex${i}#${x.id}: createdBy ${x.createdBy}`); }
    note(seen.join(', ') || 'no flex rows');
    // Can only show old data: a new row would have to be saved to prove the fix. Recorded, not failed.
  });
});
