// Helper (not a test): READ-ONLY - the transfer contracts' rate rows (to match search offers to contract rates)
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
let base = '';
page.on('request', r => { const u = r.url(); const i = u.indexOf('pilottest'); if (i > 0 && !base) base = u.slice(0, u.indexOf('/', i)); });
await page.goto('/contracts'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
const get = p => page.evaluate(async ([b, p]) => { const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const r = await fetch(b + p, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } }); return r.json(); }, [base, p]);
for (const id of [17, 20, 21]) {
  const c = await get('/suppliers/services/contracts/' + id);
  console.log(id, c.contractName, 'basis', c.rateBasis, 'rateFor', c.rateFor, JSON.stringify(c.rates.map(r => ({ sp: r.supplierProductId, sub: r.productSubServiceId, occ: r.occupancyCode, cost: r.costPrice, mk: [r.markupType, r.markupValue], pax: [r.minPax, r.maxPax] }))));
}
await browser.close();
