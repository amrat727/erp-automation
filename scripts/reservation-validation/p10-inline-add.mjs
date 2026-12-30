// 29 Dec (v1.0.2): add a product through the INLINE "Add product" panel on the reservation Itinerary tab, like a user.
//   ID=894 KIND=hotel|activity CITY=Dubai ADULTS=2 AGES=8 PICK=<hotel/activity regex> ROOMPICK=<room offer regex> DATE=2027-03-14 (activity) ADD=0|1 TAG=N1-hotel
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, KIND = 'hotel', CITY = 'Dubai', PICK, ROOMPICK, DATE, TAG = `${ID}-${KIND}` } = process.env;
const ADULTS = +(process.env.ADULTS || 2), AGES = (process.env.AGES || '').split(',').filter(Boolean), ADD = process.env.ADD === '1';
const { browser, page, api } = await session(); await page.setViewportSize({ width: 1500, height: 1600 });
const vis = l => l.filter({ visible: true }); const out = { ID, KIND, TAG };
const sh = n => shot(page, `../29dec/shots/${TAG}-${n}`);
const panelText = async () => clean(await vis(page.getByText('Add product', { exact: true })).last().locator('xpath=ancestor::*[.//button][3]').innerText().catch(() => ''));
const popover = () => vis(page.locator('.MuiPopover-paper, .MuiPopper-root, [role=dialog], [role=presentation] .MuiPaper-root')).last();
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3000);
  if (!(await vis(page.getByText('Add product', { exact: true })).count())) { await vis(page.getByRole('button', { name: 'Product Search' })).last().click(); await page.waitForTimeout(5000); out.afterProductSearchUrl = page.url(); }
  if (KIND !== 'hotel') { await vis(page.getByRole('button', { name: new RegExp('^' + KIND, 'i') })).last().click(); await page.waitForTimeout(2500); }
  out.panelStart = await panelText(); await sh('panel');
  // city / destination
  const cityLbl = vis(page.getByText(KIND === 'hotel' ? /^City\*?$/ : /^Destination\*?$/)).last();
  const city = cityLbl.locator('xpath=following::input[1]');
  await city.click(); await page.keyboard.type(CITY, { delay: 60 }); await page.waitForTimeout(3000);
  out.cityOptions = (await vis(page.getByRole('option')).allInnerTexts()).map(clean).slice(0, 8);
  await vis(page.getByRole('option')).filter({ hasText: new RegExp(CITY) }).first().click(); await page.waitForTimeout(1500);
  if (DATE) { // activity date: DATE like "14 Mar 2027"
    const d = vis(page.getByText(/^Date\*?$/)).last().locator('xpath=following::input[1]'); out.datePrefill = await d.inputValue().catch(() => '');
    await d.click(); await page.keyboard.press('Control+a'); await d.pressSequentially(DATE, { delay: 60 }); await page.keyboard.press('Tab'); await page.waitForTimeout(800); out.dateSet = await d.inputValue();
  }
  // rooms & guests / participants
  const gLabel = vis(page.getByText(/^(Rooms & guests|Participants|Guests|Passengers)$/i)).last(); const gb = await gLabel.boundingBox();
  await page.mouse.click(gb.x + 120, gb.y + 34); await page.waitForTimeout(1500);
  const pop = popover(); out.guestsBefore = clean(await pop.innerText().catch(() => '')).slice(0, 600);
  out.guestInputsBefore = await pop.locator('input').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || x.name || '?') + '=' + x.value)).catch(() => []);
  out.guestButtons = await pop.locator('button').evaluateAll(e => e.map(b => b.getAttribute('aria-label') || b.innerText.trim()).filter(Boolean)).catch(() => []);
  await sh('guests-before');
  // counters in order: 0 = Adults, 1 = Children; their buttons are just "Increase" / "Decrease" (no field name)
  const stepper = async (label, target) => {
    const idx = /adult/i.test(label) ? 0 : 1;
    for (let k = 0; k < 8; k++) {
      const v = +(await pop.locator('input').nth(idx).inputValue()); if (v === target) return v;
      await pop.getByRole('button', { name: v < target ? 'Increase' : 'Decrease', exact: true }).nth(idx).click(); await page.waitForTimeout(500);
    }
    return +(await pop.locator('input').nth(idx).inputValue());
  };
  out.adultsSet = await stepper('Adults', ADULTS); out.childrenSet = await stepper('Child', AGES.length); await page.waitForTimeout(800);
  const ageIns = pop.locator('input[aria-label*="age" i], input[placeholder*="age" i]');
  out.ageInputCount = await ageIns.count();
  out.popAfterChild = clean(await pop.innerText().catch(() => '')).slice(0, 600);
  out.popInputsAfterChild = await pop.locator('input, [role=combobox]').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || x.getAttribute('role') || '?') + '=' + (x.value ?? x.innerText))).catch(() => []);
  if (!out.ageInputCount && AGES.length) { // age as a select / combobox
    const cb = pop.getByRole('combobox');
    for (let i = 0; i < Math.min(AGES.length, await cb.count()); i++) { await cb.nth(i).click(); await page.waitForTimeout(800);
      await vis(page.getByRole('option')).filter({ hasText: new RegExp(`^\\s*${AGES[i]}\\b`) }).first().click(); await page.waitForTimeout(500); }
  }
  for (let i = 0; i < Math.min(AGES.length, out.ageInputCount); i++) { const a = ageIns.nth(i); await a.click(); await a.fill(String(AGES[i])); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
    const o = vis(page.getByRole('option')); if (await o.count()) await o.filter({ hasText: new RegExp(`^${AGES[i]}\\b`) }).first().click(); }
  out.guestsAfter = clean(await pop.innerText().catch(() => '')).slice(0, 600);
  out.guestInputsAfter = await pop.locator('input').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || '?') + '=' + x.value)).catch(() => []);
  await sh('guests-after');
  const done = pop.getByRole('button', { name: /^(Done|Apply|OK)$/ }); if (await done.count()) await done.first().click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  out.panelBeforeSearch = await panelText();
  // search
  const sr = page.waitForResponse(r => /search/i.test(r.url()) && r.request().method() !== 'OPTIONS', { timeout: 150000 }).catch(() => null);
  await vis(page.getByRole('button', { name: /^Search (Hotels|Activities|Transfers)/ })).last().click(); const resp = await sr; out.searchStatus = resp?.status(); out.searchUrl = resp?.url().replace(/^https:\/\/[^/]+/, '');
  out.searchReq = (resp?.request().postData() || '').slice(0, 800);
  await page.waitForTimeout(9000); await sh('results');
  out.results = (await panelText()).slice(0, 3000);
  if (ADD) {
    const hit = PICK ? vis(page.getByText(new RegExp(PICK, 'i'))).first() : null;
    const card = hit && (await hit.count()) ? hit.locator('xpath=ancestor::*[.//button[contains(normalize-space(.),"Add") or starts-with(normalize-space(.),"See ") or starts-with(normalize-space(.),"Select")]][1]') : page.locator('main');
    out.picked = hit && (await hit.count()) ? await hit.innerText() : '(first)';
    const see = vis(card.getByRole('button', { name: /^(See|Select|View|Show) /i })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(3000); }
    await sh('offers');
    const addBtns = vis(card.getByRole('button', { name: /^(Add|Add to Itinerary|Add to reservation|Book)$/i }));
    out.offers = (await addBtns.evaluateAll(e => e.map(b => { let p = b; for (let k = 0; k < 5 && p; k++) p = p.parentElement; return (p?.innerText || '').replace(/\s+/g, ' ').slice(0, 300); }))).slice(0, 12);
    const ri = ROOMPICK ? Math.max(0, out.offers.findIndex(t => new RegExp(ROOMPICK, 'i').test(t))) : 0; out.offerIndex = ri;
    await addBtns.nth(ri).scrollIntoViewIfNeeded(); await addBtns.nth(ri).click(); await page.waitForTimeout(3000);
    const dd = page.locator('.MuiDialog-paper:visible').last();
    if (await dd.count()) { out.addDialog = clean(await dd.innerText()).slice(0, 1500); await sh('add-dialog'); await dd.getByRole('button', { name: /^(Add( to Itinerary| to Reservation)?|Confirm|Save|Yes|OK|Continue)/i }).last().click().catch(e => out.dlgErr = e.message.slice(0, 120)); }
    await page.waitForTimeout(10000);
    out.toast = clean(await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
    await page.goto(`/reservations/${ID}`); await page.waitForTimeout(9000); await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
    await sh('itinerary'); out.itinerary = clean(await vis(page.locator('main')).last().innerText()).split('Feedback').pop().slice(0, 1800);
  }
} catch (e) { out.error = String(e).split('\n').slice(0, 3).join(' '); await sh('error'); }
out.saves = api.filter(c => !/search|notification/i.test(c.url)).map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 500)} => ${c.res.slice(0, 400)}`);
fs.writeFileSync(`scratch/res29/p10-${TAG}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 9000)); await browser.close();
