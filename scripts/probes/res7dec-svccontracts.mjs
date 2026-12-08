// 7 Dec 2026 (READ-ONLY): service contracts 15 (DXB shuttle) and 2 (Desert Safari?) - rate basis / per-person prices.
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
for (const p of ['/suppliers/services/contracts/15', '/suppliers/services/contracts/2']) { const id = p; const s = '';
  const t0 = Date.now(); let st, body;
  try { const r = await page.request.fetch(base + id, { headers: { authorization: auth }, timeout: 90000 }); st = r.status(); body = (await r.text()).slice(0, 3000); } catch (e) { st = 'ERR ' + String(e).slice(0, 80); }
  console.log(id, s, st, (Date.now() - t0) + 'ms', body);
}
await browser.close();
