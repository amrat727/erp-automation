// WRITE (own promotions on supplier 603): open each named promotion on the screen and press the given buttons in order.
// usage: node pr-status.mjs "Submit for approval,Approve" "name1|name2"
import { session, shot, clean } from './lib.mjs';
const [BTNS, NAMES] = process.argv.slice(2); const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1500 });
const main = () => vis(page.locator('main')).last(); const out = {};
for (const n of NAMES.split('|')) { const o = out[n] = {};
  try {
    await page.goto('/suppliers/603/products'); await page.waitForTimeout(9000);
    await vis(page.getByRole('tab', { name: 'Promotions' })).last().click(); await page.waitForTimeout(5000);
    await vis(main().getByText(n, { exact: true })).first().click(); await page.waitForTimeout(5000);
    for (const b of BTNS.split(',')) { api.length = 0; const btn = vis(main().getByRole('button', { name: b, exact: true }));
      if (!(await btn.count())) { o['missing_' + b] = (await vis(main().getByRole('button')).allInnerTexts()).filter(Boolean).slice(-15).join(' | '); continue; }
      await btn.last().click(); await page.waitForTimeout(2000); const d = vis(page.getByRole('dialog'));
      if (await d.count()) { o['dlg_' + b] = clean(await d.last().innerText()).replace(/\n/g, ' ').slice(0, 220); await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); }
      await page.waitForTimeout(4000); o[b] = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 160)}`).join(' ; '); }
    await shot(page, 'PR-status-' + n.replace(/\W+/g, '-'), false);
  } catch (e) { o.error = String(e).slice(0, 300); } }
console.log(JSON.stringify(out, null, 1)); await browser.close();
