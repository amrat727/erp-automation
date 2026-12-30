// WRITE on 000894 only: change one itinerary line's status from its status chip, with guard. Fills confirmation no. / reason if the dialog asks.
//   ROW="regex matching the row text" STATUS=Confirmed CONF=BCH-71933 REASON="..." SAVE=0|1 TAG=x
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { ROW, STATUS, CONF = '', REASON = '', TAG = 'lst' } = process.env; const SAVE = process.env.SAVE !== '0';
const { browser, page, log, api, sh, main, guard, open, toast } = await start({ allowWrites: true, TAG: 'A-' + TAG });
const out = { ROW, STATUS, SAVE };
const rowRe = new RegExp(ROW);
const row = () => vis(page.locator('tr')).filter({ hasText: rowRe }).first();
try {
  await open('Itinerary');
  out.rows = await vis(page.locator('tr')).evaluateAll(t => t.map(r => r.innerText.replace(/\s+/g, ' ').trim()).filter(x => /Confirmed|Pending|Cancel|Request|Held/.test(x)));
  out.rowBefore = clean(await row().innerText()).replace(/\n/g, ' | '); await guard('chip');
  await row().getByRole('button', { name: /Change status/ }).click(); await page.waitForTimeout(1500);
  await guard('menu'); await vis(page.getByRole('menuitem', { name: STATUS, exact: true }).or(page.getByRole('option', { name: STATUS, exact: true }))).first().click(); await page.waitForTimeout(3000);
  const d = vis(page.locator('.MuiDialog-paper')).last();
  if (await d.count()) {
    out.dialog = clean(await d.innerText()).slice(0, 2000);
    out.fields = await vis(d.locator('input, textarea, [role=combobox]')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || x.name || x.type || '?') + '=' + (x.value ?? x.innerText) + (x.type === 'checkbox' ? (x.checked ? '[x]' : '[ ]') : '')));
    out.buttons = await vis(d.locator('button')).evaluateAll(e => e.map(b => b.innerText.trim() + (b.disabled ? '[dis]' : '')));
    await sh('dialog');
    if (CONF) { const f = vis(d.locator('input[placeholder*="onfirm" i], input[name*="onfirm" i], input[aria-label*="onfirm" i]')).first(); if (await f.count()) await f.fill(CONF); else { const g = vis(d.locator('input[type=text], input:not([type])')).first(); if (await g.count()) await g.fill(CONF); } }
    if (REASON) { const r = vis(d.locator('textarea')).first(); if (await r.count()) await r.fill(REASON); }
    out.fieldsFilled = await vis(d.locator('input, textarea')).evaluateAll(e => e.map(x => (x.placeholder || x.name || '?') + '=' + x.value));
    await sh('dialog-filled');
    if (SAVE) { await guard('ok'); const n0 = api.length; const ok = process.env.OK ? vis(d.getByRole('button', { name: process.env.OK, exact: true })).last() : vis(d.getByRole('button').filter({ hasNotText: /^(Cancel|Close|Back|Keep)/i })).last(); out.okLabel = await ok.innerText(); await ok.click(); await page.waitForTimeout(6000);
      out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 500)} => ${c.res.slice(0, 400)}`); }
    else { await page.keyboard.press('Escape'); }
  } else { out.noDialog = true; out.calls = api.map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 500)} => ${c.res.slice(0, 400)}`); }
  out.toast = await toast(); await page.waitForTimeout(1500); await sh('after');
  await open('Itinerary');
  out.rowsAfter = await vis(page.locator('tr')).evaluateAll(t => t.map(r => r.innerText.replace(/\s+/g, ' ').trim()).filter(x => /Confirmed|Pending|Cancel|Request|Held/.test(x)));
  out.header = clean(await main().innerText()).slice(0, 350); out.totals = clean(await main().innerText()).match(/Total Cost[\s\S]{0,80}/)?.[0];
  await sh('after-reload');
} catch (e) { out.error = String(e).split('\n')[0].slice(0, 300); await sh('error'); }
out.log = log.slice(-12); fs.writeFileSync(`scratch/res29/p15-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 10000));
await browser.close();
