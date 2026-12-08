// 6 Dec 2026 (READ-ONLY): Accounts > Accounting Settings - what must be set before invoices can be posted. Nothing saved (probe-lib blocks writes).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/'); await page.waitForTimeout(7000);
await page.getByText('Accounts', { exact: true }).first().click(); await page.waitForTimeout(800);
await page.getByText('Configuration', { exact: true }).first().click(); await page.waitForTimeout(1000);
console.log('NAV:', clean(await page.locator('nav, aside').first().innerText()).slice(0, 500));
await page.getByText(/Accounting Settings/).first().click().catch(e => console.log('no link', e.message.slice(0, 80))); await page.waitForTimeout(8000);
console.log('URL:', page.url());
console.log('PAGE:', clean(await page.locator('main').innerText()).slice(0, 2500));
await page.screenshot({ path: 'screenshots/res6dec/accounting-settings.png', fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
