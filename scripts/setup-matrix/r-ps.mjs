// READ-ONLY (searches allowed): KAN-250 check. ERP Product Search > Hotel > Dubai 10-12 Mar 2027, ROOMS rooms x 2 adults, agent Blue Lagoon.
// Reads Bastakiya's offers from the search answer (price per offer, rate conditions) to compare 4 rooms (normal) with 5 rooms (group rates from 5).
import { session, shot, clean } from '../../scripts/setup-matrix/lib.mjs';
import fs from 'fs';
const ROOMS = +(process.env.ROOMS || 1), FROM = new Date((process.env.IN||'2027-03-15')+'T12:00:00'), TO = new Date((process.env.OUT||'2027-03-17')+'T12:00:00');
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const out = { ROOMS }; const resp = [];
page.on('response', async r => { if (/\/hotel\/search/.test(r.url())) resp.push(await r.text().catch(() => '')); });
const TODAY = new Date(); const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
try {
  await page.goto('/product-search'); await page.waitForTimeout(9000);
  const ag = vis(page.getByPlaceholder('Select agent')).first(); await ag.click(); await ag.fill('Blue Lagoon'); await page.waitForTimeout(2500); await vis(page.getByRole('option')).nth(1).click(); await page.getByRole('button', { name: /^Continue/ }).click(); await page.waitForTimeout(6000);
  await vis(page.getByPlaceholder(/^(Enter|Search) city$/)).first().click(); await page.keyboard.type('Dubai', { delay: 60 }); await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  await vis(page.getByPlaceholder('Check-in – Check-out')).first().click(); await page.waitForTimeout(800);
  for (const d of [FROM, TO]) { const ts = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); const cell = page.locator('[role=gridcell][data-timestamp="' + ts + '"]');
    if (await page.locator('[role=gridcell][data-timestamp]').count()) { for (let i = 0; i < 14 && !(await cell.first().isVisible().catch(() => false)); i++) await page.getByRole('button', { name: 'Next month' }).click(); await cell.first().click(); }
    else { const label = d.toLocaleString('en-US', { month: 'long', year: 'numeric' }); for (let i = 0; i < 14 && !(await page.getByText(label, { exact: true }).first().isVisible().catch(() => false)); i++) await page.getByRole('button', { name: 'Next month' }).click();
      const grid = page.getByRole('grid').filter({ has: page.getByText(label, { exact: true }) }).first(); const g = (await grid.count()) ? grid : page.locator('xpath=//*[normalize-space(text())="' + label + '"]/following::*[@role="grid"][1]').first();
      await g.getByRole('gridcell', { name: String(d.getDate()), exact: true }).first().click(); }
    await page.waitForTimeout(400); }
  out.datesShown = await vis(page.getByPlaceholder('Check-in – Check-out')).first().inputValue().catch(() => ''); await page.waitForTimeout(800);
  await vis(page.locator('main input[value*="room"]')).first().click(); await page.waitForTimeout(1200);
  for (let k = 1; k < ROOMS; k++) { await vis(page.getByRole('button', { name: 'Add room', exact: true })).last().click(); await page.waitForTimeout(500); }
  const adultsIns = vis(page.locator('div').filter({ has: page.getByRole('button', { name: 'Apply', exact: true }) }).last().locator('input')); out.popover = await adultsIns.evaluateAll(e => e.map(x => x.value));
  await vis(page.getByRole('button', { name: 'Apply', exact: true })).last().click(); await page.waitForTimeout(800);
  out.paxShown = await vis(page.locator('main input[value*="room"]')).first().inputValue();
  const sr = page.waitForResponse(r => /\/hotel\/search/.test(r.url()), { timeout: 150000 });
  await page.getByRole('button', { name: 'Search Hotels' }).click(); out.searchStatus = (await sr).status(); await page.waitForTimeout(9000);
  const all = resp.join('\n'); let j = null; try { j = JSON.parse(resp[resp.length - 1]); } catch { }
  const hotels = j?.hotels || j?.items || j?.results || []; const h = hotels.find(x => /Al Ras/.test(x.name || ''));
  if (h) { out.hotel = { name: h.name, currency: h.currency, totalPrice: h.totalPrice };
    out.offers = (h.rooms || h.offers || []).slice(0, 20).map(r => `${r.name} ${r.mealType || ''} | ${r.currency} ${r.totalPrice} | idx ${JSON.stringify(r.roomIndexes || r.roomIndex)} | ${JSON.stringify(r.rateConditions || '')} | ${JSON.stringify(r.callouts || '')} | code ${r.roomId || ''}`); }
  else out.raw = all.slice(0, 1500);
  const name = vis(page.locator('main').getByText(/^Al Ras Heritage Inn/)).first();
  if (await name.count()) { await name.scrollIntoViewIfNeeded(); const card = name.locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ")]][1]'); out.card = clean(await card.innerText().catch(() => '')).slice(0, 600);
    const see = vis(card.getByRole('button', { name: /^See [0-9]+ rooms?/i })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(3000); out.roomsShown = clean(await card.innerText()).slice(0, 2500); } await card.screenshot({ path: `reports/Setup-Matrix-Validation/shots/${process.env.TAG||'R-ps'}.png` }).catch(() => {}); }
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, (process.env.TAG||'R-ps')+'-error'); }
fs.writeFileSync(`scratch/mx27/ps-${process.env.TAG||'R'}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 5000));
await browser.close();
