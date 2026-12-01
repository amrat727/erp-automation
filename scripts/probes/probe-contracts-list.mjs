// Helper (not a test): READ-ONLY - the global Contracts list of the 25 Nov build: header cells, row cells,
// and what the Contract / Status column filters look like. Nothing is saved.
//   node scripts/probes/probe-contracts-list.mjs
import { open } from '../lib/probe-lib.mjs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/contracts');
await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
console.log('headers:', JSON.stringify((await page.locator('main thead th').allInnerTexts()).map(clean)));
console.log('header names:', JSON.stringify(await page.getByRole('columnheader').evaluateAll(els => els.map(e => e.getAttribute('aria-label') || e.innerText.trim()))));
const cells = await page.locator('main tbody tr').first().locator('td').allInnerTexts();
console.log('row 1 cells:', JSON.stringify(cells.map(clean)));
for (const h of ['Contract', 'Status']) {
  const th = page.getByRole('columnheader', { name: new RegExp(h) }).first();
  console.log(`[${h}] header html buttons:`, JSON.stringify(await th.locator('button, [role=button], span[aria-hidden=true], svg').evaluateAll(els => els.map(e => e.tagName + ':' + (e.getAttribute('aria-label') || e.getAttribute('data-testid') || '')))));
  await th.locator('span[aria-hidden=true]').first().click({ force: true }).catch(e => console.log('click icon:', e.message.slice(0, 60)));
  await page.waitForTimeout(1500);
  console.log(`[${h}] open inputs:`, JSON.stringify(await page.locator('main thead input:visible, [role=listbox]:visible, [role=presentation] input:visible').evaluateAll(els => els.map(e => `${e.tagName} ${e.getAttribute('role') || ''} ${e.placeholder || ''}`))));
  console.log(`[${h}] options:`, JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
  await page.screenshot({ path: `screenshots/supplier-labels/contracts-filter-${h.toLowerCase()}.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
}
console.log('blocked (nothing saved):', JSON.stringify(log));
await browser.close();
