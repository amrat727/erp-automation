// WRITE on 000894 only: re-pick the hotel as Courtyard Room BREAKFAST via the inline Product Search (the screen has no meal-plan edit on a confirmed line).
// Guard before every data-changing click. ADD=0 = stop before "Add to Itinerary".
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const ADD = process.env.ADD !== '0';
const { browser, page, log, api, sh, main, guard, open, toast } = await start({ allowWrites: true, TAG: 'A-meal-add' });
const out = {};
const popover = () => vis(page.locator('.MuiPopover-paper, .MuiPopper-root, [role=dialog], [role=presentation] .MuiPaper-root')).last();
try {
  await open('Itinerary'); out.before = clean(await main().innerText()).split('Status').pop().split('Re-price All')[0].slice(0, 1200);
  await guard('ps'); await vis(page.getByRole('button', { name: 'Product Search' })).last().click(); await page.waitForTimeout(5000);
  const city = vis(page.getByText(/^City\*?$/)).last().locator('xpath=following::input[1]');
  if (!/Dubai/.test(await city.inputValue())) { await city.click(); await page.keyboard.type('Dubai', { delay: 60 }); await page.waitForTimeout(3000); await vis(page.getByRole('option')).filter({ hasText: /Dubai/ }).first().click(); await page.waitForTimeout(1500); }
  const gb = await vis(page.getByText(/^Rooms & guests$/i)).last().boundingBox(); await page.mouse.click(gb.x + 120, gb.y + 34); await page.waitForTimeout(1500);
  const pop = popover(); out.guests = clean(await pop.innerText().catch(() => '')).slice(0, 300) + ' | ' + (await pop.locator('input, [role=combobox]').evaluateAll(e => e.map(x => x.value ?? x.innerText)).catch(() => []));
  await sh('guests');
  const ap = pop.getByRole('button', { name: /^(Done|Apply|OK)$/ }); if (await ap.count()) await ap.first().click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  out.searchLine = clean(await main().innerText()).match(/Dubai·[^\n]+/)?.[0];
  await vis(page.getByRole('button', { name: /^Search Hotels/ })).last().click(); await page.waitForTimeout(25000);
  const hit = vis(page.getByText('Bastakiya Courtyard Hotel', { exact: true })).first();
  const card = hit.locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ")]][1]');
  await card.getByRole('button', { name: /^See / }).first().click(); await page.waitForTimeout(5000);
  // find the Breakfast offer's Add to Itinerary button
  const adds = vis(card.getByRole('button', { name: 'Add to Itinerary', exact: true }));
  const n = await adds.count(); out.offers = [];
  for (let i = 0; i < n; i++) out.offers.push(await adds.nth(i).evaluate(b => { let p = b; for (let k = 0; k < 8 && p; k++) { p = p.parentElement; const t = p.innerText; if (/Free cancellation|Non-refundable/.test(t) && !/Add to Itinerary[\s\S]*Add to Itinerary/.test(t)) return t.replace(/\s+/g, ' ').slice(0, 300); } return '?'; }));
  const bi = out.offers.findIndex(t => /^Breakfast/.test(t)); out.bbIndex = bi; if (bi < 0) throw Error('no Breakfast offer: ' + out.offers.join(' || '));
  await adds.nth(bi).scrollIntoViewIfNeeded(); await sh('offers');
  if (ADD) {
    await guard('add'); const n0 = api.length;
    await adds.nth(bi).click(); await page.waitForTimeout(4000);
    const dd = vis(page.locator('.MuiDialog-paper')).last();
    if (await dd.count()) { out.addDialog = clean(await dd.innerText()).slice(0, 2000); out.addDialogInputs = await dd.locator('input, textarea').evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || x.name || '?') + '=' + x.value)); await sh('add-dialog');
      await guard('add-dlg'); await dd.getByRole('button', { name: /^(Add( to Itinerary| to Reservation)?|Confirm|Save|Yes|OK|Continue)/i }).last().click().catch(e => out.dlgErr = e.message.slice(0, 160)); }
    await page.waitForTimeout(10000); out.toast = await toast(); await sh('after-add');
    out.addCalls = api.slice(n0).filter(c => !/search|notification|details/i.test(c.url)).map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 600)} => ${c.res.slice(0, 500)}`);
    await open('Itinerary'); await sh('itinerary-after-add');
    out.after = clean(await main().innerText()).split('Status').pop().split('Re-price All')[0].slice(0, 1500);
    out.header = clean(await main().innerText()).slice(0, 400);
  }
} catch (e) { out.error = String(e).split('\n')[0].slice(0, 300); await sh('error'); }
out.log = log.slice(-20); fs.writeFileSync('scratch/res29/p15-meal-add.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 12000));
await browser.close();
