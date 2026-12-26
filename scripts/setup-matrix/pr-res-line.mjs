// READ ONLY: ERP reservation > Itinerary > expand the hotel line (chevron), read details; hover "Saving" (i); open line (i). usage: node pr-res-line.mjs <id> <TAG>
import { session, shot, clean } from './lib.mjs'; import fs from 'fs';
const [ID, TAG] = process.argv.slice(2); const vis = l => l.filter({ visible: true });
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1600, height: 1600 });
const main = () => vis(page.locator('main')).last(); const out = {};
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  const before = clean(await main().innerText());
  const rows = vis(main().locator('tbody tr')).filter({ hasText: 'Hotel' }); const n = await rows.count(); out.rows = n;
  for (let i = 0; i < n; i++) { const r = rows.nth(i); await r.locator('button, svg').first().click().catch(() => {}); await page.waitForTimeout(2500); }
  const after = clean(await main().innerText()); out.expanded = after.replace(before, '').slice(0, 1).length ? after.slice(after.indexOf('STATUS'), after.indexOf('STATUS') + 4000) : after.slice(-3000);
  await shot(page, TAG + '-line-expanded');
  const sv = vis(main().getByText('Saving', { exact: true })).first(); if (await sv.count()) { await sv.locator('xpath=following::*[name()="svg"][1]').hover().catch(() => sv.hover()); await page.waitForTimeout(1200); out.savingTip = await vis(page.locator('[role=tooltip]')).allInnerTexts(); }
  const info = vis(main().locator('tbody tr').filter({ hasText: 'Hotel' }).first().locator('button[aria-label*="nfo"], button[aria-label*="etail"]')); out.infoBtns = await info.count();
  if (out.infoBtns) { await info.first().click(); await page.waitForTimeout(3000); const d = vis(page.locator('[role=dialog], [role=presentation] .MuiPaper-root')).last(); out.info = clean(await d.innerText().catch(() => '')).slice(0, 4000); await shot(page, TAG + '-line-info'); }
  out.rowBtns = await vis(main().locator('tbody tr').filter({ hasText: 'Hotel' }).first().locator('button')).evaluateAll(e => e.map(b => b.getAttribute('aria-label') || b.innerText));
} catch (e) { out.error = String(e).slice(0, 300); }
fs.writeFileSync(`scratch/mx27/pr/${TAG}-line.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 9000)); await browser.close();
