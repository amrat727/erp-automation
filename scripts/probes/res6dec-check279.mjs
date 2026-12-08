// 6 Dec 2026 (READ-ONLY): state left by money run 3 - reservation 279 status, its transactions, its agent status; screenshot of Accounting > Transactions. GET only.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const id = Number(process.argv[2] || 279);
await page.goto('/reservations/' + id); await page.waitForTimeout(9000);
const r = await page.evaluate(async (id) => { const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const g = async p => (await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } })).json();
  const res = await g('/reservations/' + id); const tx = await g('/reservations/' + id + '/transactions'); const ag = await g('/agent/agents/' + res.agentId);
  return { ref: res.ref, name: res.name, status: res.status?.name, agentId: res.agentId, agent: ag.name, agentStatus: ag.status?.name ?? ag.statusName ?? ag.status, tx }; }, id);
console.log(JSON.stringify(r).slice(0, 2000));
await page.getByRole('tab', { name: /^Accounting/ }).click(); await page.waitForTimeout(3000);
await page.locator('main').getByRole('tab', { name: /^Transactions/ }).click(); await page.waitForTimeout(3000);
const t = (await page.locator('main').innerText()).replace(/\s+/g, ' '); console.log('UI:', t.slice(t.indexOf('Receivable'), t.indexOf('Receivable') + 900));
await page.screenshot({ path: `screenshots/res6dec/overpay-${id}-transactions.png` });
await page.locator('main').getByRole('tab', { name: /^Receivable/ }).click(); await page.waitForTimeout(2500);
await page.screenshot({ path: `screenshots/res6dec/overpay-${id}-receivable.png` });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
