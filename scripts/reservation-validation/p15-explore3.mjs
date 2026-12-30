// READ-ONLY: hotel line 669 on 000894 - line status menu options, Product detail > Itinerary Details tab, tile tooltips, row Cost/Sell field behaviour. Writes blocked.
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, log, sh, main, guard, open, tip, btns, inputs } = await start({ allowWrites: false, TAG: 'A-x3' });
const out = {};
const row = () => vis(page.locator('tr')).filter({ hasText: /Courtyard Room/ }).first();
const dlg = () => vis(page.locator('.MuiDialog-paper')).last();
const step = async (k, fn) => { try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0]; await sh('err-' + k); } await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(800); };
await open('Itinerary');
await step('statusMenu', async () => { await guard('s'); await row().getByRole('button', { name: /Change status/ }).click(); await page.waitForTimeout(1500);
  out.lineStatusMenu = (await vis(page.getByRole('menuitem').or(page.getByRole('option'))).allInnerTexts()).map(clean); await sh('line-status-menu'); });
await step('detailTabs', async () => { await guard('d'); await row().getByRole('button', { name: /Product detail/ }).click(); await page.waitForTimeout(3500);
  const tiles = dlg().locator('button[disabled]'); out.tileTips = [];
  for (let i = 0; i < await tiles.count(); i++) { const b = await tiles.nth(i).boundingBox(); if (!b) continue; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(900); out.tileTips.push(clean(await tiles.nth(i).innerText()).replace(/\n/g, ' ') + ' :: ' + await tip()); }
  const chip = dlg().getByText('Room Only', { exact: true }).first(); if (await chip.count()) { await chip.click(); await page.waitForTimeout(1200); out.roomOnlyChipClick = clean(await vis(page.locator('.MuiPopover-paper, [role=tooltip], [role=menu]')).allInnerTexts().then(a => a.join(' | ')).catch(() => '')); }
  const p2 = dlg().getByText('+2', { exact: true }).first(); if (await p2.count()) { await p2.hover(); await page.waitForTimeout(900); out.plus2 = await tip(); }
  await dlg().getByRole('button', { name: 'Itinerary Details' }).click(); await page.waitForTimeout(3000);
  out.itinDetails = clean(await dlg().innerText()).slice(0, 4000); out.itinDetailsInputs = await inputs(dlg()); out.itinDetailsBtns = await btns(dlg());
  await sh('itinerary-details');
  const st = dlg().getByRole('button', { name: /^Confirmed/ }).first(); if (await st.count()) { await st.click(); await page.waitForTimeout(1200); out.dlgStatusMenu = (await vis(page.getByRole('menuitem').or(page.getByRole('option'))).allInnerTexts()).map(clean); await page.keyboard.press('Escape'); }
});
out.blocked = log; fs.writeFileSync('scratch/res29/p15-explore3.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 15000));
await browser.close();
