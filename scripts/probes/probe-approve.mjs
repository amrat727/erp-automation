// Helper (not a test): click Approve on ONE QA draft contract of "Testing season 3" (On hold supplier) and record
// the request, the server answer and the message on screen. Only the approve call goes through (QA record).
//   node scripts/probes/probe-approve.mjs ["QA Auto Contract VQTLKQ USD"]
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const NAME = process.argv[2] || 'QA Auto Contract VQTLKQ USD';
if (!/^QA Auto /.test(NAME)) throw new Error('only QA records');
const log = [];
const { browser, page } = await open({ log, allow: /approve|status/i });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const calls = [];
page.on('response', async r => { if (r.request().method() !== 'GET' && /pilottest/.test(r.url())) calls.push(`${r.request().method()} ${r.url().replace(/^.*?pilottest[^/]*/, '')} -> ${r.status()} ${(await r.text().catch(() => '')).slice(0, 400)}`); });

await page.goto('/suppliers/18/products');
await page.getByText('Choose a product type').waitFor({ timeout: 90000 });
await page.getByRole('button', { name: 'Hotel', exact: true }).last().click();
await page.getByRole('tab', { name: /^Contract$/i }).last().click();
const row = page.locator('main table:visible').last().locator('tbody tr:visible').filter({ hasText: NAME }).first();
await row.waitFor({ timeout: 60000 });
console.log('row before:', clean(await row.innerText()));
await row.getByRole('button', { name: new RegExp('^Approve ' + NAME + '$') }).click();
await page.waitForTimeout(1500);
const dlg = page.getByRole('dialog').last();
if (await dlg.isVisible().catch(() => false)) {
  console.log('dialog:', clean(await dlg.innerText()));
  await dlg.getByRole('button', { name: /approve|yes|confirm/i }).last().click();
}
await page.waitForTimeout(4000);
console.log('messages:', JSON.stringify((await page.locator('[role=alert]:visible, .MuiSnackbar-root:visible, .Toastify__toast:visible').allInnerTexts()).map(clean)));
console.log('row after:', clean(await row.innerText().catch(() => '(row gone)')));
console.log('calls:', JSON.stringify(calls, null, 1));
console.log('blocked:', JSON.stringify(log));
fs.mkdirSync('screenshots/supplier-effects', { recursive: true });
await page.screenshot({ path: 'screenshots/supplier-effects/approve-on-hold-supplier.png' });
await browser.close();
