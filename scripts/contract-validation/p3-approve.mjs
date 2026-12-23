// WRITE (our own contracts on supplier 602): Contract tab > row of NAME > Approve (or ACTION=<button text/aria>). Records dialog, message, API.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const NAME = process.env.NAME || 'Al Wasl Evening Desert Safari 2027', ACTION = process.env.ACTION || 'Approve';
const { browser, page, api } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const out = { name: NAME, action: ACTION };
try {
  await page.goto(`/suppliers/${process.env.SUP || 602}/products`); await page.waitForTimeout(10000);
  if (process.env.TYPE !== 'none') { await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: new RegExp('^' + (process.env.TYPE || 'Desert Safari')) }).first().click(); await page.waitForTimeout(3500); }
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  const row = vis(main().locator('tbody tr')).filter({ has: page.getByText(NAME, { exact: true }) }).first();
  out.rowButtons = await row.locator('button').evaluateAll(b => b.map(x => (x.getAttribute('aria-label') || x.title || x.innerText || '?').trim()));
  await row.hover(); await page.waitForTimeout(500);
  const btn = row.locator(`button[aria-label="${ACTION}"], button[title="${ACTION}"]`).or(row.getByRole('button', { name: ACTION })).first();
  if (!(await btn.count())) { out.noButton = true; await row.click(); await page.waitForTimeout(4000); out.openText = clean(await main().innerText()).split('Rate Check').pop().slice(0, 800);
    const b2 = vis(page.getByRole('button', { name: new RegExp('^' + ACTION, 'i') })).last(); out.detailButtons = await vis(main().locator('button')).allInnerTexts(); if (await b2.count()) await b2.click(); else throw Error('no ' + ACTION); }
  else await btn.click();
  await page.waitForTimeout(2500);
  const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.dialog = clean(await dlg.innerText()); await shot(page, `p3-${ACTION}-dialog`, false);
    const ok = vis(dlg.getByRole('button')).filter({ hasNotText: /^(Cancel|Close)$/ }).last(); out.pressed = await ok.innerText(); await ok.click(); await page.waitForTimeout(3500); }
  out.toast = await toast(page);
  out.msgs = await page.evaluate(() => [...document.querySelectorAll('main *, [role=alert] *, [role=dialog] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 2 && e.innerText.length < 250).map(e => e.innerText.trim()));
  await page.waitForTimeout(2500); out.after = clean(await main().innerText()).split('Rate Check').pop().slice(0, 1200); await shot(page, `p3-${ACTION}-${NAME.replace(/\W+/g, '_').slice(-20)}`, false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p3-error'); }
out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`);
fs.writeFileSync(`scratch/con23/p3-${ACTION}-${NAME.replace(/\W+/g, '_')}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 3500));
await browser.close();
