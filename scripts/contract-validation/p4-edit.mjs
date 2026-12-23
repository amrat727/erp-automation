// WRITE (our own contracts on supplier 602): open contract NAME, change fields, Save (accepts the "back to Draft" dialog). Records everything.
// EDITS='Priority=0;Book before=-3' (label=value); RATE='adult=-150' edits the first rate row (adult|child|infant).
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const NAME = process.env.NAME || 'Al Wasl Evening Desert Safari 2027';
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const field = (label, tag = 'input') => vis(page.locator(`xpath=//main//*[normalize-space(text())="${label}"]/following::${tag}[1]`)).first();
const out = { name: NAME, edits: process.env.EDITS, rate: process.env.RATE };
try {
  await page.goto(`/suppliers/${process.env.SUP || 602}/products`); await page.waitForTimeout(10000);
  if (process.env.TYPE !== 'none') { await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: new RegExp('^' + (process.env.TYPE || 'Desert Safari')) }).first().click(); await page.waitForTimeout(3500); }
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(main().getByText(NAME, { exact: true })).first().click(); await page.waitForTimeout(5000);
  const ed = vis(page.getByRole('button', { name: 'Edit', exact: true })).last(); if (await ed.count()) { await ed.click(); await page.waitForTimeout(2500); }
  out.topBar = clean(await vis(main().locator('xpath=.//*[normalize-space(text())="Contract details"]/ancestor::*[4]')).first().innerText().catch(() => '')).slice(0, 300);
  for (const pair of (process.env.EDITS || '').split(';').filter(Boolean)) { const [l, v] = pair.split('='); await field(l).fill(v); }
  if (process.env.RATE) { const [k, v] = process.env.RATE.split('='); const row = vis(main().locator('xpath=.//*[normalize-space(text())="Rates"]/following::tbody[1]/tr')).first();
    await row.locator('input[type=number]').nth({ adult: 2, child: 3, infant: 4 }[k]).fill(v); }
  await shot(page, 'p4-edit-before-save', false);
  api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500);
  const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.dialog = clean(await dlg.innerText()); await shot(page, 'p4-edit-dialog', false);
    const ok = vis(dlg.getByRole('button')).filter({ hasNotText: /^(Cancel|Close|Keep editing)$/ }).last(); out.pressed = await ok.innerText(); await ok.click(); await page.waitForTimeout(4000); }
  out.toast = await toast(page);
  out.msgs = await page.evaluate(() => [...document.querySelectorAll('main *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 2 && e.innerText.length < 250).map(e => e.innerText.trim()));
  out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`);
  await page.waitForTimeout(2000); await shot(page, 'p4-edit-after', false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p4-error'); }
fs.writeFileSync(`scratch/con23/p4-${Date.now()}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await browser.close();
