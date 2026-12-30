// READ-ONLY (writes blocked, searches allowed): how can a user change the meal plan RO -> BB on confirmed hotel line 669 of 000894?
// Looks at Edit details, Product detail > Itinerary Details, and Product Search (Bastakiya rooms + meal offers). Nothing is added.
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, log, sh, main, guard, open, tip, btns, inputs } = await start({ allowWrites: false, TAG: 'A-meal' });
const out = {};
const row = () => vis(page.locator('tr')).filter({ hasText: /Courtyard Room/ }).first();
const dlg = () => vis(page.locator('.MuiDialog-paper, .MuiDrawer-paper')).last();
const popover = () => vis(page.locator('.MuiPopover-paper, .MuiPopper-root, [role=dialog], [role=presentation] .MuiPaper-root')).last();
const step = async (k, fn) => { try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0]; await sh('err-' + k); } await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(800); };
await open('Itinerary');
await step('edit', async () => { await guard('e'); await row().getByRole('button', { name: 'Edit details' }).click(); await page.waitForTimeout(3500);
  await sh('edit-details'); out.editInputs = await inputs(main());
  // anything meal/board related?
  out.mealWords = await page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && /meal|board|breakfast|room only/i.test(e.textContent) && e.offsetParent).map(e => e.tagName + ':' + e.textContent.trim()).slice(0, 20));
  const g = vis(page.getByText('Guests & rooms')).first(); if (await g.count()) { await g.click(); await page.waitForTimeout(1500); out.guestsRooms = clean(await popover().innerText().catch(() => '')).slice(0, 1500); await sh('edit-guests-rooms'); }
});
await open('Itinerary');
await step('detail', async () => { await guard('d'); await row().getByRole('button', { name: /Product detail/ }).click(); await page.waitForTimeout(3500);
  const t = vis(page.getByText('Itinerary Details', { exact: true })).last(); await t.click({ force: true }); await page.waitForTimeout(3000);
  out.itinDetails = clean(await dlg().innerText()).slice(0, 4000); out.itinDetailsInputs = await inputs(dlg()); out.itinDetailsBtns = await btns(dlg()); await sh('detail-itin');
});
await open('Itinerary');
await step('search', async () => { await guard('s');
  await vis(page.getByRole('button', { name: 'Product Search' })).last().click(); await page.waitForTimeout(5000);
  out.panelStart = clean(await main().innerText()).split('Add product').pop().slice(0, 800); await sh('ps-panel');
  const city = vis(page.getByText(/^City\*?$/)).last().locator('xpath=following::input[1]');
  out.cityPrefill = await city.inputValue();
  if (!/Dubai/.test(out.cityPrefill)) { await city.click(); await page.keyboard.type('Dubai', { delay: 60 }); await page.waitForTimeout(3000); await vis(page.getByRole('option')).filter({ hasText: /Dubai/ }).first().click(); await page.waitForTimeout(1500); }
  const gLabel = vis(page.getByText(/^Rooms & guests$/i)).last(); const gb = await gLabel.boundingBox();
  await page.mouse.click(gb.x + 120, gb.y + 34); await page.waitForTimeout(1500);
  const pop = popover(); out.guestsBefore = clean(await pop.innerText().catch(() => '')).slice(0, 400);
  const stepper = async (idx, target) => { for (let k = 0; k < 8; k++) { const v = +(await pop.locator('input').nth(idx).inputValue()); if (v === target) return v;
    await pop.getByRole('button', { name: v < target ? 'Increase' : 'Decrease', exact: true }).nth(idx).click(); await page.waitForTimeout(500); } return +(await pop.locator('input').nth(idx).inputValue()); };
  out.adults = await stepper(0, 2); out.children = await stepper(1, 1); await page.waitForTimeout(800);
  const cb = pop.getByRole('combobox'); if (await cb.count()) { await cb.first().click(); await page.waitForTimeout(800); await vis(page.getByRole('option')).filter({ hasText: /^\s*8\b/ }).first().click(); await page.waitForTimeout(500); }
  out.guestsAfter = clean(await pop.innerText().catch(() => '')).slice(0, 400); await sh('ps-guests');
  const done = pop.getByRole('button', { name: /^(Done|Apply|OK)$/ }); if (await done.count()) await done.first().click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  out.summaryLine = clean(await main().innerText()).match(/Dubai·[^\n]+/)?.[0];
  await vis(page.getByRole('button', { name: /^Search Hotels/ })).last().click(); await page.waitForTimeout(25000); await sh('ps-results');
  const hit = vis(page.getByText('Bastakiya Courtyard Hotel', { exact: true })).first();
  const card = hit.locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ")]][1]');
  await card.getByRole('button', { name: /^See / }).first().click(); await page.waitForTimeout(4000);
  out.rooms = clean(await card.innerText()).slice(0, 5000); await sh('ps-bastakiya-rooms');
});
out.blocked = log; fs.writeFileSync('scratch/res29/p15-meal-explore.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 16000));
await browser.close();
