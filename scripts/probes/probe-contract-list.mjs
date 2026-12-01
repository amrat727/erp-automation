// Helper (not a test): READ-ONLY - every contract (supplier, product, status, active, dates) from the Contracts list screen
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
let base = '', listUrl = '';
page.on('request', r => { const u = r.url(); const i = u.indexOf('pilottest'); if (i > 0) { if (!base) base = u.slice(0, u.indexOf('/', i)); if (/contract/i.test(u) && r.method() === 'GET' && !listUrl) listUrl = u.slice(base.length); } });
await page.goto('/contracts'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2000);
console.log('list API:', listUrl);
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
console.log('headers:', JSON.stringify((await page.locator('main thead th').allInnerTexts()).map(clean)));
const get = p => page.evaluate(async ([b, p]) => { const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const r = await fetch(b + p, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } }); return r.json(); }, [base, p]);
const url = listUrl.replace(/pageSize=\d+/, 'pageSize=200').replace(/([?&])page=\d+/, '$1page=1');
const j = await get(url.includes('pageSize') ? url : url + (url.includes('?') ? '&' : '?') + 'pageSize=200');
const items = Array.isArray(j) ? j : (j.items || j.data || []);
console.log('contracts:', items.length, 'keys:', Object.keys(items[0] || {}).join(','));
for (const c of items.filter(c => !/QA Auto/i.test(c.name || ''))) console.log(JSON.stringify([c.id, c.supplierId, c.supplierName, c.serviceTypeName ?? c.productName ?? c.supplierTypeName, c.name, c.status ?? c.statusName, c.isActive, (c.validFrom || '').slice(0, 10), (c.validTo || '').slice(0, 10), c.currencyCode]));
await browser.close();
