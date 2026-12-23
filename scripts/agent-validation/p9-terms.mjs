// READ-ONLY (SAVE=0): Add Currency with bad days (400, -1, 365, 0); click AED row + its icons to see what can be edited. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832;
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { days: [] };
const main = () => vis(page.locator('main')).last();
try {
  await page.goto(`/agents/${ID}/financials`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
  for (const days of ['400', '-1', '366', '365', '0']) {
    await main().getByRole('button', { name: 'Add Currency', exact: true }).click(); await page.waitForTimeout(2000);
    const d = vis(page.locator('[role=dialog]')).last();
    const c = d.getByPlaceholder('Select currency'); await c.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: /Indian Rupee/ }).first().click(); await page.waitForTimeout(500);
    const di = d.getByPlaceholder('Enter days'); await di.click({ clickCount: 3 }); await page.keyboard.press('Backspace'); await page.keyboard.type(days, { delay: 60 }); await page.waitForTimeout(400); const shown = await di.inputValue(); if (shown !== days) { await di.fill(days).catch(() => {}); }
    await vis(d.getByRole('button', { name: 'Add', exact: true })).last().click(); await page.waitForTimeout(2500);
    const errs = (await vis(page.locator('.Mui-error, [role=alert], .MuiFormHelperText-root')).allInnerTexts()).map(clean).filter(Boolean);
    out.days.push({ typed: days, shown, afterFill: await di.inputValue().catch(() => ''), errs }); await shot(page, `p9-days-${days.replace('-', 'minus')}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(1000); if (await vis(page.locator('[role=dialog]')).count()) { await vis(page.getByRole('button', { name: 'Cancel' })).last().click().catch(() => {}); await page.waitForTimeout(800); }
  }
  if (process.env.DAYS_ONLY) throw Error('days only'); const row = main().locator('tr', { hasText: 'UAE Dirham' }).first();
  out.rowButtons = await row.locator('button, [role=button]').evaluateAll(e => e.map(x => x.getAttribute('aria-label') || x.title || x.innerText));
  await row.locator('td').nth(1).click(); await page.waitForTimeout(2000);
  const d1 = vis(page.locator('[role=dialog], .MuiPopover-paper')).last(); out.rowClick = (await d1.count()) ? clean(await d1.innerText()).slice(0, 800) : 'nothing opened';
  await shot(page, 'p9-row-click'); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  const btns = row.locator('button'); for (let i = 0; i < await btns.count(); i++) { const b = btns.nth(i); const lab = await b.getAttribute('aria-label'); if (/active|switch/i.test(lab || '')) continue;
    await b.click().catch(() => {}); await page.waitForTimeout(2000); const d = vis(page.locator('[role=dialog], .MuiPopover-paper, .MuiMenu-paper')).last(); out['btn' + i + ' ' + lab] = (await d.count()) ? clean(await d.innerText()).slice(0, 1000) : 'nothing'; await shot(page, `p9-row-btn${i}`); await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p9-error'); }
fs.writeFileSync('scratch/agt23/p9.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 5000));
await browser.close();
