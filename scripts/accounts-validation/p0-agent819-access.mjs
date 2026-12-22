// READ ONLY: agent 819 Access tab - what products / edit options
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/agents/819'); await page.waitForTimeout(10000);
await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(6000);
const main = page.locator('main');
console.log((await main.innerText()).replace(/\s+/g, ' ').slice(0, 2500));
await main.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
console.log('CHECKBOXES', JSON.stringify(await main.getByRole('checkbox').evaluateAll(es => es.map(e => (e.closest('label')?.innerText || e.getAttribute('aria-label') || e.name) + '=' + e.checked))));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-agent819-access-edit.png', fullPage: true });
await browser.close();
