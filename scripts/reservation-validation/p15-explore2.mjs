// READ-ONLY: hotel line 669 on 000894 - Edit details panel, Product detail, Grid view menu. Nothing saved (writes blocked).
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, log, sh, main, guard, open, tip, btns, inputs } = await start({ allowWrites: false, TAG: 'A-x2' });
const out = {};
const row = () => vis(page.locator('tr')).filter({ hasText: /Courtyard Room/ }).first();
const panel = () => vis(page.locator('[role=dialog], .MuiDrawer-paperAnchorRight, .MuiPopover-paper, [role=menu]')).last();
const step = async (k, fn) => { try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0]; await sh('err-' + k); } await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(800); };
await open('Itinerary');
await step('edit', async () => {
  await guard('edit'); await row().getByRole('button', { name: 'Edit details' }).click(); await page.waitForTimeout(3500); await guard('edit2');
  out.editMain = clean(await main().innerText()).split('Courtyard Room').slice(1).join(' ##CR## ').slice(0, 5000);
  out.editInputs = await inputs(main()); out.editBtns = (await btns(main())).slice(40);
  if (await panel().count()) { out.editPanel = clean(await panel().innerText()).slice(0, 5000); out.editPanelInputs = await inputs(panel()); out.editPanelBtns = await btns(panel()); }
  await sh('edit-details');
});
await open('Itinerary');
await step('detail', async () => {
  await guard('d'); await row().getByRole('button', { name: /Product detail/ }).click(); await page.waitForTimeout(3500);
  if (await panel().count()) { out.detailPanel = clean(await panel().innerText()).slice(0, 4000); out.detailBtns = await btns(panel()); }
  await sh('product-detail');
});
await open('Itinerary');
await step('grid', async () => {
  await vis(page.getByRole('button', { name: /^Grid/ })).first().click(); await page.waitForTimeout(1500);
  out.gridMenu = clean(await panel().innerText().catch(() => '')); await sh('grid-menu');
});
await step('reprice', async () => { const b = vis(page.getByRole('button', { name: 'Re-price All' })).first(); await b.hover(); await page.waitForTimeout(900); out.repriceTip = await tip(); });
out.blocked = log; fs.writeFileSync('scratch/res29/p15-explore2.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 15000));
await browser.close();
