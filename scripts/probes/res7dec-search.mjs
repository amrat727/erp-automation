// 7 Dec 2026 (READ-ONLY): hotel / activity / transfer search API for Dubai (future + past dates) -> offer shape, supplierProductId for the booking-edit e2e. Only /search POSTs pass probe-lib.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const call = async (m, p, data) => { const r = await page.request.fetch(base + p, { method: m, data, headers: { authorization: auth, 'content-type': 'application/json' } }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status(), j }; };
const cities = await call('GET', '/core/cities?search=Dubai&Page=1&PageSize=5'); console.log('cities', cities.s, JSON.stringify(cities.j).slice(0, 300));
const q = '?agentId=1&currency=AED';
const short = o => String(JSON.stringify(o)).slice(0, 700);
for (const [label, ci, co] of [['future', '2027-02-04', '2027-02-07'], ['past', '2026-11-20', '2026-11-22'], ['today', '2026-12-07', '2026-12-08']]) {
  const h = await call('POST', '/hotel/search' + q, { cityCode: 'DXB', checkIn: ci, checkOut: co, guestNationality: 'AE', rooms: [{ adults: 2, children: 0, childrenAges: [] }] });
  const list = h.j?.hotels || h.j?.items || h.j?.results || h.j;
  console.log(`HOTEL ${label} ${h.s} keys=${Object.keys(h.j || {}).join(',')} n=${Array.isArray(list) ? list.length : '?'} first=${short(Array.isArray(list) ? list[0] : h.j)}`);
}
for (const [label, d] of [['future', '2027-02-05'], ['past', '2026-11-20']]) {
  const a = await call('POST', '/activity/search' + q, { cityCode: 'DXB', date: d, travelers: { adults: 2, childAges: [], infants: 0 } });
  console.log(`ACTIVITY ${label} ${a.s} ${short(a.j)}`);
  const t = await call('POST', '/transfer/search' + q, { cityCode: 'DXB', date: d, direction: 'Arrival', adults: 2, childAges: [], infants: 0 });
  console.log(`TRANSFER ${label} ${t.s} ${short(t.j)}`);
}
console.log('BLOCKED', JSON.stringify(log));
await browser.close();
