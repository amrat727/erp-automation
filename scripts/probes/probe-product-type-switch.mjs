// Helper (not a test): READ-ONLY - the new product type selector on Supplier > Products (build of 27 Nov 2026)
//   node scripts/probes/probe-product-type-switch.mjs
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s\u200b]+/g, ' ').trim();
await page.goto('/suppliers/18/products');
await page.getByRole('tab', { name: /^Contract$/i }).last().waitFor({ timeout: 90000 }); await page.waitForTimeout(2000);
const sel = page.locator('main button:visible, main [role=combobox]:visible').filter({ hasText: /^(Hotel|Excursion|Private transfer)$/ }).first();
console.log('selector:', await sel.evaluate(e => e.outerHTML.slice(0, 250)));
await sel.click(); await page.waitForTimeout(1500);
console.log('options:', JSON.stringify((await page.locator('[role=menuitem]:visible, [role=option]:visible, [role=menu] li:visible').allInnerTexts()).map(clean)));
const opt = page.locator('[role=menuitem]:visible, [role=option]:visible').filter({ hasText: /Excursion/ }).first();
await opt.click(); await page.waitForTimeout(2500);
console.log('after pick:', clean(await page.locator('main').innerText()).slice(0, 300));
await browser.close();
