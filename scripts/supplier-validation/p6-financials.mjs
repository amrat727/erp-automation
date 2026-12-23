// WRITE (our own supplier 602): Financials > Edit: add USD (Days before arrival 14, 30% advance 21 days), default tax UAE VAT 5%, VAT number; read Remove/default buttons; Done.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602;
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const out = {};
async function pickIn(root, input, re) { await input.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: re }).first().click(); await page.waitForTimeout(400); }
try {
  await page.goto(`/suppliers/${ID}/financials`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  out.rowButtons = await main().locator('button').evaluateAll(b => b.filter(x => x.getBoundingClientRect().width && /AED|default|Remove|bank/i.test((x.getAttribute('aria-label') || '') + (x.title || '') + x.innerText)).map(x => `${x.getAttribute('aria-label') || x.innerText} dis=${x.disabled} title=${x.title}`));
  await vis(page.getByRole('button', { name: 'Add Currency' })).last().click(); await page.waitForTimeout(2500);
  const d = vis(page.locator('[role=dialog]')).last();
  await pickIn(d, d.getByPlaceholder('Select a currency'), /US Dollar/);
  await pickIn(d, d.getByPlaceholder('Select a branch'), /^Dubai Head Office/);
  await pickIn(d, d.getByPlaceholder('Select a department'), /^Ground Handling/);
  await pickIn(d, d.locator('input[value="Days after invoice"]'), /^Days before arrival$/);
  await d.getByPlaceholder('Number of days').fill('14'); await d.getByPlaceholder('0', { exact: true }).fill('30'); await d.getByPlaceholder('Optional').fill('21');
  const ca = d.getByPlaceholder('From the service type'); await ca.click(); await page.waitForTimeout(1200); out.costAccountOptions = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape');
  await shot(page, 'p6-usd-filled', false);
  await d.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(3000);
  out.afterUsd = await toast(page);
  const tax = main().locator('xpath=.//*[normalize-space(text())="Default tax"]/following::input[1]'); await pickIn(main(), tax, /UAE VAT 5%/);
  const vat = main().locator('xpath=.//*[normalize-space(text())="VAT"]/following::input[1]'); out.vatInput = await vat.evaluate(e => `${e.type} ph=${e.placeholder} aria=${e.getAttribute('aria-label')}`).catch(() => 'none');
  if (/text/.test(out.vatInput) && !/None|Select/.test(out.vatInput)) { await vat.fill('ABC-123'); out.vatBadKept = await vat.inputValue(); await vat.fill('100384726500003'); }
  await shot(page, 'p6-before-done');
  await vis(page.getByRole('button', { name: /^(Done|Save)$/ })).last().click();
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
  out.toast = await toast(page); await page.waitForTimeout(3000);
  out.after = clean(await main().innerText()).split('Financials\nContent').pop().slice(0, 1500); await shot(page, 'p6-after');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p6-error'); }
out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.req.slice(0, 300)} => ${a.res.slice(0, 200)}`);
fs.writeFileSync('scratch/sup23/p6.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 7000));
await browser.close();
