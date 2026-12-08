// 7 Dec 2026 (READ ONLY): current Accounts data - groups, chart of accounts, taxes, tax details, exchange types/rates, settings, periods, branches, departments, journals, invoices.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/accountingsettings'); await page.waitForTimeout(9000);
const out = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const h = { Authorization: 'Bearer ' + tok };
  const R = {};
  for (const p of ['/accounts/accountgroup?Page=1&PageSize=500', '/accounts/chartofaccounts?Page=1&PageSize=500', '/accounts/tax?Page=1&PageSize=500', '/accounts/taxdetail?Page=1&PageSize=500', '/accounts/exchangetypes?Page=1&PageSize=50', '/accounts/exchangerates?Page=1&PageSize=50', '/accounts/settings', '/accounts/periods?year=2026', '/core/accounts/branches?Page=1&PageSize=50', '/core/accounts/departments?Page=1&PageSize=50', '/accounts/journals?Page=1&PageSize=20', '/accounts/agent-invoices?Page=1&PageSize=20', '/accounts/supplier-invoices?Page=1&PageSize=20', '/accounts/recurring-journals?Page=1&PageSize=20', '/accounts/reports/trial-balance', '/core/lookups/currencies?take=200']) {
    const r = await fetch(base + p, { headers: h }); R[p] = r.status + ' ' + (await r.text()).slice(0, 2500);
  }
  return R;
});
for (const [k, v] of Object.entries(out)) console.log('## ' + k + '\n' + v + '\n');
await browser.close();
