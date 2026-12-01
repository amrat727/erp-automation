// Retest 27 Nov 2026 (READ-ONLY): Dashboard Quotations (KAN-168), Look-to-book (KAN-170), Allotments "Active holds"
// list (KAN-175) and Partners "Supply by product" vs approved, active suppliers' services (KAN-172).
//   node scripts/probes/rt27-dashboard2.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const D = 'screenshots/rt27';
const apis = [];
page.on('response', async r => { if (/pilottest|nexgenpilot/.test(r.url()) && /dashboard|look|quot|search-log|insight/i.test(r.url()) && r.request().method() === 'GET') apis.push(`${r.status()} ${r.url().replace(/^https:\/\/[^/]+/, '')} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
await page.goto('/dashboard'); await page.getByText(/^Overview$/).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(4000);
const tab = async t => { await page.getByRole('tab', { name: new RegExp('^' + t) }).first().click().catch(() => page.getByText(t, { exact: true }).first().click()); };
for (const t of []) {
  await tab(t); await page.waitForTimeout(15000);
  console.log(`\n=== ${t}: ${clean(await page.locator('main').innerText()).replace(/^.*?Feedback /, '').slice(0, 1500)}`);
  await page.screenshot({ path: `${D}/dashboard-${t.toLowerCase().replace(/\W+/g, '-')}-2.png`, fullPage: true });
}
/* allotments done */ if (false) {
await page.getByText(/^Active holds$/).first().click().catch(() => {}); await page.waitForTimeout(2500);
const t = '';
console.log('\n=== Allotments active holds list:', (t.match(/Active holds.{0,1500}/g) || []).at(-1));
await page.screenshot({ path: `${D}/dashboard-active-holds.png`, fullPage: false }); }
console.log('\napis:', apis.slice(-8).join('\n'));

// KAN-172: approved + active suppliers by services offered
const sup = await page.evaluate(async () => {
  const host = [...performance.getEntriesByType('resource')].map(e => e.name).find(u => /pilottest/.test(u));
  const base = host.slice(0, host.indexOf('/', host.indexOf('pilottest')));
  const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const get = async p => (await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } })).json();
  const list = await get('/suppliers?page=1&pageSize=200');
  const items = list.items || list.data || list;
  const out = [];
  for (const s of items) {
    const d = await get(`/suppliers/${s.id}`);
    out.push({ name: d.name, status: d.status, active: d.isActive, products: (Array.isArray(d.supplierProducts) ? d.supplierProducts : Object.values(d.supplierProducts || {}).flat()).map(p => typeof p === 'object' ? (p.productName || p.name || p.serviceTypeName || JSON.stringify(p).slice(0, 60)) : String(p)), raw: JSON.stringify(d.supplierProducts).slice(0, 200) });
  }
  return out;
});
const ok = sup.filter(s => s.status === 1 && s.active);
const count = {};
for (const s of ok) for (const p of s.products) count[p] = (count[p] || 0) + 1;
console.log('\nKAN-172 approved+active suppliers:', ok.length, '| by service:', JSON.stringify(count));
console.log(sup.map(s => `${s.name} [status ${s.status}, active ${s.active}]: ${s.raw}`).join('\n'));
await browser.close();
