// Helper (not a test): switch OFF the Active switch of ONE QA record on "Testing season 3" > Hotel and record the
// popup, the server answer and the switch afterwards. Only QA records ("QA Auto ...") that are ON are touched.
//   node scripts/probes/probe-deactivate-qa.mjs Promotions "QA Auto Promotion QRQLMM"
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const SUB = process.argv[2] || 'Promotions';
const NAME = process.argv[3] || 'QA Auto Promotion QRQLMM';
if (!/^QA Auto /.test(NAME)) throw new Error('only QA records');
const { browser, page } = await open({ allow: /./ });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const calls = [];
page.on('response', async r => { if (!['GET', 'OPTIONS'].includes(r.request().method()) && /pilottest/.test(r.url()) && !/hubs/.test(r.url())) calls.push(`${r.request().method()} ${r.url().replace(/^.*?pilottest[^/]*/, '')} ${(r.request().postData() || '').slice(0, 200)} -> ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });

await page.goto('/suppliers/18/products');
await page.getByText('Choose a product type').waitFor({ timeout: 90000 });
await page.getByRole('button', { name: 'Hotel', exact: true }).last().click();
await page.getByRole('tab', { name: new RegExp('^' + SUB + '$', 'i') }).last().click();
await page.waitForTimeout(3000);
const row = page.locator('main table:visible').last().locator('tbody tr:visible').filter({ hasText: NAME }).first();
const sw = row.getByRole('switch');
console.log('row:', clean(await row.innerText()), '| switch on:', await sw.isChecked());
if (!(await sw.isChecked())) { console.log('already off - nothing done'); await browser.close(); process.exit(0); }
await sw.click(); await page.waitForTimeout(1500);
const popup = page.getByRole('dialog').last();
const pText = (await popup.isVisible().catch(() => false)) ? clean(await popup.innerText()) : '';
console.log('popup:', pText || '(none)');
console.log('buttons now:', JSON.stringify((await page.getByRole('button').filter({ hasText: /deactivate|yes|confirm|cancel/i }).allInnerTexts()).map(clean)));
const yes = page.getByRole('button', { name: /^Yes, Deactivate$/i }).or(popup.getByRole('button', { name: /Deactivate|Yes|Confirm/ })).last();
if (await yes.isVisible().catch(() => false)) { await yes.click(); await page.waitForTimeout(3000); }
console.log('messages:', JSON.stringify((await page.locator('[role=alert]:visible').allInnerTexts()).map(clean)));
console.log('calls:', JSON.stringify(calls, null, 1));
await page.reload(); await page.waitForTimeout(5000);
await page.getByRole('button', { name: 'Hotel', exact: true }).last().click().catch(() => {});
await page.getByRole('tab', { name: new RegExp('^' + SUB + '$', 'i') }).last().click().catch(() => {});
await page.waitForTimeout(3000);
console.log('after reload switch on:', await row.getByRole('switch').isChecked().catch(e => 'n/a ' + e.message.slice(0, 40)));
fs.mkdirSync('screenshots/supplier-effects', { recursive: true });
await page.screenshot({ path: `screenshots/supplier-effects/deactivate-${SUB.toLowerCase()}.png` });
await browser.close();
