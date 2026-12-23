// Usage: SPEC=<json file> [SAVE=0] node scripts/package-validation/p1-create.mjs
// Add Package > Manual, filled like a product manager: basics, type + price, agent booking, services (hotel / transfer / tours),
// highlights, inclusions, exclusions, cancellation rules, notes, T&C, then Save Package. Every save is logged.
import { session, shot, clean, rec } from './lib.mjs';
import fs from 'fs';
const S = JSON.parse(fs.readFileSync(process.env.SPEC, 'utf8'));
const SAVE = process.env.SAVE !== '0';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { key: S.key, saves: [], steps: [] };
const step = s => { out.steps.push(s); console.log('·', s); };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 500)}`); });
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, ch => '\\' + ch);
const label = async (re) => ((await vis(page.getByRole('button', { name: re })).first().getAttribute('aria-label')) || '').replace(/^Choose an? (month|year), | now$/g, '');
const pickDay = async (iso) => {
  const d = new Date(iso + 'T00:00:00'); const want = `${MON[d.getMonth()]} ${d.getFullYear()}`;
  for (let k = 0; k < 30; k++) { const hdr = `${await label(/^Choose a month/)} ${await label(/^Choose a year/)}`; if (hdr === want) break;
    await vis(page.getByRole('button', { name: new Date(`1 ${hdr}`) < d ? 'Next month' : 'Previous month', exact: true })).first().click(); await page.waitForTimeout(350); }
  await vis(page.locator('button.MuiPickerDay-root')).filter({ hasText: new RegExp(`^${d.getDate()}$`) }).first().click(); await page.waitForTimeout(500);
};
const opt = async (re) => { await page.waitForTimeout(1500); const o = vis(page.getByRole('option')).filter({ hasText: re }).first();
  if (!(await o.count())) throw Error(`no option ${re}; have: ${(await vis(page.getByRole('option')).allInnerTexts()).slice(0, 10).join(' / ')}`); await o.click(); await page.waitForTimeout(600); };
// multi-select: open once, tick each item, close (the placeholder disappears after the first pick)
const multi = async (ph, items) => { if (!items.length) return; await vis(page.getByPlaceholder(ph)).first().click(); await page.waitForTimeout(900);
  for (const it of items) { await vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + esc(it) + '$') }).first().click(); await page.waitForTimeout(400); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(400); };
const main = () => vis(page.locator('main')).last();
const lines = async (section, items) => { // Highlights / Inclusions / Exclusions: line 1 exists, "Add Line" adds the next
  for (let i = 0; i < items.length; i++) {
    const sel = `input[aria-label="${section} line ${i + 1}"], input[placeholder="${section} line ${i + 1}"]`;
    let f = main().locator(sel).first();
    if (!(await f.count())) { const sec = main().getByText(section, { exact: true }).first(); await sec.locator('xpath=following::button[normalize-space()="Add Line"][1]').click(); await page.waitForTimeout(500); f = main().locator(sel).first(); }
    await f.fill(items[i]);
  } };
try {
  if (S.bundle) { await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await vis(page.getByRole('tab', { name: 'Bundles' })).first().click(); await page.waitForTimeout(3000); await vis(page.getByRole('button', { name: /^Add Bundle/ })).first().click(); await page.waitForTimeout(3500); }
  else await page.goto('/packages/new'); await page.waitForTimeout(6000);
  if (await vis(page.getByText('Manual', { exact: true })).count()) { await vis(page.getByText('Manual', { exact: true })).first().click(); await page.waitForTimeout(3000); }
  await vis(page.getByPlaceholder('Enter name')).first().fill(S.name); step('name');
  await vis(page.getByPlaceholder('From – To')).first().click(); await page.waitForTimeout(1200); await pickDay(S.from); await pickDay(S.to); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  out.validDates = await vis(page.getByPlaceholder('From – To')).first().inputValue(); step('dates ' + out.validDates);
  await vis(page.getByPlaceholder('Select currency')).first().click(); await opt(new RegExp(S.currency)); step('currency');
  for (const [lab, v] of [['Pax min', S.paxMin], ['Pax max', S.paxMax], ['Book Before (days)', S.bookBefore], ['Nights', S.nights]]) if (v != null && await main().getByLabel(lab, { exact: true }).count()) await main().getByLabel(lab, { exact: true }).fill(String(v));
  step('pax / book before / nights');
  await multi('Select cities', S.cities); step('cities');
  await multi('Select themes', S.themes || []); step('themes');
  await main().getByLabel('Description', { exact: true }).or(main().getByPlaceholder('Enter description')).first().fill(S.description); step('description');
  await main().getByRole('button', { name: S.type, exact: true }).click(); await page.waitForTimeout(1200); step('type ' + S.type);
  out.afterType = clean(await main().innerText()).match(/Package type[\s\S]{0,500}/)?.[0];
  if (S.basePrice != null) { const bp = main().getByLabel(/^Base price/).first(); if (await bp.count()) await bp.fill(String(S.basePrice)); else out.noBasePrice = true; }
  if (S.priceBasis && await vis(page.getByPlaceholder('Select price basis')).count()) { await vis(page.getByPlaceholder('Select price basis')).first().click(); await opt(new RegExp(S.priceBasis)); }
  step('price');
  for (const sv of S.services) {
    await main().getByRole('button', { name: 'Add Services' }).click(); await page.waitForTimeout(3500);
    const d = vis(page.locator('[role=dialog]')).last();
    if (sv.city) { await d.getByPlaceholder('Select city').click(); await opt(new RegExp(`^${sv.city}$`)); }
    if (await d.getByPlaceholder('Select day').count()) { await d.getByPlaceholder('Select day').click(); await opt(new RegExp(`^Day ${sv.day}\\b`)); } else out.noDayPicker = true;
    await d.getByRole('button', { name: sv.type, exact: true }).click(); await page.waitForTimeout(3000);
    await d.getByPlaceholder('Search by service or supplier').fill(sv.search || sv.name); await page.waitForTimeout(2500);
    await d.getByText(sv.name, { exact: true }).first().click(); await page.waitForTimeout(600);
    await d.getByRole('button', { name: 'Next' }).click(); await page.waitForTimeout(3000);
    if (sv.type === 'Accommodation') {
      if (sv.nights) await d.getByLabel(/^Nights/).fill(String(sv.nights));
      if (sv.meal) { await d.getByPlaceholder('Any').first().click(); await page.waitForTimeout(1200); out.mealOptions = await vis(page.getByRole('option')).allInnerTexts(); await opt(new RegExp(sv.meal)); }
    }
    if (sv.type === 'Transfer') {
      await d.getByPlaceholder('Code or city').click(); await page.keyboard.type(sv.pickup, { delay: 60 }); await opt(new RegExp(sv.pickupRe));
      await d.getByPlaceholder('Hotel name', { exact: true }).click(); await page.keyboard.type(sv.dropoff, { delay: 60 }); await page.waitForTimeout(2500);
      out.dropoffOptions = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 8);
      if (out.dropoffOptions.length) await opt(new RegExp(sv.dropoffRe)); else await page.keyboard.press('Tab');
    }
    if (sv.time) await d.getByPlaceholder('e.g. 02:30 PM').fill(sv.time);
    out['svcForm ' + sv.name] = clean(await d.innerText()).slice(0, 900);
    await shot(page, `p1-${S.key}-svc-${sv.day}-${sv.type}`);
    await d.getByRole('button', { name: 'Add 1' }).click(); await page.waitForTimeout(2500);
    if (await vis(page.locator('[role=dialog]')).count()) { out['svcStillOpen ' + sv.name] = clean(await vis(page.locator('[role=dialog]')).last().innerText()).slice(0, 600); await page.keyboard.press('Escape'); }
    step('service ' + sv.name);
  }
  const t = clean(await main().innerText()); out.servicesShown = t.slice(t.indexOf('Services'), t.indexOf('Services') + 1400);
  await lines('Highlights', S.highlights || []); await lines('Inclusions', S.inclusions || []); await lines('Exclusions', S.exclusions || []); step('lines');
  out.lineValues = await main().locator('input[placeholder^="e.g."]').evaluateAll(e => e.map(x => x.value));
  const t2 = clean(await main().innerText()); out.policiesSection = t2.slice(t2.indexOf('Policies'), t2.indexOf('Policies') + 700);
  const hasRules = await main().getByRole('button', { name: 'Add Rule' }).count(); if (!hasRules) { out.noCancelRules = true; S.cancel = []; }
  for (const r of S.cancel || []) { await main().getByRole('button', { name: 'Add Rule' }).click(); await page.waitForTimeout(700); }
  // each rule row = From (days before), To (days before), charge type (% / amount), Value - in DOM order after "Cancellation policy"
  const ruleIn = (S.cancel.length ? main().getByText('Cancellation policy', { exact: true }).first() : main().locator('body')).locator('xpath=following::input[not(@type="checkbox")]');
  if (S.cancel.length) out.ruleInputs = await ruleIn.evaluateAll(e => e.slice(0, 16).map(x => `${x.type}|${x.placeholder}|${x.getAttribute('aria-label') || ''}|${x.value}`));
  for (let i = 0; i < (S.cancel || []).length; i++) { const r = S.cancel[i];
    await ruleIn.nth(i * 4).fill(String(r.from)); await ruleIn.nth(i * 4 + 1).fill(String(r.to)); await ruleIn.nth(i * 4 + 3).fill(String(r.pct)); }
  await page.waitForTimeout(800);
  if (S.cancel.length) out.ruleValues = await ruleIn.evaluateAll(e => e.slice(0, 12).map(x => x.value));
  step('cancellation rules');
  if (S.notes && await main().getByLabel('Notes', { exact: true }).count()) await main().getByLabel('Notes', { exact: true }).fill(S.notes); else if (S.notes) out.noNotes = true;
  if (S.terms) await main().getByPlaceholder(/Booking conditions agents/).fill(S.terms);
  await shot(page, `p1-${S.key}-filled`); step('filled');
  if (SAVE) {
    await main().getByRole('button', { name: S.bundle ? 'Save Bundle' : 'Save Package' }).click(); await page.waitForTimeout(8000);
    out.errors = (await vis(page.locator('.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean);
    out.afterUrl = page.url(); await shot(page, `p1-${S.key}-after`);
    const post = out.saves.find(x => /^POST \/packages \d/.test(x));
    const id = (post || '').match(/"id":(\d+)/)?.[1] || page.url().match(/packages\/(\d+)/)?.[1];
    if (id) { out.id = id; rec({ type: 'package', key: S.key, id: +id, name: S.name }); }
  } else out.errorsBeforeSave = (await vis(page.locator('.Mui-error')).allInnerTexts()).map(clean).filter(Boolean);
} catch (e) { out.error = String(e).slice(0, 500); await shot(page, `p1-${S.key}-error`); }
fs.writeFileSync(`scratch/pkg23/p1-${S.key}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 9000));
await browser.close();
