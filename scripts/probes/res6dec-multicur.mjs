// 6 Dec 2026 (READ-ONLY): multi-currency for agents - agents with more than one currency, their wallets, company exchange rates, reservation currency options, Product Search currency. GET only; dialogs closed with Cancel.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/agents'); await page.waitForTimeout(8000);
const r = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const g = async p => { const x = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } }); try { return await x.json(); } catch { return x.status; } };
  const out = { multi: [] };
  for (const id of [1, 2, 3, 4, 5, 6, 7, 42]) { const w = await g('/agent/agents/' + id + '/wallet'); if (Array.isArray(w)) out.multi.push({ id, cur: w.map(c => `${c.code} limit ${c.creditLimit} avail ${c.availableCredit} wallet ${c.walletBalance} default ${c.isDefault} rateMissing ${c.creditRateMissing}`) }); }
  out.rates = await g('/core/exchange-rates?Page=1&PageSize=50');
  out.rates2 = typeof out.rates === 'number' ? await g('/accounts/exchange-rates?Page=1&PageSize=50') : null;
  out.r22 = await g('/reservations/22'); out.r22s = await g('/reservations/22/statement');
  return out;
});
console.log('AGENT WALLETS:', JSON.stringify(r.multi));
console.log('RATES:', JSON.stringify(r.rates).slice(0, 1200));
if (r.rates2) console.log('RATES2:', JSON.stringify(r.rates2).slice(0, 1200));
console.log('RES 22 (USD):', JSON.stringify({ ref: r.r22.ref, cur: r.r22.currencyCode, agent: r.r22.agentName, exch: r.r22.exchangeTypeName, status: r.r22.status?.name }), JSON.stringify(r.r22s?.totals));
await page.goto('/agents/6/overview'); await page.waitForTimeout(8000);
await page.getByRole('tab', { name: 'Financials', exact: true }).first().click(); await page.waitForTimeout(4000);
const t = clean(await page.locator('main').innerText()); console.log('AGENT 6 FINANCIALS:', t.slice(t.indexOf('Currencies'), t.indexOf('Currencies') + 700));
await page.screenshot({ path: 'screenshots/res6dec/agent6-currencies.png' });
await page.getByRole('button', { name: 'Add Currency' }).first().click().catch(() => {}); await page.waitForTimeout(2500);
const d = page.locator('.MuiDialog-paper:visible').last(); if (await d.count()) { console.log('ADD CURRENCY:', clean(await d.innerText()).slice(0, 800)); await d.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape')); }
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
