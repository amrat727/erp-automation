// Retest 27 Nov 2026 KAN-191 (READ-ONLY, every save blocked): inline "+ Add new <Type>" / '+ Create "<text>"' in dropdowns.
// Opens the create popup from the dropdown, checks the typed text is pre-filled, then Cancel (nothing is saved).
//   node scripts/probes/rt27-inline-create.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
fs.mkdirSync('screenshots/rt27', { recursive: true });
const tryBox = async (tag, box, typed) => {
  try {
    await box.click(); await page.waitForTimeout(1500);
    const opts1 = (await page.getByRole('option').allInnerTexts()).map(clean);
    console.log(`${tag} options (empty):`, JSON.stringify(opts1.filter(o => /add new|create/i.test(o))), `(${opts1.length} options)`);
    await box.fill(typed); await page.waitForTimeout(1500);
    const opts2 = (await page.getByRole('option').allInnerTexts()).map(clean);
    console.log(`${tag} options for "${typed}":`, JSON.stringify(opts2.slice(0, 6)), '| anywhere on page:', JSON.stringify((await page.getByText(/add new|create "/i).allInnerTexts()).map(clean).slice(0, 5)), '| popper:', JSON.stringify((await page.locator('.MuiAutocomplete-popper:visible, [role=presentation]:visible').allInnerTexts()).map(clean).slice(0, 3)));
    await page.screenshot({ path: `screenshots/rt27/KAN-191-${tag}-list.png` });
    const create = page.locator('.MuiAutocomplete-popper:visible').getByText(/^(Create “.*”|\+ ?Add new.*)$/i).first();
    if (await create.count()) {
      await create.click(); await page.waitForTimeout(2500);
      const d = page.getByRole('dialog').last();
      const vals = await d.locator('input:visible').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || e.placeholder || e.name || '') + '=' + e.value).slice(0, 8));
      console.log(`${tag} popup:`, clean(await d.innerText()).slice(0, 250), '| inputs:', JSON.stringify(vals));
      await page.screenshot({ path: `screenshots/rt27/KAN-191-${tag}.png` });
      await d.getByRole('button', { name: /^Cancel$/i }).last().click(); await page.waitForTimeout(1500);
      console.log(`${tag} after Cancel: box value "${await box.inputValue()}" | popup open: ${await page.getByRole('dialog').filter({ hasText: /Add/ }).count()}`);
    }
  } catch (e) { console.log(`${tag} ERROR ${e.message.slice(0, 120)}`); }
};
// Add Supplier: City
await page.goto('/suppliers'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
await page.getByRole('button', { name: /^Add Supplier$/i }).click(); await page.waitForTimeout(3000);
await tryBox('supplier-city', page.getByPlaceholder('Search cities').first(), 'QA Auto Townzz');
await tryBox('supplier-currency', page.getByPlaceholder('Select a currency').first(), 'QAZ');
await tryBox('supplier-department', page.getByPlaceholder('Select a department').first(), 'QA Auto Deptzz');
console.log('\nrequests blocked (nothing saved):', JSON.stringify(log));
await browser.close();
