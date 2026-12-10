// READ-ONLY probe for KAN-149 (BUG-134): open Add contract on a hotel supplier and read the default
// Valid from / Sell from dates. Run it between 00:00 and 04:00 UAE time. Every save is blocked (probe-lib).
//   SHOTS=<folder> node scripts/probes/kan149-contract-default-date.mjs <supplierId>
import { open, text } from '../lib/probe-lib.mjs';

const id = process.argv[2];
const SHOTS = process.env.SHOTS || '.';
const log = [];
const { browser, page } = await open({ log });
// FAKE_TIME (e.g. 2026-12-11T02:00:00+04:00) makes the browser clock read that moment, so the 00:00-04:00 UAE window
// can be checked at any hour (the default dates are worked out in the browser).
if (process.env.FAKE_TIME) await page.clock.install({ time: new Date(process.env.FAKE_TIME) });
const now = process.env.FAKE_TIME ? new Date(process.env.FAKE_TIME) : new Date();
console.log('Dubai now:', now.toLocaleString('en-GB', { timeZone: 'Asia/Dubai' }), '| UTC now:', now.toLocaleString('en-GB', { timeZone: 'UTC' }), process.env.FAKE_TIME ? '(browser clock set)' : '');

await page.goto(`/suppliers/${id}/products`);
await page.getByRole('tab', { name: 'Products' }).first().waitFor({ timeout: 90000 });
await page.waitForTimeout(3000);
// pick the hotel product type, unless it is already the only (pre-selected, disabled) one
const hotel = page.locator('main').getByText(/^(Hotel|Accommodation)$/).first();
if (await hotel.isEnabled().catch(() => false)) await hotel.click({ timeout: 30000 });
await page.getByRole('tab', { name: 'Contract' }).first().click({ timeout: 60000 }).catch(async () => page.getByText('Contract', { exact: true }).first().click());
await page.waitForTimeout(2500);
await page.getByRole('button', { name: /add contract/i }).first().click({ timeout: 60000 });
await page.waitForTimeout(4000);
const dates = await page.locator('main input:visible').evaluateAll(els => els.map(e => ({ label: e.getAttribute('aria-label') || e.closest('div')?.parentElement?.querySelector('label')?.textContent || '', value: e.value })).filter(x => /\d{1,2}[\s/-]\w{2,3}[\s/-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}/.test(x.value)));
console.log('date fields:', JSON.stringify(dates));
await page.screenshot({ path: `${SHOTS}/KAN-149-add-contract-dates.png`, fullPage: false });
console.log('blocked/sent:', log);
await browser.close();
