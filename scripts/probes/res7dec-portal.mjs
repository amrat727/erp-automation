// 7 Dec 2026 (READ-ONLY): a B2B-portal booking as the ERP sees it - reservation, itinerary, statement, transactions,
// audit, amendments.   node scripts/probes/res7dec-portal.mjs 331
import { open } from '../lib/probe-lib.mjs';
const IDS = process.argv.slice(2).map(Number);
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const get = async p => { const r = await page.request.fetch(base + p, { headers: { authorization: auth } }); const t = await r.text(); try { return { s: r.status(), j: JSON.parse(t) }; } catch { return { s: r.status(), j: t.slice(0, 300) }; } };
const j = (x, n = 1500) => JSON.stringify(x).slice(0, n);
for (const id of IDS) {
  console.log(`\n===== reservation ${id}`);
  for (const p of [`/reservations/${id}`, `/reservations/${id}/itinerary`, `/reservations/${id}/statement`, `/reservations/${id}/transactions`, `/reservations/${id}/travellers`, `/reservations/${id}/pricing`])
    { const r = await get(p); console.log(p, r.s, j(r.j, 2500)); }
  const a = await get(`/core/audit?entityName=Reservation&entityId=${id}&includeChildren=true&Page=1&PageSize=100`);
  console.log('audit', a.s, (a.j.items || []).map(x => `${x.timestamp || x.createdAt} ${x.action || x.type} ${x.entityName} ${x.userName || x.user || ''}`).join(' | ').slice(0, 1500));
}
const am = await get('/reservation-amendments?take=100');
const items = am.j?.items ?? am.j ?? [];
console.log('\namendments', am.s, Array.isArray(items) ? items.length : j(am.j, 300));
if (Array.isArray(items)) for (const x of items.filter(x => IDS.includes(x.reservationId) || IDS.some(i => j(x).includes(`"${String(i).padStart(6, '0')}"`)))) console.log(j(x, 800));
await browser.close();
