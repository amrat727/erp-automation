// READ-ONLY (saves blocked): wrong inputs on the Add Supplier form, one fresh form per case, like a user typing.
// For each case: fill a valid base, change ONE field to the wrong value, press Save, record messages and whether the form tried to save.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const vis = l => l.filter({ visible: true });
const long = n => ('Al Wasl Desert Adventures and Dhow Cruises Tourism Company LLC Dubai ').repeat(4).slice(0, n);
const CASES = [
  ['name-150', { name: long(150) }], ['name-151', { name: long(151) }], ['name-spaces', { name: '     ' }], ['name-symbols', { name: '<b>Al Wasl</b> & Co. #1 !!' }],
  ['days-minus', { days: '-5' }], ['days-400', { days: '400' }], ['days-empty', { days: '' }], ['days-letters', { daysType: 'abc' }], ['days-decimal', { days: '7.5' }],
  ['adv-150pct', { adv: '150' }], ['adv-minus', { adv: '-10' }], ['adv-fixed-minus', { advType: 'Fixed amount', adv: '-100' }],
  ['advdue-minus', { advDue: '-3' }], ['advdue-1000', { advDue: '1000' }], ['no-product', { noProduct: true }], ['no-currency', { noCurrency: true }],
];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const res = {};
const { browser, page, log } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
async function pickCombo(input, q, re) { await input.click(); if (q) await input.fill(q); await page.waitForTimeout(1500);
  await vis(page.getByRole('option')).filter({ hasText: re }).first().click(); await page.waitForTimeout(400); }
for (const [id, c] of CASES) { if (ONLY && !ONLY.test(id)) continue;
  const r = res[id] = {}; log.length = 0;
  try {
    await page.goto('/suppliers/new'); await page.getByPlaceholder('Supplier trading name').waitFor({ timeout: 90000 }); await page.waitForTimeout(1500);
    const name = page.getByPlaceholder('Supplier trading name');
    if (c.name !== undefined) await name.fill(c.name); else await name.fill('Al Wasl Desert Adventures LLC');
    r.nameValueLen = (await name.inputValue()).length;
    await pickCombo(page.getByPlaceholder('Search cities'), 'Dubai', /^Dubai — Dubai/);
    if (!c.noCurrency) await pickCombo(page.getByPlaceholder('Select a currency'), '', /UAE Dirham/);
    const nums = vis(page.locator('main input[type=number]'));
    if (c.days !== undefined) await nums.nth(0).fill(c.days);
    if (c.daysType) { await nums.nth(0).click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await page.keyboard.type(c.daysType, { delay: 60 }); }
    if (c.advType) { const at = vis(page.locator('main [role=combobox]')).filter({ hasText: '' }); const box = page.locator('main input[role=combobox][value="Percentage"]');
      await box.click(); await page.waitForTimeout(800); await vis(page.getByRole('option', { name: c.advType })).first().click(); await page.waitForTimeout(500); }
    if (c.adv !== undefined) await nums.nth(1).fill(c.adv);
    if (c.advDue !== undefined) await nums.nth(2).fill(c.advDue);
    if (!c.noProduct) await page.locator('[role=checkbox][aria-label="Desert Safari"]').click();
    r.values = await nums.evaluateAll(e => e.map(x => x.value));
    await vis(page.getByRole('button', { name: 'Save', exact: true })).first().click(); await page.waitForTimeout(3500);
    r.messages = [...new Set((await vis(page.locator('.Mui-error, .MuiFormHelperText-root, [role=alert], [role=status], .MuiAlert-message')).allInnerTexts()).map(clean).filter(Boolean))];
    r.triedToSave = log.filter(l => /BLOCKED POST/.test(l)).map(l => l.slice(0, 600));
    r.url = page.url();
    await shot(page, 'p1-' + id, false);
  } catch (e) { r.error = String(e).slice(0, 300); await shot(page, 'p1-' + id + '-error', false); }
  console.log(id.padEnd(16), r.error || `len ${r.nameValueLen} vals ${JSON.stringify(r.values)} | ${r.messages?.join(' / ').slice(0, 160)} | save tried: ${r.triedToSave?.length}`);
}
const F = 'scratch/sup23/p1-probe.json'; const prev = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
fs.writeFileSync(F, JSON.stringify({ ...prev, ...res }, null, 1));
await browser.close();
