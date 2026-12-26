// Setup matrix 27 Dec (fork 3, pricing; agent 807 only). usage: node p1-rule-create.mjs '<json cfg>'  cfg: {code,desc,notes,priority,type,agent,serviceType,supplier,meal,star,country,city,bookedFrom,bookedUntil,periods:[{from,to,kind,value,round}],min,max,active,shot,expectFail}
import { open, text } from '../lib/probe-lib.mjs'; const S='reports/Setup-Matrix-Validation/shots/';
const cfg=JSON.parse(process.argv[2]);
const log=[]; const { browser, page } = await open({ log, allowWrites:true }); page.setDefaultTimeout(25000);
// guard: only price-rule writes may go out
await page.route(/pilottest\.runasp\.net|apiproxy\./, r=>{ const q=r.request(); if(['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/negotiate|\/auth\//.test(q.url()) && !/\/accounts\/price-rules(\/\d+)?$/.test(q.url().split('?')[0])) { log.push('GUARD-ABORT '+q.method()+' '+q.url()); return r.abort(); } return r.fallback(); });
await page.route(/\/ai\/history/, r=>r.abort());
const resp=[]; page.on('response', async r=>{ if(/\/accounts\/price-rules/.test(r.url()) && r.request().method()!=='GET'){ resp.push(`${r.request().method()} ${r.status()} ${(await r.text().catch(()=>'')).slice(0,600)}`);} });
await page.goto('/price-rules'); await page.waitForTimeout(9000);
await page.getByText('Add Price Rule').first().click(); await page.waitForTimeout(4000);
const tb=n=>page.getByRole('textbox',{name:n,exact:true});
if(cfg.code!=null) await tb('Code').fill(cfg.code);
if(cfg.desc!=null) await tb('Description').fill(cfg.desc);
if(cfg.notes!=null) await tb('Notes').fill(cfg.notes);
if(cfg.priority!=null){ const p=page.getByRole('spinbutton',{name:'Priority'}); await p.fill(String(cfg.priority)); }
async function pick(ph, typed, re, nth=0){ const i=page.getByPlaceholder(ph).first(); await i.click(); if(typed) await i.pressSequentially(typed,{delay:50}); await page.waitForTimeout(2500);
  const o=page.getByRole('option').filter({hasText:re}).nth(nth); if(!await o.count()){ console.log('NO OPTION',ph,re, JSON.stringify((await page.getByRole('option').allInnerTexts()).slice(0,10))); await page.keyboard.press('Escape'); return; }
  await o.click(); await page.waitForTimeout(700); await page.keyboard.press('Escape'); }
if(cfg.type==='Commission'){ await page.getByLabel('Type',{exact:true}).click(); await page.getByRole('option',{name:'Commission'}).click(); }
if(cfg.channel) await pick('Any channel',null,new RegExp('^'+cfg.channel));
if(cfg.agent) await pick('Any agent',cfg.agent.slice(0,10),new RegExp('^'+cfg.agent),cfg.agentNth||0);
if(cfg.serviceType) await pick('Any service type',null,new RegExp('^'+cfg.serviceType));
if(cfg.supplier) await pick('Any contracted supplier',cfg.supplier.slice(0,8),new RegExp(cfg.supplier));
if(cfg.service) await pick('Pick a supplier first',null,new RegExp(cfg.service));
if(cfg.meal) await pick('Any meal plan',null,new RegExp('^'+cfg.meal));
if(cfg.star) await pick('Any rating',null,new RegExp('^'+cfg.star+'★'));
if(cfg.country) await pick('Any country',cfg.country.slice(0,6),new RegExp('^'+cfg.country));
if(cfg.city) await pick('Any city',cfg.city.slice(0,5),new RegExp('^'+cfg.city));
async function date(loc,v){ await loc.click(); await page.keyboard.press('Control+a'); await page.keyboard.type(v); await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.keyboard.press('Escape'); }
if(cfg.bookedFrom) await date(page.getByPlaceholder('DD MMM YYYY').nth(0), cfg.bookedFrom);
if(cfg.bookedUntil) await date(page.getByPlaceholder('DD MMM YYYY').nth(1), cfg.bookedUntil);
const periods=cfg.periods||[];
for(let i=0;i<periods.length;i++){ const p=periods[i];
  if(i>0){ await page.getByRole('button',{name:'Add Period',exact:true}).click(); await page.waitForTimeout(800); }
  const rows=page.locator('tbody tr').filter({has:page.getByPlaceholder('Choose a date')}); const row=rows.nth(i);
  if(p.from) await date(row.getByPlaceholder('Choose a date').nth(0), p.from);
  if(p.to) await date(row.getByPlaceholder('Choose a date').nth(1), p.to);
  if(p.kind==='Amount'){ await row.locator('input[value=Percentage]').click({force:true}); await page.getByRole('option',{name:'Amount'}).click(); }
  if(p.value!=null) await row.locator('input[type=number]').first().fill(String(p.value));
  if(p.round && p.round!=='None'){ await row.locator('input[value=None]').click({force:true}); await page.getByRole('option',{name:p.round}).click(); }
}
if(cfg.min!=null) await page.getByRole('spinbutton',{name:'Min amount'}).fill(String(cfg.min));
if(cfg.max!=null) await page.getByRole('spinbutton',{name:'Max amount'}).fill(String(cfg.max));
if(cfg.active===false) { const sw=page.getByRole('switch'); await ((await sw.count())?sw.last():page.locator('main input[type=checkbox]').last()).uncheck(); }
await page.waitForTimeout(800);
if(cfg.shot) await page.screenshot({path:S+cfg.shot+'-form.png', fullPage:true});
await page.getByRole('button',{name:/^Save$/}).first().click(); await page.waitForTimeout(6000);
const errs=(await page.locator('.Mui-error:visible, .MuiFormHelperText-root:visible, [role=alert]:visible').allInnerTexts()).map(s=>s.replace(/\s+/g,' ').trim()).filter(s=>s&&s!=='\u200b');
const dlgOpen=await page.getByRole('button',{name:/^Save$/}).count();
console.log(JSON.stringify({code:cfg.code, saved: resp.some(r=>/^POST 20/.test(r)), resp, errs, formStillOpen: dlgOpen>0}));
if(cfg.shot) await page.screenshot({path:S+cfg.shot+'-after.png', fullPage:true});
const g=log.filter(l=>/GUARD|ERR/.test(l)); if(g.length) console.log(g.join('\n'));
await browser.close();
