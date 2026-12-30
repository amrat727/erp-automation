// 29 Dec (v1.0.2): add a product through the new GRID LINE (Add Product -> Date / Type / City / Partner / Product) on the Itinerary tab.
//   ID=894 DAY="14 Mar 2027" TYPE="Desert Safari" CITY=Dubai PARTNER=<regex|first> PRODUCT=<regex|first> SAVE=0|1 TAG=N1-safari
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, DAY, TYPE, CITY = 'Dubai', PARTNER, PRODUCT, TAG = `${ID}-grid` } = process.env; const SAVE = process.env.SAVE === '1';
const { browser, page, api } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const out = { ID, TAG, steps: {} };
const sh = n => shot(page, `../29dec/shots/${TAG}-${n}`);
const newRow = () => vis(page.locator('tbody tr, [role=row]')).filter({ hasText: /New$|New\b/ }).last();
const rowState = async () => (await newRow().locator('input, [role=combobox]').evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || '?') + '=' + (x.value ?? x.innerText)))).join(' | ');
const choose = async (ph, re, key) => {
  const inp = vis(newRow().getByPlaceholder(ph)).first(); await inp.click(); await page.waitForTimeout(1800);
  if (!(await vis(page.getByRole('option')).count())) { await inp.press('ArrowDown'); await page.waitForTimeout(2500); }
  if (!(await vis(page.getByRole('option')).count())) { const b = newRow().getByRole('button', { name: 'Open', exact: true }).nth({ Type: 0, City: 1, Partner: 2, Product: 3 }[ph]); await b.click(); await page.waitForTimeout(3000); }
  if (!(await vis(page.getByRole('option')).count()) && re && /^[A-Za-z]/.test(re)) { await inp.pressSequentially(re.replace(/[^A-Za-z ].*$/, '').slice(0, 5), { delay: 80 }); await page.waitForTimeout(3000); }
  out.steps[key + 'NoOptionsText'] = clean(await vis(page.locator('.MuiAutocomplete-noOptions, .MuiAutocomplete-loading')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  out.steps[key + 'Options'] = (await vis(page.getByRole('option')).allInnerTexts()).map(clean).slice(0, 20);
  const o = re ? vis(page.getByRole('option')).filter({ hasText: new RegExp(re, 'i') }).first() : vis(page.getByRole('option')).first();
  await o.click(); await page.waitForTimeout(2000); out.steps[key + 'After'] = await rowState();
};
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('button', { name: 'Add Product', exact: true })).last().click(); await page.waitForTimeout(2500);
  out.steps.start = await rowState(); await sh('row-new');
  if (DAY) { // the date cell has a calendar button; type the date
    const d = vis(newRow().locator('input')).first(); await d.click(); await page.keyboard.press('Control+a'); await d.pressSequentially(DAY, { delay: 50 }); await page.keyboard.press('Tab'); await page.waitForTimeout(1200);
    out.steps.dateAfter = await rowState();
  }
  await choose('Type', `^${TYPE}`, 'type');
  await choose('City', CITY, 'city').catch(e => out.steps.cityErr = String(e).slice(0, 150));
  await choose('Partner', PARTNER, 'partner').catch(e => out.steps.partnerErr = String(e).slice(0, 150));
  await choose('Product', PRODUCT, 'product').catch(e => out.steps.productErr = String(e).slice(0, 150));
  await page.waitForTimeout(3000); await sh('row-filled');
  out.rowText = clean(await newRow().innerText().catch(() => '')); out.rowButtons = await newRow().locator('button').evaluateAll(e => e.map(b => b.getAttribute('aria-label') || b.title || b.innerText.trim()));
  out.pageAfterFill = clean(await vis(page.locator('main')).last().innerText()).split('Feedback').pop().slice(0, 2500);
  const dlg = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
  if (await dlg.count()) { out.dialog = clean(await dlg.innerText()).slice(0, 2500); await sh('dialog'); }
  if (SAVE) {
    const saveBtn = (await dlg.count()) ? dlg.getByRole('button', { name: /^(Save|Add|Add to Itinerary|Confirm)/i }).last() : vis(page.getByRole('button', { name: /^(Save|Save changes|Save all)$/i })).last();
    if (await saveBtn.count()) { await saveBtn.click(); await page.waitForTimeout(8000); }
    out.toast = clean(await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
    await page.goto(`/reservations/${ID}`); await page.waitForTimeout(9000); await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
    await sh('itinerary'); out.itinerary = clean(await vis(page.locator('main')).last().innerText()).split('Feedback').pop().slice(0, 2000);
  }
} catch (e) { out.error = String(e).split('\n').slice(0, 3).join(' '); await sh('error'); }
out.saves = api.filter(c => !/search|notification/i.test(c.url)).map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 500)} => ${c.res.slice(0, 400)}`);
fs.writeFileSync(`scratch/res29/p11-${TAG}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 9000)); await browser.close();
