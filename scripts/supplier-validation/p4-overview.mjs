// Supplier Overview tab in Edit mode. MODE=probe (saves blocked): one wrong value per case, press Save, read messages.
// MODE=fill (WRITE, our own supplier 602): fill the realistic details and save. MODE=one CASE=<id> (WRITE): send one wrong value for real (our own record only).
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602, MODE = process.env.MODE || 'probe';
const vis = l => l.filter({ visible: true });
const { browser, page, log, api } = await session({ allowWrites: MODE !== 'probe' }); await page.setViewportSize({ width: 1500, height: 1300 });
const field = (label, tag = 'input') => vis(page.locator(`xpath=//main//*[normalize-space(text())="${label}"]/following::${tag}[1]`)).first();
async function edit() { await page.goto(`/suppliers/${ID}/overview`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000); }
async function save() { const b = vis(page.getByRole('button', { name: 'Save', exact: true })).last(); const en = await b.isEnabled(); if (en) await b.click();
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; } await page.waitForTimeout(2500);
  return { saveEnabled: en, messages: [...new Set((await vis(page.locator('.Mui-error, .MuiFormHelperText-root, [role=alert], [role=status], .MuiAlert-message')).allInnerTexts()).map(clean).filter(Boolean))] }; }
const long = n => 'Al Wasl Desert Adventures and Dhow Cruises Tourism Company LLC Dubai '.repeat(4).slice(0, n);
const CASES = { 'name-151': ['Name', long(151)], 'legal-201': ['Legal name', long(201)], 'web-bad': ['Website', 'alwasl adventures'], 'email-bad': ['Email', 'reservations@'],
  'phone-letters': ['Phone', 'call the office'], 'phone-long': ['Phone', '+971 4 338 5120 / +971 50 123 4567 / +971 55 765 4321 / +971 4 338 5121'],
  'lat-200': ['Latitude', '200'], 'lng-minus500': ['Longitude', '-500'], 'airport-km-minus': ['Airport distance (km)', '-5'], 'centre-km-99999': ['City centre (km)', '99999'],
  'iata-bad': ['Nearest airport', 'DUBAI AIRPORT TERMINAL 3'] };
const out = {};
try {
  if (MODE === 'probe' || MODE === 'one') {
    for (const [id, [lab, val]] of Object.entries(CASES)) { if (MODE === 'one' && id !== process.env.CASE) continue; log.length = 0;
      await edit(); const f = field(lab, /Inclusions|notes|Street/.test(lab) ? 'textarea' : 'input'); await f.fill(val); const stored = await f.inputValue();
      const r = await save(); out[id] = { typed: val.length, kept: stored.length, ...r, triedToSave: log.filter(l => /(BLOCKED|SENT) (PUT|POST)/.test(l)).map(l => l.slice(0, 300)), api: api.splice(0).map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`) };
      await shot(page, `p4-${id}`, false); console.log(id.padEnd(18), JSON.stringify(out[id]).slice(0, 330)); }
  } else {
    await edit();
    const F = { Name: 'Al Wasl Desert Adventures LLC', 'Legal name': 'Al Wasl Desert Adventures L.L.C.', Website: 'https://www.alwasl-adventures.example', Email: 'alwasl.reservations@example.invalid', Phone: '+971 4 338 5120' };
    for (const [k, v] of Object.entries(F)) await field(k).fill(v);
    const sc = page.getByPlaceholder(/B2B, B2C/); await sc.click(); await page.waitForTimeout(1200); out.salesOptions = await vis(page.getByRole('option')).allInnerTexts();
    await vis(page.getByRole('option', { name: /^B2B$/ })).first().click(); await page.keyboard.press('Escape');
    await field('Street address', 'textarea').fill('Warehouse 14, Street 6B, Al Quoz Industrial Area 3');
    const lm = field('Landmarks'); for (const q of ['Burj Khalifa', 'Dubai Mall']) { await lm.click(); await lm.fill(q); await page.waitForTimeout(1500);
      const o = vis(page.getByRole('option')).filter({ hasText: new RegExp(q, 'i') }).first(); if (await o.count()) await o.click(); else out['noLandmark ' + q] = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape'); }
    await field('Latitude').fill('25.1385'); await field('Longitude').fill('55.2307'); await field('Nearest airport').fill('DXB'); await field('Airport distance (km)').fill('18'); await field('City centre (km)').fill('9');
    await field('Included', 'textarea').fill('Hotel pick-up and drop-off in Dubai (Deira to Dubai Marina), 4x4 dune drive with a licensed desert driver, camel ride, sand-boarding, henna painting, BBQ dinner at the Al Awir camp with vegetarian options, soft drinks, tea, coffee and water, tanoura and fire shows. Dhow cruises: 2-hour cruise, international buffet, soft drinks.');
    await field('Not included', 'textarea').fill('Quad bikes and dune buggies, alcoholic drinks, photos and videos sold at the camp, pick-up outside Dubai (AED 100 per vehicle), tips.');
    await field('Internal notes', 'textarea').fill('Rates renewed every October. Camp at Al Awir, 40 minutes from Downtown Dubai. Private safaris need 24 hours notice; evening safari minimum 2 guests. Night dhow on Dubai Creek and Dubai Marina.');
    await shot(page, 'p4-fill-before'); out.save = await save(); out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`);
    await page.waitForTimeout(3000); out.after = clean(await page.locator('main').last().innerText()).split('Financials\nContent').pop().slice(0, 3000); await shot(page, 'p4-fill-after');
    console.log(JSON.stringify(out, null, 1).slice(0, 5000));
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p4-error'); console.log(out.error); }
const FN = `scratch/sup23/p4-${MODE}.json`; fs.writeFileSync(FN, JSON.stringify({ ...(fs.existsSync(FN) ? JSON.parse(fs.readFileSync(FN, 'utf8')) : {}), ...out }, null, 1));
await browser.close();
