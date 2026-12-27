// WRITE (own price rule only): Finance > Price Rules -> open rule by code -> switch Active off -> Save. usage: node pr-rule-off.mjs <CODE>
import { open } from '../lib/probe-lib.mjs'; const S='reports/Setup-Matrix-Validation/shots/';
const CODE=process.argv[2]; const log=[]; const { browser, page } = await open({ log, allowWrites:true }); page.setDefaultTimeout(25000);
await page.route(/pilottest\.runasp\.net|apiproxy\./, r=>{ const q=r.request(); if(['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/negotiate|\/auth\//.test(q.url()) && !/\/accounts\/price-rules(\/\d+)?$/.test(q.url().split('?')[0])) { log.push('GUARD-ABORT '+q.method()+' '+q.url()); return r.abort(); } if(q.method()==='DELETE') return r.abort(); return r.fallback(); });
const resp=[]; page.on('response', async r=>{ if(/\/accounts\/price-rules/.test(r.url()) && r.request().method()!=='GET') resp.push(`${r.request().method()} ${r.status()} ${(await r.text().catch(()=>'')).slice(0,300)}`); });
await page.goto('/price-rules'); await page.waitForTimeout(9000);
const row=page.getByText(CODE,{exact:true}).first(); await row.click(); await page.waitForTimeout(4000);
const edit=page.getByRole('button',{name:/^Edit$/}); if(await edit.count()) { await edit.first().click(); await page.waitForTimeout(2500); }
const sw=page.getByRole('switch'); const box=(await sw.count())?sw.last():page.locator('main input[type=checkbox], [role=dialog] input[type=checkbox]').last();
console.log('active before', await box.isChecked().catch(()=>'?'));
await box.uncheck({force:true}); await page.waitForTimeout(600); console.log('active after', await box.isChecked().catch(()=>'?'));
await page.screenshot({path:S+'P4-rule-off-form.png', fullPage:true});
await page.getByRole('button',{name:/^Save$/}).first().click(); await page.waitForTimeout(6000);
console.log(JSON.stringify({resp, guard: log.filter(l=>/GUARD/.test(l))})); await browser.close();
