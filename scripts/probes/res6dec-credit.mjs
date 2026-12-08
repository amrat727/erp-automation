// 6 Dec 2026 (READ-ONLY): does a booking use the agent credit? Agent 1 (Sahil Chauhan, booking 000003 "AED 672.00 on credit line") and QA agent 517 (run money1, booking 000278 cancelled). GET only.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/agents/1/overview'); await page.waitForTimeout(8000);
await page.getByRole('tab', { name: 'Financials', exact: true }).first().click(); await page.waitForTimeout(4000);
const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
console.log('AGENT 1 FINANCIALS:', t.slice(t.indexOf('Currencies'), t.indexOf('Currencies') + 500));
const r = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot';
  const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const g = async p => { const x = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } }); return x.status + ' ' + (await x.text()).slice(0, 1500); };
  return { w1: await g('/agent/agents/1/wallet'), l1: await g('/agent/agents/1/wallet/ledger'), w517: await g('/agent/agents/517/wallet'), l517: await g('/agent/agents/517/wallet/ledger'), r278: await g('/reservations/278'), s3: await g('/reservations/3/statement') };
});
for (const [k, v] of Object.entries(r)) console.log(k + ':', v.replace(/\s+/g, ' ').slice(0, 1200));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
