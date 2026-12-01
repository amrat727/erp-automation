// Helper (not a test): READ-ONLY - repeat the Product Search > Activity search (Dubai, 30 days ahead, 2 adults) and capture
// the API response and browser errors behind "This screen hit a problem". Only the search POST goes through.
//   node scripts/probes/probe-activity-crash.mjs [city]
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const CITY = process.argv[2] || 'Dubai';
const { browser, page } = await open({ allow: /\/activity\/search/ });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
page.on('pageerror', e => errors.push('PAGE ERROR: ' + String(e.message).slice(0, 400)));
let resp = null;
page.on('response', async r => { if (/\/activity\/search/.test(r.url())) resp = { status: r.status(), body: (await r.text().catch(() => '')).slice(0, 3000) }; });

await page.goto('/product-search'); await page.waitForTimeout(5000);
if (await page.getByRole('heading', { name: 'Select an agent to continue' }).isVisible().catch(() => false)) {
  await page.locator('main').getByRole('combobox').first().click({ timeout: 90000 });
  await page.keyboard.type('QA Auto B2B Agent', { delay: 20 });
  await page.getByRole('option', { name: /QA Auto B2B Agent/ }).first().click({ timeout: 30000 });
  await page.getByRole('button', { name: 'Continue' }).last().click();
}
await page.getByRole('button', { name: 'Activity', exact: true }).click({ timeout: 60000 });
await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type(CITY, { delay: 50 });
await page.getByRole('option', { name: new RegExp(CITY) }).first().click({ timeout: 30000 });
const day = new Date(Date.now() + 30 * 864e5);
await page.getByPlaceholder('DD MMM YYYY').click();
if (day.getMonth() !== new Date().getMonth()) await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('gridcell', { name: String(day.getDate()), exact: true }).first().click();
await page.screenshot({ path: 'screenshots/supplier-effects/activity-1-form.png' });
await page.getByRole('button', { name: 'Search Activities' }).click();
await page.waitForTimeout(25000);
const text = clean(await page.locator('main').innerText());
console.log('screen:', text.slice(0, 700));
console.log('API /activity/search:', resp ? `${resp.status} ${resp.body.slice(0, 1500)}` : '(no response)');
console.log('browser errors:', JSON.stringify(errors.slice(0, 6)));
fs.mkdirSync('screenshots/supplier-effects', { recursive: true });
await page.screenshot({ path: `screenshots/supplier-effects/activity-2-result-${CITY.toLowerCase().replace(/\W+/g, '-')}.png` });
await browser.close();
