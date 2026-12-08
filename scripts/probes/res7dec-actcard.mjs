// 7 Dec 2026 (READ-ONLY; only the activity search POST passes): reservation 000003 > Itinerary > Product Search > Activity,
// Dubai 5 Feb 2027, 2 participants -> screenshot of the Desert Safari card ("From AED x per person") and its options.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.goto('/reservations/3'); await page.waitForTimeout(6000);
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(3000);
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await page.waitForTimeout(2000);
await page.getByRole('button', { name: 'Activity', exact: true }).first().click(); await page.waitForTimeout(1000);
await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 60 });
await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
await date.click(); await page.waitForTimeout(800);
if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
const now = new Date(); const ahead = (2027 - now.getFullYear()) * 12 + 1 - now.getMonth();
for (let i = 0; i < ahead; i++) await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('gridcell', { name: '5', exact: true }).first().click();
await page.getByRole('button', { name: 'Search Activities' }).click();
const card = page.locator('main').getByText('Desert Safari', { exact: true }).first().locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ")]][1]');
await card.waitFor({ timeout: 90000 });
await card.scrollIntoViewIfNeeded();
console.log('card: ' + (await card.innerText()).replace(/\s+/g, ' '));
await page.screenshot({ path: 'screenshots/res7dec/activity-card-per-person.png' });
await card.getByRole('button', { name: /See [0-9]+ option/ }).first().click(); await page.waitForTimeout(2000);
await card.scrollIntoViewIfNeeded();
console.log('options: ' + (await card.innerText()).replace(/\s+/g, ' ').slice(0, 400));
await page.screenshot({ path: 'screenshots/res7dec/activity-card-options.png' });
console.log('blocked writes: ' + JSON.stringify(log).slice(0, 300));
await browser.close();
