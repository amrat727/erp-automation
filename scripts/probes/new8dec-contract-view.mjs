// 8 Dec 2026 (READ-ONLY, NEW company): open a contract by name without touching anything; full-page screenshot, section titles, and whether "Unsaved changes" shows at once.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const [sup, name, shot] = process.argv.slice(2);
await page.goto(`/suppliers/${sup}/products`); await page.waitForTimeout(7000);
await page.getByRole('tab', { name: 'Contract', exact: true }).first().click(); await page.waitForTimeout(5000);
await page.getByText(name, { exact: false }).first().click(); await page.waitForTimeout(8000);
const main = await page.locator('main').innerText();
console.log('UNSAVED AT LOAD:', /Unsaved changes/i.test(main));
console.log(main.replace(/\n+/g, ' | ').slice(0, 5000));
await page.screenshot({ path: `scratch/${shot || 'contract-full'}.png`, fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
