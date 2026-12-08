// 7 Dec 2026 (READ-ONLY): agent product access lists and product type lookups (ids for Hotel / Activity / Transfer).
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
for (const p of ['/agent/agents/1/products', '/agent/agents/525/products', '/lookups/product-types', '/core/product-types', '/supplier/product-types']) { const id = p; const s = '';
  const t0 = Date.now(); let st, body;
  try { const r = await page.request.fetch(base + id, { headers: { authorization: auth }, timeout: 90000 }); st = r.status(); body = (await r.text()).slice(0, 700); } catch (e) { st = 'ERR ' + String(e).slice(0, 80); }
  console.log(id, s, st, (Date.now() - t0) + 'ms', body);
}
await browser.close();
