// 7 Dec 2026 (WRITES on QA booking 000287 only): the service status board (ids), then cancel the QA line(s) and the reservation left Pending by booking-edit run edit2.
import { open } from '../lib/probe-lib.mjs';
const ID = Number(process.argv[2] || 287);
const { browser, page } = await open({ log: [], allowWrites: true });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const call = async (m, p, data) => { const r = await page.request.fetch(base + p, { method: m, data, headers: { authorization: auth, 'content-type': 'application/json' } }); return { s: r.status(), t: (await r.text()).slice(0, 600) }; };
const res = JSON.parse((await call('GET', `/reservations/${ID}`)).t.length ? (await page.request.fetch(base + `/reservations/${ID}`, { headers: { authorization: auth } }).then(r => r.text())) : '{}');
if (!String(res.name || '').startsWith('QA Auto Lead')) { console.log('NOT a QA booking, stop:', res.name); process.exit(1); }
console.log('board', (await call('GET', `/reservations/${ID}/itinerary/status/board`)).t);
const items = JSON.parse(await page.request.fetch(base + `/reservations/${ID}/itinerary`, { headers: { authorization: auth } }).then(r => r.text()));
const ids = items.filter(x => !/Cancel/.test(x.status?.name)).map(x => x.id);
for (const statusId of [7, 6, 8, 2]) {
  const p = await call('PUT', `/reservations/${ID}/itinerary/status`, { itemIds: ids, statusId, preview: true });
  console.log('preview statusId', statusId, p.s, p.t.slice(0, 250));
  if (p.s < 300 && /Cancel/i.test(p.t)) { console.log('apply', (await call('PUT', `/reservations/${ID}/itinerary/status`, { itemIds: ids, statusId, preview: false, confirmSupplierCancellations: true, note: 'QA Auto cleanup' })).t.slice(0, 250)); break; }
}
console.log('reservation cancel', (await call('PUT', `/reservations/${ID}/status`, { statusId: 2 })).s);
const after = JSON.parse(await page.request.fetch(base + `/reservations/${ID}`, { headers: { authorization: auth } }).then(r => r.text()));
console.log('now', after.status?.name, JSON.parse(await page.request.fetch(base + `/reservations/${ID}/itinerary`, { headers: { authorization: auth } }).then(r => r.text())).map(x => x.id + ' ' + x.status?.name));
await browser.close();
