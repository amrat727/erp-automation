// 7 Dec 2026 (READ-ONLY; only the transfer search POST passes): reservation 000003 > Itinerary > Product Search > Transfer,
// Arrival, Dubai, DXB Terminal 1 -> Atlantis The Palm, 4 Feb 2027 -> screenshot of the shuttle card (buttons offered).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.goto('/reservations/3'); await page.waitForTimeout(6000);
await page.getByRole('tab', { name: /^Itinerary/ }).click({ timeout: 90000 }); await page.waitForTimeout(3000);
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await page.waitForTimeout(2000);
await page.getByRole('button', { name: 'Transfer', exact: true }).first().click(); await page.waitForTimeout(1000);
await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
for (const [lbl, want] of [[/^Pickup/, 'DXB Terminal 1'], [/^Drop-off/, 'Atlantis The Palm']]) {
  await page.getByLabel(lbl).filter({ visible: true }).first().click(); await page.waitForTimeout(800);
  await page.getByRole('option', { name: want, exact: true }).click();
}
const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
await date.click(); await page.waitForTimeout(800);
if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
const now = new Date(); const ahead = (2027 - now.getFullYear()) * 12 + 1 - now.getMonth();
for (let i = 0; i < ahead; i++) await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('gridcell', { name: '4', exact: true }).first().click();
await page.getByRole('button', { name: 'Search Transfers' }).click();
const card = page.locator('main').getByText('DXB Airport Shared Shuttle', { exact: true }).first().locator('xpath=ancestor::*[.//button[normalize-space(.)="Book Now" or normalize-space(.)="Add to Itinerary"]][1]');
await card.waitFor({ timeout: 90000 });
await card.scrollIntoViewIfNeeded();
console.log('card: ' + (await card.innerText()).replace(/\s+/g, ' ').slice(0, 400));
console.log('buttons: ' + JSON.stringify((await card.getByRole('button').allInnerTexts()).map(s => s.trim())));
await page.screenshot({ path: 'screenshots/res7dec/transfer-card-book-now-only.png' });
console.log('blocked writes: ' + JSON.stringify(log).slice(0, 300));
await browser.close();
