// WRITE (our own supplier 602): Tax and documents. Try 1: VAT + default tax, brochure fee off -> Done (KAN bug check).
// Try 2 (workaround a user would try): switch brochure fee on, pick Percentage, switch it off again, Done.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602;
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const out = {};
async function open() { await page.goto(`/suppliers/${ID}/financials`); await page.waitForTimeout(9000); await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  await main().locator('xpath=.//*[normalize-space(text())="VAT"]/following::input[1]').fill('100384726500003');
  const tax = main().locator('xpath=.//*[normalize-space(text())="Default tax"]/following::input[1]'); if (!/UAE VAT 5/.test(await tax.inputValue())) { await tax.click(); await page.waitForTimeout(1000); await vis(page.getByRole('option')).filter({ hasText: /UAE VAT 5%/ }).first().click(); } }
async function done(tag) { api.length = 0; await vis(page.getByRole('button', { name: /^(Done|Save)$/ })).last().click();
  for (let i = 0; i < 15; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; } await page.waitForTimeout(2500);
  out[tag] = { toast: await toast(page), shown: [...new Set((await vis(page.locator('.Mui-error, [role=alert], .MuiAlert-message')).allInnerTexts()).map(clean).filter(Boolean))], unsaved: await vis(page.getByText('Unsaved changes')).count(),
    api: api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`) }; await shot(page, 'p6b-' + tag, false); }
try {
  await open(); await done('try1-brochure-off');
  if (out['try1-brochure-off'].api.some(a => / 400 /.test(a))) {
    const sw = main().locator('input[aria-label="Supplier pays a brochure fee"]'); await sw.click(); await page.waitForTimeout(1500);
    out.brochureFields = clean(await main().innerText()).split('Supplier pays a brochure fee').pop().slice(0, 400); await shot(page, 'p6b-brochure-on', false);
    const t = vis(main().locator('xpath=.//*[normalize-space(text())="Supplier pays a brochure fee"]/following::input[@role="combobox" or @type="text"][1]')).first();
    if (await t.count()) { await t.click(); await page.waitForTimeout(1000); out.brochureTypeOptions = await vis(page.getByRole('option')).allInnerTexts(); const o = vis(page.getByRole('option')).filter({ hasText: /Percent/ }).first(); if (await o.count()) await o.click(); else await page.keyboard.press('Escape'); }
    await sw.click(); await page.waitForTimeout(800); await done('try2-on-then-off');
  }
  out.after = clean(await main().innerText()).split('Tax and documents').pop().slice(0, 400);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p6b-error'); }
fs.writeFileSync('scratch/sup23/p6b.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 4000));
await browser.close();
