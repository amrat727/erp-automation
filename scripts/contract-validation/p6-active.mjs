// WRITE (our own contract on supplier 602): Contract list > Active switch of NAME (ON=0 switch off, ON=1 switch on). Accepts the confirm dialog.
import { session, shot, clean, toast } from './lib.mjs';
const NAME = process.env.NAME || 'Al Wasl Evening Desert Safari 2027', ON = process.env.ON === '1';
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = { NAME, ON };
try {
  await page.goto(`/suppliers/${process.env.SUP || 602}/products`); await page.waitForTimeout(10000);
  if (process.env.TYPE !== 'none') { await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: new RegExp('^' + (process.env.TYPE || 'Desert Safari')) }).first().click(); await page.waitForTimeout(3500); }
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  const row = vis(main().locator('tbody tr')).filter({ has: page.getByText(NAME, { exact: true }) }).first();
  const sw = row.locator('input[role=switch], input[type=checkbox]').last(); out.before = await sw.isChecked();
  if (out.before !== ON) { await sw.click(); await page.waitForTimeout(2000);
    const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.dialog = clean(await dlg.innerText()); await shot(page, `p6-active-${ON}-dialog`, false); await vis(dlg.getByRole('button')).filter({ hasNotText: /^(Cancel|Close)$/ }).last().click(); await page.waitForTimeout(3000); } }
  out.toast = await toast(page); out.after = await sw.isChecked().catch(() => '?'); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'p6-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
