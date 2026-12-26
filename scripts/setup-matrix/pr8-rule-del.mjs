// usage: node pr-del.mjs <CODE> <id>
import { open, text } from '../lib/probe-lib.mjs'; const S='reports/Setup-Matrix-Validation/shots/PR8-';
const [CODE, ID]=process.argv.slice(2);
const log=[]; const { browser, page } = await open({ log, allowWrites:true });
page.setDefaultTimeout(25000);
await page.route(/pilottest\.runasp\.net|apiproxy\./, r=>{ const q=r.request(); if(['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/negotiate|\/auth\//.test(q.url()) && !(q.method()==='DELETE' && new RegExp('/accounts/price-rules/'+ID+'$').test(q.url()))) { log.push('GUARD-ABORT '+q.method()+' '+q.url()); return r.abort(); } return r.fallback(); });
await page.goto('/price-rules'); await page.waitForTimeout(10000);
const row=page.getByRole('row').filter({hasText:CODE}).first(); console.log('ROW', await row.innerText().catch(()=>'none'));
console.log('ROW BTNS', JSON.stringify(await row.locator('button').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')||e.innerText))));
await row.getByRole('button',{name:/delete/i}).first().click(); await page.waitForTimeout(2000);
const d=page.locator('[role=dialog]:visible').last(); console.log('DIALOG', (await d.innerText()).replace(/\s+/g,' '));
await page.screenshot({path:S+`B9-${CODE}-delete-dialog.png`});
await d.getByRole('button',{name:/^(Delete|Yes|Confirm)/i}).last().click(); await page.waitForTimeout(6000);
console.log('AFTER', (await text(page)).slice(0,500));
await page.screenshot({path:S+`B9-${CODE}-deleted.png`});
console.log(log.join('\n')); await browser.close();
