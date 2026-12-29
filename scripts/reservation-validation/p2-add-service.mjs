// Adds a service to a QUOTE or RESERVATION like a user: open it > Itinerary > Product Search > search > Add to Itinerary.
//   DOC=quotes|reservations ID=227 KIND=hotel|activity FROM=2027-02-10 TO=2027-02-14 (hotel) | DATE="11 Feb 2027" (activity)
//   PICK=regex of the hotel / activity name to prefer (first result otherwise) TAG=E1-hotel
//   ADULTS=2 AGES=5,11 (children ages, hotel rooms popover / activity pax)  ROOMPICK=regex of room text to prefer
import { session, shot, typeDate, clean } from './lib.mjs';
const ADULTS = +(process.env.ADULTS || 2), AGES = (process.env.AGES || '').split(',').filter(Boolean);
import fs from 'fs';
const { DOC = 'quotes', ID, KIND = 'hotel', FROM: FROM_S, TO: TO_S, DATE, PICK, TAG = `${DOC}-${ID}-${KIND}` } = process.env;
const { browser, page, log, api } = await session(); await page.setViewportSize({ width: 1500, height: 1700 });
const vis = l => l.filter({ visible: true }); const out = { DOC, ID, KIND };
async function setGuests(LBL, POPTXT) { const lbl = vis(page.getByText(new RegExp('^' + LBL + '$', 'i'))).first(); if (!(await lbl.count())) return; const box = await lbl.boundingBox(); await page.mouse.click(box.x + 200, box.y + 40); await page.waitForTimeout(1500);
      const pop = vis(page.locator('div')).filter({ has: page.getByRole('button', { name: 'Done', exact: true }) }).filter({ hasText: POPTXT }).last();
      const stepper = async (label, target) => { const inp = pop.getByRole('textbox', { name: label }).or(pop.getByLabel(label)).first(); for (let k = 0; k < 8; k++) { const v = +(await inp.inputValue()); if (v === target) break; await pop.getByRole('button', { name: (v < target ? 'Increase ' : 'Decrease ') + label }).first().click().catch(async () => { await inp.fill(String(target)); }); await page.waitForTimeout(400); } };
      await stepper('Adults', ADULTS); await stepper('Children', AGES.length); await page.waitForTimeout(800);
      out.popover = clean(await pop.innerText()).slice(0, 600);
      await page.waitForTimeout(1200); const ageCtl = vis(pop.locator('input'));
      out.ageControls = await ageCtl.evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || x.tagName) + '=' + (x.value || x.innerText)));
      for (let i = 0; i < AGES.length; i++) { const lab = `Child ${i + 1} age`; await page.keyboard.press("Tab"); await page.waitForTimeout(600); const inp = vis(page.getByText(lab, { exact: true })).first().locator("xpath=following::input[1]"); await inp.fill(String(AGES[i])); await page.keyboard.press("Tab"); await page.waitForTimeout(400); if (+(await inp.inputValue()) !== +AGES[i]) { for (let k = 0; k < 18 && +(await inp.inputValue()) < +AGES[i]; k++) { await inp.locator("xpath=following::button[1]").click(); await page.waitForTimeout(250); } } }
      out.popoverAfter = clean(await pop.innerText()).slice(0, 600); await page.screenshot({ path: `reports/Reservation-Validation/shots/p2-${TAG}-guests.png` });
      await pop.getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForTimeout(800); }
const TODAY = new Date(); const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
try {
  await page.goto(`/${DOC}/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByRole('button', { name: 'Product Search' })).last().click(); await page.waitForTimeout(6000);
  out.searchUrl = page.url(); out.searchBanner = clean(await page.locator('main').last().innerText()).slice(0, 300);
  if (KIND === 'hotel') {
    const FROM = new Date(FROM_S + 'T12:00:00'), TO = new Date(TO_S + 'T12:00:00');
    await vis(page.getByPlaceholder(/^(Enter|Search) city$/)).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
    await vis(page.getByPlaceholder('Check-in – Check-out')).first().click(); await page.waitForTimeout(800);
    for (let i = 0; i < +(process.env.NEXTCLICKS ?? monthsAhead(FROM)); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(FROM.getDate()), exact: true }).first().click();
    for (let i = 0; i < monthsAhead(TO) - monthsAhead(FROM); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(TO.getDate()), exact: true }).first().click(); await page.waitForTimeout(800);
    if (await vis(page.getByPlaceholder('Select nationality')).count()) { const n = vis(page.getByPlaceholder('Select nationality')).first(); out.nationalityPrefill = await n.inputValue(); if (!out.nationalityPrefill) { await n.click(); await page.keyboard.type(process.env.NAT || 'India', { delay: 50 }); await page.waitForTimeout(1500); await page.getByRole('option', { name: new RegExp('^' + (process.env.NAT || 'India')) }).first().click(); } }

    if (process.env.SKIPGUESTS !== '1') await setGuests('Rooms & Guests', 'Room 1');
    
    out.paxShown = clean(await vis(page.locator('main')).last().innerText()).match(/\d+ (adults?|guests?|rooms?)[^\n]{0,40}/gi);
    const sr = page.waitForResponse(r => /\/hotel\/search/.test(r.url()), { timeout: 150000 });
    await page.getByRole('button', { name: 'Search Hotels' }).click(); out.searchStatus = (await sr).status(); await page.waitForTimeout(8000);
    await shot(page, `p4-${TAG}-results`);
    const names = await vis(page.locator('main h6, main h5, main [class*=title]')).allInnerTexts(); out.hotels = [...new Set(names.map(s => s.trim()).filter(s => s.length > 3))].slice(0, 25);
    const pickName = out.hotels.find(h => PICK && new RegExp(PICK, 'i').test(h)) || (PICK ? (await vis(page.locator('main').getByText(new RegExp('^' + PICK + '.*', 'i'))).first().innerText().catch(() => null)) : null); out.picked = pickName;
    const name = pickName ? vis(page.locator('main').getByText(pickName, { exact: true })).first() : null;
    const card = name ? name.locator('xpath=ancestor::*[.//button[normalize-space(.)="Add to Itinerary"] or .//button[starts-with(normalize-space(.),"See ")]][1]') : page.locator('main');
    const see = vis(card.getByRole('button', { name: /^See [0-9]+ rooms?/i })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(2500); }
    await shot(page, `p4-${TAG}-rooms`); out.roomButtons = [...new Set(await vis(card.getByRole('button')).allInnerTexts())].slice(0, 30);
    out.roomOffers = (await vis(card.getByRole('button', { name: 'Add to Itinerary', exact: true })).evaluateAll(e => e.map(b => { let p = b; for (let k = 0; k < 6 && p; k++) { p = p.parentElement; if (p && /Policy/.test(p.innerText)) break; } return (p ? p.innerText : '').replace(/\s+/g, ' ').slice(0, 260); }))).slice(0, 12);
    const ri = process.env.ROOMPICK ? Math.max(0, out.roomOffers.findIndex(t => new RegExp(process.env.ROOMPICK, 'i').test(t))) : 0; out.roomIndex = ri;
    const btn = vis(card.getByRole('button', { name: 'Add to Itinerary', exact: true })).nth(ri);
    out.offer = clean(await btn.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]').innerText().catch(() => '')).slice(0, 700);
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(3000);
  } else {
    await vis(page.getByRole('button', { name: /^Activit/ })).first().click(); await page.waitForTimeout(3000);
    await vis(page.getByPlaceholder('Enter destination')).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
    await typeDate(page, vis(page.getByPlaceholder('DD MMM YYYY')).last(), DATE);
    { // 29 Dec: the box is pre-filled from the reservation and closes with "Apply"
      const L = vis(page.getByText(/^Participants$/)).first(); const b = await L.boundingBox(); await page.mouse.click(b.x + 200, b.y + 34); await page.waitForTimeout(1200);
      const pop = vis(page.locator('div')).filter({ has: page.getByRole('button', { name: 'Apply', exact: true }) }).filter({ hasText: 'Adults' }).last();
      out.popover = clean(await pop.innerText()); out.popInputs = await pop.locator('input').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || '?') + '=' + x.value));
      const ageIn = pop.locator('input[aria-label*="age" i], input[placeholder*="age" i]');
      for (let i = 0; i < Math.min(AGES.length, await ageIn.count()); i++) { await ageIn.nth(i).fill(String(AGES[i])); await page.keyboard.press('Tab'); await page.waitForTimeout(300); }
      out.popInputsAfter = await pop.locator('input').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || '?') + '=' + x.value));
      await page.screenshot({ path: `reports/Reservation-Validation/shots/p2-${TAG}-guests.png` });
      await pop.getByRole('button', { name: 'Apply', exact: true }).click(); await page.waitForTimeout(800); }
    const sr = page.waitForResponse(r => /activit/i.test(r.url()) && /search/i.test(r.url()), { timeout: 150000 });
    await page.getByRole('button', { name: 'Search Activities' }).click(); out.searchStatus = (await sr).status(); await page.waitForTimeout(9000);
    await shot(page, `p4-${TAG}-results`);
    out.results = clean(await vis(page.locator('main')).last().innerText()).slice(0, 2500);
    const hit = PICK ? vis(page.getByText(new RegExp(PICK, 'i'))).first() : null;
    const scope = hit && await hit.count() ? hit.locator('xpath=ancestor::*[.//button[contains(normalize-space(.),"Add to Itinerary") or starts-with(normalize-space(.),"Select") or starts-with(normalize-space(.),"See ")]][1]') : page;
    out.picked = hit && await hit.count() ? await hit.innerText() : '(first result)';
    const see = vis(scope.getByRole('button', { name: /^(See|Select|View) / })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(3000); }
    await vis(page.getByRole('button', { name: 'Add to Itinerary' })).first().click(); await page.waitForTimeout(3000);
  }
  const dd = page.locator('.MuiDialog-paper:visible').last();
  if (await dd.count()) { out.addDialog = clean(await dd.innerText()).slice(0, 1200); await shot(page, `p4-${TAG}-add-dialog`); await dd.getByRole('button', { name: /^(Add( to Itinerary| to Quote)?|Confirm|Save|Yes|OK|Continue)/i }).last().click().catch(e => out.dlgErr = e.message.slice(0, 100)); }
  await page.waitForTimeout(12000); out.afterUrl = page.url();
  out.saves = api.filter(c => !/search/i.test(c.url)).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 300)}`);
  await page.goto(`/${DOC}/${ID}`); await page.waitForTimeout(10000); await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  await shot(page, `p4-${TAG}-itinerary`); out.itinerary = clean(await vis(page.locator('main')).last().innerText()).split('Itinerary').pop().slice(0, 1500);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p4-${TAG}-error`); }
fs.writeFileSync(`scratch/res23/p4-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify({ ...out, results: out.results?.slice(0, 800) }, null, 1).slice(0, 6000)); await browser.close();
