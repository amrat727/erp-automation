// Helper (not a test): READ-ONLY - the supplier fields behind Online / Ad-hoc / status for suppliers 47, 18, 10 and 2 more
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
let base = '';
page.on('request', r => { const u = r.url(); const i = u.indexOf('pilottest'); if (i > 0 && !base) base = u.slice(0, u.indexOf('/', i)); });
await page.goto('/suppliers'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
const get = p => page.evaluate(async ([b, p]) => { const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const r = await fetch(b + p, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } }); return r.json(); }, [base, p]);
for (const id of [47, 18, 10]) {
  const s = await get('/suppliers/' + id);
  const keep = Object.fromEntries(Object.entries(s).filter(([k]) => /online|adhoc|ad_hoc|status|active|approval|portal|b2b|b2c|channel|chain|currency|services?|products?|type/i.test(k)));
  console.log(id, s.name, JSON.stringify(keep));
}
const list = await get('/suppliers?pageSize=100');
const items = Array.isArray(list) ? list : (list.items || list.data || []);
console.log('suppliers:', items.length, JSON.stringify(items.map(x => [x.id, x.code, x.name, x.status ?? x.approvalStatus, x.isActive, x.isOnline ?? x.online, x.supplierTypeName]).filter(x => !/QA Auto/i.test(x[2]))));
await browser.close();
