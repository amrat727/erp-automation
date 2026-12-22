// READ ONLY: Product Search > Activity panel inside reservation 819 (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations/819'); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Product Search' }).filter({ visible: true }).last().click(); await page.waitForTimeout(4000);
const tab = page.getByRole('tab', { name: /Activit/ }).or(page.getByRole('button', { name: /^Activit/ })).filter({ visible: true }).first();
console.log('tab', await tab.count()); await tab.click(); await page.waitForTimeout(3000);
console.log('INPUTS', (await page.locator('input:visible').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '=' + e.value))).join(' ; '));
console.log('BTNS', (await buttons(page)).slice(-40).join(' / '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-activity-search.png' });
await browser.close();
