// Helper (not a test): READ-ONLY - on "Testing season 3" Financials, click "Remove AED" (AED is the default currency)
// and record what the screen says. Every save is blocked, so nothing is removed.
//   node scripts/probes/probe-remove-default-currency.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/suppliers/18/financials');
const rm = page.getByRole('button', { name: 'Remove AED' });
await rm.waitFor({ timeout: 90000 }); await page.waitForTimeout(2000);
console.log('AED row:', clean(await rm.locator('xpath=ancestor::tr[1]').innerText().catch(() => '')));
console.log('enabled:', await rm.isEnabled(), '| title:', await rm.getAttribute('title'));
await rm.click(); await page.waitForTimeout(2000);
const dlg = page.getByRole('dialog').last();
console.log('dialog:', (await dlg.isVisible().catch(() => false)) ? clean(await dlg.innerText()) : '(none)');
console.log('messages:', JSON.stringify((await page.locator('[role=alert]:visible, [role=tooltip]:visible').allInnerTexts()).map(clean)));
fs.mkdirSync('screenshots/supplier-effects', { recursive: true });
await page.screenshot({ path: 'screenshots/supplier-effects/remove-default-currency.png' });
const yes = dlg.getByRole('button', { name: /remove|yes|delete/i }).last();
if (await yes.isVisible().catch(() => false)) {
  await yes.click(); await page.waitForTimeout(2500);
  console.log('after confirm messages:', JSON.stringify((await page.locator('[role=alert]:visible').allInnerTexts()).map(clean)));
}
console.log('blocked (nothing saved):', JSON.stringify(log));
await browser.close();
