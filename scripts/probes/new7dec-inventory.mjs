// 7 Dec 2026 (READ ONLY): what the NEW company already holds. Run with SESSION_FILE=playwright/.auth/new-session.json
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/dashboard'); await page.waitForTimeout(9000);
const out = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const R = {};
  const paths = ['/core/company', '/core/lookups/currencies?take=500', '/core/lookups/branches?take=200', '/core/lookups/departments?take=200', '/core/lookups/states?take=200', '/core/lookups/cities?take=500', '/core/lookups/suppliers?take=200',
    '/accounts/accountgroup?Page=1&PageSize=200', '/accounts/chartofaccounts?Page=1&PageSize=200', '/accounts/tax?Page=1&PageSize=200', '/accounts/exchangetypes?Page=1&PageSize=50', '/accounts/exchangerates?Page=1&PageSize=50', '/accounts/settings', '/accounts/periods?year=2026',
    '/core/accounts/branches?Page=1&PageSize=50', '/core/accounts/departments?Page=1&PageSize=50'];
  for (const p of paths) { const r = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } const items = Array.isArray(j) ? j : j?.items; R[p] = r.status + ' ' + (items ? `count ${items.length}${j.totalCount != null ? ' total ' + j.totalCount : ''}: ` + JSON.stringify(items.slice(0, 40).map(x => x.code ? x.code + ' ' + (x.name ?? '') : x.name ?? x.label ?? x)).slice(0, 900) : JSON.stringify(j).slice(0, 900)); }
  return { R, menu: document.querySelector('nav, aside')?.innerText?.replace(/\s+/g, ' ').slice(0, 1500), base };
});
console.log('API base', out.base); for (const [k, v] of Object.entries(out.R)) console.log('## ' + k + '\n' + v);
console.log('## MENU', out.menu);
await browser.close();
