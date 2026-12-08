// 7 Dec 2026 (READ-ONLY): status of the QA reservations made by booking-edit runs (ids from argv, default 300-320) and their lines.
import { open } from '../lib/probe-lib.mjs';
const from = Number(process.argv[2] || 300), to = Number(process.argv[3] || 320);
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const get = async p => { const r = await page.request.fetch(base + p, { headers: { authorization: auth } }); return r.status() < 300 ? JSON.parse(await r.text() || 'null') : null; };
for (let id = from; id <= to; id++) {
  const r = await get(`/reservations/${id}`); if (!r) continue;
  const lines = (await get(`/reservations/${id}/itinerary`)) || [];
  console.log(id, r.name, '|', r.status?.name, '| agent', r.agentId, '| lines', lines.map(x => x.id + ':' + x.status?.name + (x.isActive === false ? '(removed)' : '')).join(', '));
}
await browser.close();
