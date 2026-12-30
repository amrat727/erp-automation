// READ-ONLY: what does the Itinerary grid offer on the hotel line of 000894 (expand, RO chip, line menu)?
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, api, log, sh, main, guard, open, tip, btns, inputs } = await start({ allowWrites: false, TAG: 'A-x' });
const out = {};
try {
  await open('Itinerary'); await sh('itinerary');
  const row = () => vis(page.locator('tr')).filter({ hasText: /Courtyard Room/ }).first();
  out.row = clean(await row().innerText()).replace(/\n/g, ' | ');
  out.rowInputs = await inputs(row());
  out.rowBtns = await row().locator('button').evaluateAll(e => e.map(b => (b.getAttribute('aria-label') || b.title || b.innerText.trim()) + (b.disabled ? '[dis]' : '')));
  // hover each row button for tooltips
  const bs = row().locator('button'); out.rowTips = [];
  for (let i = 0; i < await bs.count(); i++) { const b = bs.nth(i); if (!(await b.isVisible()) || await b.isDisabled()) continue; await b.hover({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(800); out.rowTips.push(i + ' ' + await tip()); }
  await page.mouse.move(5, 1300);
  // RO chip
  await row().getByText(/^RO$/).first().click(); await page.waitForTimeout(2000); await guard('ro');
  out.afterRO = { pop: clean(await vis(page.locator('[role=dialog], .MuiPopover-paper, [role=menu], [role=listbox], .MuiDrawer-paper')).allInnerTexts().then(a => a.join(' || ')).catch(() => '')).slice(0, 2000) };
  await sh('ro-click'); await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  // expand chevron (first cell)
  await row().locator('td').first().click(); await page.waitForTimeout(3000); await guard('expand');
  out.expanded = clean(await main().innerText()).split('Courtyard Room').slice(1).join('Courtyard Room').slice(0, 3500);
  out.expandedBtns = await btns(main()); out.expandedInputs = await inputs(main());
  await sh('expanded');
  // product name click (maybe opens editor)
  await row().getByText('Courtyard Room', { exact: true }).first().click(); await page.waitForTimeout(3000); await guard('name');
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  if (await d.count()) { out.nameDialog = clean(await d.innerText()).slice(0, 3000); out.nameDialogBtns = await btns(d); out.nameDialogInputs = await inputs(d); }
  await sh('name-click');
} catch (e) { out.error = String(e).split('\n')[0]; await sh('err'); }
out.blocked = log; fs.writeFileSync('scratch/res29/p15-explore.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 12000));
await browser.close();
