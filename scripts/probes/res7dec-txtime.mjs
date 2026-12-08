// 7 Dec 2026 (READ-ONLY): how long GET /reservations/{id}/transactions and /statement take on bookings that had an overpayment (281, 285) vs not (284).
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
for (const id of [284, 285, 281]) for (const s of ['transactions', 'statement']) {
  const t0 = Date.now(); let st, body;
  try { const r = await page.request.fetch(`${base}/reservations/${id}/${s}`, { headers: { authorization: auth }, timeout: 90000 }); st = r.status(); body = (await r.text()).slice(0, 160); } catch (e) { st = 'ERR ' + String(e).slice(0, 80); }
  console.log(id, s, st, (Date.now() - t0) + 'ms', body);
}
await browser.close();
