// 7 Dec 2026 (READ-ONLY): where did transfer booking PT261206-2XNASR (POST /transfer/book for agent 543) go?
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
for (const p of ['/reservations?Page=1&PageSize=5&Search=PT261206-2XNASR', '/reservations?Page=1&PageSize=5&SearchTerm=PT261206-2XNASR', '/reservations?Page=1&PageSize=5&AgentId=543', '/reservations?Page=1&PageSize=3&SortBy=id&SortDirection=desc', '/reservations/304', '/reservations/305', '/agent/agents/543/wallet/ledger']) { const id = p; const s = '';
  const t0 = Date.now(); let st, body;
  try { const r = await page.request.fetch(base + id, { headers: { authorization: auth }, timeout: 90000 }); st = r.status(); body = (await r.text()).slice(0, 900); } catch (e) { st = 'ERR ' + String(e).slice(0, 80); }
  console.log(id, s, st, (Date.now() - t0) + 'ms', body);
}
await browser.close();
