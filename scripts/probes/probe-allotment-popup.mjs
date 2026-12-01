// Helper (not a test): READ-ONLY - open the "Deactivate allotment?" popup on an ACTIVE allotment and take a screenshot,
// then press Cancel. Every save is blocked, so nothing changes.
//   node scripts/probes/probe-allotment-popup.mjs [supplierId]
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const SUP = process.argv[2] || '10';   // Marina Bay Hotel
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto(`/suppliers/${SUP}/products`);
await page.locator('main').getByRole('tab', { name: /^Products$/ }).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(4000);
await page.getByRole('button', { name: 'Hotel', exact: true }).last().click({ timeout: 8000 }).catch(() => {});   // a one-product supplier opens it directly
await page.getByRole('tab', { name: /^Allotment$/i }).last().click();
await page.waitForTimeout(3500);
const row = page.locator('main table:visible').last().locator('tbody tr:visible').filter({ has: page.getByRole('switch', { checked: true }) }).first();
console.log('row:', clean(await row.innerText()));
await row.getByRole('switch').click();
const yes = page.getByRole('button', { name: /^Yes, Deactivate$/i }).last();
await yes.waitFor({ timeout: 15000 });
const box = yes.locator('xpath=ancestor::*[.//*[contains(normalize-space(.),"Deactivate allotment")]][1]');
console.log('popup:', clean(await box.innerText()));
fs.mkdirSync('screenshots/bugs', { recursive: true });
await page.screenshot({ path: 'screenshots/bugs/BUG-180-allotment-popup-wording.png' });
await page.getByRole('button', { name: /^Cancel$/ }).last().click();
await page.waitForTimeout(1500);
console.log('switch still on:', await row.getByRole('switch').isChecked(), '| blocked:', JSON.stringify(log));
await browser.close();
