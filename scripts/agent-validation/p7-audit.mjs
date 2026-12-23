// READ-ONLY: Audit History for agent ID - (a) Agents list > Audit History, filtered; (b) the clock icon in each tab's edit mode. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const NAME = process.env.NAME || 'Blue Lagoon'; const TAG = process.env.TAG || 'a1';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1600, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = {};
const main = () => vis(page.locator('main')).last();
const dump = async root => clean(await root.innerText()).slice(0, 7000);
try {
  await page.goto('/agents'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2000);
  await vis(page.getByRole('button', { name: 'Audit History' })).first().click(); await page.waitForTimeout(6000);
  let root = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last(); if (!(await root.count())) root = main();
  out.listAuditUrl = page.url(); out.listAuditTop = (await dump(root)).slice(0, 2500); await shot(page, `p7-${TAG}-list-audit`);
  const search = vis(root.getByPlaceholder(/search/i)).first(); if (await search.count()) { await search.fill(NAME); await page.waitForTimeout(4000); out.listAuditFiltered = await dump(root); await shot(page, `p7-${TAG}-list-audit-filtered`); }
  const rows = vis(root.locator('tbody tr')); out.rowCount = await rows.count();
  for (let i = 0; i < Math.min(out.rowCount, 12); i++) { const r = rows.nth(i); const txt = clean(await r.innerText()); if (!new RegExp(NAME, 'i').test(txt) && !txt.includes(String(ID))) continue;
    await r.click().catch(() => {}); await page.waitForTimeout(2500); const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last(); if (await d.count()) { (out.rowDetails ||= []).push(txt.slice(0, 200) + ' >>> ' + (await dump(d)).slice(0, 1500)); await shot(page, `p7-${TAG}-row${i}`); await page.keyboard.press('Escape'); await page.waitForTimeout(800); } }
  for (const tab of (process.env.TABS || 'overview,contacts,financials,access').split(',')) {
    await page.goto(`/agents/${ID}/${tab}`); await page.waitForTimeout(8000);
    await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
    const clock = vis(main().locator('button:has(svg[data-testid*="History"]), button[aria-label*="istory"], button[title*="istory"]')).first();
    if (!(await clock.count())) { out['tab ' + tab] = 'no history button found'; continue; }
    out['tabBtn ' + tab] = await clock.getAttribute('aria-label').catch(() => '');
    await clock.click(); await page.waitForTimeout(5000);
    const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last(); out['tab ' + tab] = (await d.count()) ? await dump(d) : (await dump(main())).slice(0, 2500);
    await shot(page, `p7-${TAG}-tab-${tab}`); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, `p7-${TAG}-error`); }
fs.writeFileSync(`scratch/agt23/p7-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(Object.keys(out).join(', '), out.error || '');
await browser.close();
