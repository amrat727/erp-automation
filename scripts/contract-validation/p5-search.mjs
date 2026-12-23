// READ-ONLY (saves blocked, searches allowed): Product Search > Activities > Dubai on DATE with ADULTS + AGES; reads the result card of PICK
// and its options / prices, to check which contract prices the product (Al Wasl: 01 Jan-31 Dec 2027 priority 1 = 150/115, festive 20-31 Dec 2027 priority 0 = 195/140).
import { session, shot, typeDate, clean } from './lib.mjs';
import fs from 'fs';
const ADULTS = +(process.env.ADULTS || 2), AGES = (process.env.AGES || '').split(',').filter(Boolean);
const { DATE = '15 Mar 2027', PICK = 'Evening Desert Safari with BBQ Dinner', TAG = 'search' } = process.env;
const { browser, page, log, api } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1700 });
const vis = l => l.filter({ visible: true }); const out = { DATE, ADULTS, AGES };
const resp = []; page.on('response', async r => { if (/activit/i.test(r.url()) && /search/i.test(r.url())) resp.push(await r.text().catch(() => '')); });
async function setGuests(LBL, POPTXT) { const lbl = vis(page.getByText(new RegExp('^' + LBL + '$', 'i'))).first(); if (!(await lbl.count())) return; const box = await lbl.boundingBox(); await page.mouse.click(box.x + 200, box.y + 40); await page.waitForTimeout(1500);
      const pop = vis(page.locator('div')).filter({ has: page.getByRole('button', { name: 'Done', exact: true }) }).filter({ hasText: POPTXT }).last();
      const stepper = async (label, target) => { const inp = pop.getByRole('textbox', { name: label }).or(pop.getByLabel(label)).first(); for (let k = 0; k < 8; k++) { const v = +(await inp.inputValue()); if (v === target) break; await pop.getByRole('button', { name: (v < target ? 'Increase ' : 'Decrease ') + label }).first().click().catch(async () => { await inp.fill(String(target)); }); await page.waitForTimeout(400); } };
      await stepper('Adults', ADULTS); await stepper('Children', AGES.length); await page.waitForTimeout(800);
      out.popover = clean(await pop.innerText()).slice(0, 600);
      await page.waitForTimeout(1200); const ageCtl = vis(pop.locator('input'));
      out.ageControls = await ageCtl.evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || x.tagName) + '=' + (x.value || x.innerText)));
      for (let i = 0; i < AGES.length; i++) { const lab = `Child ${i + 1} age`; await page.keyboard.press("Tab"); await page.waitForTimeout(600); const inp = vis(page.getByText(lab, { exact: true })).first().locator("xpath=following::input[1]"); await inp.fill(String(AGES[i])); await page.keyboard.press("Tab"); await page.waitForTimeout(400); if (+(await inp.inputValue()) !== +AGES[i]) { for (let k = 0; k < 18 && +(await inp.inputValue()) < +AGES[i]; k++) { await inp.locator("xpath=following::button[1]").click(); await page.waitForTimeout(250); } } }
      out.popoverAfter = clean(await pop.innerText()).slice(0, 600); await page.screenshot({ path: `reports/Contract-Validation/shots/p5-${TAG}-guests.png` });
      await pop.getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForTimeout(800); }

try {
  await page.goto('/product-search'); await page.waitForTimeout(9000);
  { const ag = vis(page.getByPlaceholder('Select agent')).first(); if (await ag.count()) { await ag.click(); await ag.fill(process.env.AGENT || 'Blue Lagoon'); await page.waitForTimeout(2500); out.agentOptions = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option')).nth(+(process.env.AGENTIDX ?? 1)).click(); await page.getByRole('button', { name: /^Continue/ }).click(); await page.waitForTimeout(6000); } }
  await vis(page.getByRole('button', { name: /^Activit/ })).first().click(); await page.waitForTimeout(3000);
  await vis(page.getByPlaceholder('Enter destination')).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
  await typeDate(page, vis(page.getByPlaceholder('DD MMM YYYY')).last(), DATE);
  { await vis(page.locator('xpath=//*[normalize-space(text())="Participants"]/following::input[1]')).first().click(); await page.waitForTimeout(1200);
    for (let k = 0; k < AGES.length; k++) { await vis(page.getByRole('button', { name: 'Increase', exact: true })).nth(1).click(); await page.waitForTimeout(700); }
    const pop = vis(page.locator('div')).filter({ has: page.getByRole('button', { name: 'Apply', exact: true }) }).filter({ hasText: 'Infants' }).last();
    out.popover = clean(await pop.innerText()).slice(0, 500);
    const ageCtl = vis(pop.locator('[role=combobox], select, input')).filter({ hasNot: page.locator('[readonly]') });
    out.popControls = await ageCtl.evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.placeholder || x.tagName) + '=' + (x.value || x.innerText)));
    const ages = vis(page.locator('input[aria-label^="Child "][aria-label$=" age"], [role=combobox][aria-label^="Child "]'));
    for (let i = 0; i < Math.min(AGES.length, await ages.count()); i++) { const c = ages.nth(i); const tag = await c.evaluate(e => e.tagName);
      if (tag === 'SELECT') await c.selectOption(AGES[i]); else { await c.click(); await page.waitForTimeout(800); const o = vis(page.getByRole('option', { name: new RegExp('^' + AGES[i] + '( |$)') })).first(); if (await o.count()) await o.click(); else { await c.press('Control+a'); await c.pressSequentially(AGES[i], { delay: 80 }); await page.keyboard.press('Tab'); } } out['age' + i] = await c.inputValue().catch(() => '?'); }
    out.popoverAfter = clean(await pop.innerText()).slice(0, 500); await pop.getByRole('button', { name: 'Apply', exact: true }).click(); await page.waitForTimeout(800); }
  const sr = page.waitForResponse(r => /activit/i.test(r.url()) && /search/i.test(r.url()), { timeout: 150000 });
  await page.getByRole('button', { name: 'Search Activities' }).click(); out.searchStatus = (await sr).status(); await page.waitForTimeout(9000);
  const hit = vis(page.getByText(new RegExp(PICK, 'i'))).first(); out.found = await hit.count();
  if (out.found) { await hit.scrollIntoViewIfNeeded(); const card = hit.locator('xpath=ancestor::*[.//button][1]'); out.card = clean(await card.innerText()).slice(0, 800);
    await card.screenshot({ path: `reports/Contract-Validation/shots/p5-${TAG}-card.png` }).catch(() => {});
    const see = vis(card.getByRole('button', { name: /^(See|Select|View)/ })).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(4000); out.options = clean(await vis(page.locator('main')).last().innerText()).split(PICK).pop().slice(0, 1500); } }
  await shot(page, `p5-${TAG}-results`);
  const all = resp.join('\n'); const i = all.indexOf(process.env.RAWPICK || PICK); out.raw = i >= 0 ? all.slice(Math.max(0, i - 300), i + 1500) : 'not in search response';
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `p5-${TAG}-error`); }
fs.writeFileSync(`scratch/con23/p5-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 5000));
await browser.close();
