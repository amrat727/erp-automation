// 7 Dec 2026 (READ-ONLY, searches only): reservation 000003 > Itinerary > Product Search panel - Hotel / Activity / Transfer tabs, result buttons, date picker past days. Adds are blocked by probe-lib.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1600, height: 1100 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(2500);
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await page.waitForTimeout(2500);
const panel = page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
console.log('PANEL found', await panel.count());
// date picker: past days?
await page.getByPlaceholder('Check-in – Check-out').click(); await page.waitForTimeout(1000);
const cells = await page.locator('[role=gridcell]:visible').evaluateAll(es => es.slice(0, 40).map(e => e.innerText.trim() + (e.disabled || e.getAttribute('aria-disabled') === 'true' || e.className.includes('disabled') ? 'x' : '')));
console.log('CALENDAR (x = disabled):', (await page.locator('[role=presentation] h6, .MuiPickersCalendarHeader-label, [class*=Header-label]').allInnerTexts()).join('|'), JSON.stringify(cells));
await page.screenshot({ path: 'screenshots/res7dec/panel-calendar.png' });
await page.keyboard.press('Escape');
// hotel search Dubai Feb 2027
await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 60 });
await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
await page.getByPlaceholder('Check-in – Check-out').click();
for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next month' }).click();
console.log('MONTH', (await page.locator('[class*=Header-label]:visible, [role=presentation] [aria-live]:visible').allInnerTexts()).join('|'));
await page.getByRole('gridcell', { name: '4', exact: true }).first().click(); await page.getByRole('gridcell', { name: '7', exact: true }).first().click();
for (const s of ['TBO Holidays', 'HotelBeds']) { const c = page.getByRole('button', { name: s, exact: true }); if (await c.isVisible({ timeout: 2000 }).catch(() => false)) await c.click(); }
const sr = page.waitForRequest(r => /\/hotel\/search/.test(r.url()) && r.method() === 'POST');
await page.getByRole('button', { name: 'Search Hotels' }).click();
console.log('HOTEL SEARCH BODY', (await sr).url().replace(/^.*\/pilot/, ''), (await sr).postData());
await page.waitForTimeout(8000);
const see = page.locator('main').getByRole('button', { name: /^See \d+ rooms/ }).first(); if (await see.isVisible().catch(() => false)) await see.click();
await page.waitForTimeout(1500);
console.log('HOTEL RESULT BUTTONS', JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean).slice(-40)));
const book = page.locator('main').getByRole('button', { name: /^(Book|Add|Select|Add to itinerary)$/ }).first();
console.log('first room line:', clean(await book.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]').innerText().catch(() => '')).slice(0, 400));
await page.screenshot({ path: 'screenshots/res7dec/panel-hotel.png', fullPage: true });
if (await book.count()) { await book.click(); await page.waitForTimeout(3000); const d = page.locator('.MuiDialog-paper:visible').last(); console.log('BOOK CLICK ->', (await d.count()) ? clean(await d.innerText()).slice(0, 1200) : 'no dialog'); await page.screenshot({ path: 'screenshots/res7dec/panel-hotel-book.png' }); await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
for (const tab of ['Activity', 'Transfer']) {
  await page.locator('main').getByRole('button', { name: tab, exact: true }).first().click(); await page.waitForTimeout(2000);
  console.log(tab.toUpperCase() + ' FORM', clean(await page.locator('main').innerText()).split('Add product')[1]?.slice(0, 700));
  console.log(tab + ' inputs', JSON.stringify(await page.locator('main input:visible').evaluateAll(es => es.map(e => e.placeholder + '|' + e.value))));
  await page.screenshot({ path: `screenshots/res7dec/panel-${tab}.png` });
}
console.log('BLOCKED', JSON.stringify(log));
await browser.close();
