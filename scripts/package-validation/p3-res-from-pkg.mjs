// Usage: SPEC=<json> [SAVE=0] node scripts/package-validation/p3-res-from-pkg.mjs  (same SPEC as reservation p5 + package, childAges)
// Add Reservation with Itinerary "From a Package" like a user: dates, agent, party, pick the package, see what it offers, Save.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const S = JSON.parse(process.env.SPEC);
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' || process.env.PREVIEW === '1' }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { key: S.key, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 600000)}`); });
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const label = async (re) => ((await vis(page.getByRole('button', { name: re })).first().getAttribute('aria-label')) || '').replace(/^Choose an? (month|year), | now$/g, '');
const pickDay = async (iso) => {
  const d = new Date(iso + 'T00:00:00'); const want = `${MON[d.getMonth()]} ${d.getFullYear()}`;
  for (let k = 0; k < 30; k++) {
    const hdr = `${await label(/^Choose a month/)} ${await label(/^Choose a year/)}`;
    if (hdr === want) break;
    const later = new Date(`1 ${hdr}`) < d;
    await vis(page.getByRole('button', { name: later ? 'Next month' : 'Previous month', exact: true })).first().click(); await page.waitForTimeout(350);
  }
  const cell = vis(page.locator('button.MuiPickerDay-root')).filter({ hasText: new RegExp(`^${d.getDate()}$`) }).first();
  out['disabled ' + iso] = await cell.isDisabled();
  await cell.click(); await page.waitForTimeout(600);
};
const combo = async (ph, typed, re, key) => {
  const c = vis(page.getByPlaceholder(ph)).first(); await c.click(); if (typed) await page.keyboard.type(typed, { delay: 50 });
  await page.waitForTimeout(1800); out[key] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 12);
  await vis(page.getByRole('option')).filter({ hasText: new RegExp(re, 'i') }).first().click(); await page.waitForTimeout(1000);
};
try {
  await page.goto('/reservations/new'); await vis(page.getByPlaceholder('Arrival – Departure')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByPlaceholder('Arrival – Departure')).first().click(); await page.waitForTimeout(1200);
  await pickDay(S.from); await pickDay(S.to); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  out.dates = await vis(page.getByPlaceholder('Arrival – Departure')).first().inputValue();
  await combo('Agent', S.agent.slice(0, 12), S.agent, 'agentOptions');
  out.currencyPrefill = await vis(page.locator('main input')).evaluateAll(e => e.map(x => x.value).filter(v => /Dirham|Pound|Dollar|Euro|AED|GBP/.test(v)).join(', '));
  if (!out.currencyPrefill && S.currency) await combo(/currency/i, '', S.currency, 'currencyOptions');
  const ex = vis(page.getByPlaceholder('Exchange Type')).first(); out.exchPrefill = await ex.inputValue(); if (!out.exchPrefill) await combo('Exchange Type', '', S.exch || '.', 'exchOptions');
  if (S.name) await vis(page.getByPlaceholder('Reservation Name')).first().fill(S.name);
  if (S.group) { await vis(page.getByRole('button', { name: 'Group', exact: true })).first().click(); await page.waitForTimeout(800); }
  const nums = vis(page.locator('main input:not([placeholder]):not([aria-hidden=true])'));
  out.counters = await nums.evaluateAll(e => e.map(x => x.value));
  const setN = async (i, v) => { const n = nums.nth(i); await n.click({ clickCount: 3 }); await n.fill(String(v)); await page.keyboard.press('Tab'); await page.waitForTimeout(500); };
  if (S.adults !== undefined) await setN(0, S.adults);
  if (S.children) await setN(1, S.children);
  if (S.childAges) { out.childFields = await vis(page.locator('main input')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || '') + '=' + x.value)); const ages = vis(page.locator('main').getByPlaceholder(/age/i)); for (let i = 0; i < S.childAges.length && i < await ages.count(); i++) await ages.nth(i).fill(String(S.childAges[i])); }
  if (S.package) { await vis(page.getByText('From a Package', { exact: true })).first().click(); await page.waitForTimeout(3000);
    const box = vis(page.locator('[role=dialog], main')).last(); out.pkgPicker = clean(await box.innerText()).slice(-2500); await shot(page, 'p3-' + S.key + '-picker');
    const pp = vis(page.getByPlaceholder(/package/i)).first(); if (await pp.count()) { await pp.click(); await page.waitForTimeout(1500); out.pkgOptions = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 30); const o = vis(page.getByRole('option')).filter({ hasText: S.package }).first(); if (await o.count()) await o.click(); else out.pkgMissing = true; await page.waitForTimeout(3000); }
    else { const c = vis(page.getByText(S.package)).first(); if (await c.count()) { await c.click(); await page.waitForTimeout(3000); } else out.pkgMissing = true; }
    out.afterPick = clean(await vis(page.locator('[role=dialog], main')).last().innerText()).slice(-3000); await shot(page, 'p3-' + S.key + '-picked'); }
  if (S.ref) await vis(page.getByPlaceholder('Client Reference')).first().fill(S.ref);
  if (S.remarks) await vis(page.getByPlaceholder('Remarks')).first().fill(S.remarks);
  if (S.forName) await vis(page.getByPlaceholder('Actual Name')).first().fill(S.forName);
  await shot(page, `p3-${S.key}-form`);
  if (process.env.SAVE === '0') { out.blockedSave = true; throw Error('SAVE=0 stop before Save'); }
  await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(7000);
  out.errors = (await vis(page.locator('.Mui-error')).allInnerTexts().catch(() => [])).filter(t => t.trim() && t !== '\u200b');
  out.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
  out.url = page.url(); await shot(page, `p3-${S.key}-after`);
  const m = out.saves.find(s => /^POST \/reservations 201/.test(s)); if (m) { out.id = m.match(/"id":(\d+)/)?.[1]; out.ref = m.match(/"ref":"(\d+)/)?.[1]; }
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p3-${S.key}-error`); }
fs.writeFileSync(`scratch/pkg23/p3-${S.key}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
