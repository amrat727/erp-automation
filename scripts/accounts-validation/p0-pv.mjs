// READ ONLY: Payment voucher "Paid to" + account picker - can an agent refund be paid? (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/paymentvouchers'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Add Payment Voucher' }).click(); await page.waitForTimeout(4000);
const d = page.locator('[role=dialog]:visible').last();
console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '/' + (e.getAttribute('role') || '') + '=' + e.value))).join(' ; '));
const paid = d.locator('input').first(); await paid.click(); await paid.pressSequentially('Arabian', { delay: 50 }); await page.waitForTimeout(2500);
console.log('PAIDTO OPTIONS', (await page.getByRole('option').allInnerTexts()).join(' | ') || '(free text, no list)');
await page.keyboard.press('Escape');
const acc = d.getByPlaceholder('Account').first(); await acc.click(); await acc.pressSequentially('1200', { delay: 50 }); await page.waitForTimeout(2500);
console.log('ACCOUNT 1200 OPTIONS', (await page.getByRole('option').allInnerTexts()).join(' | ') || 'none');
await acc.fill(''); await acc.pressSequentially('2200', { delay: 50 }); await page.waitForTimeout(2500);
console.log('ACCOUNT 2200 OPTIONS', (await page.getByRole('option').allInnerTexts()).join(' | ') || 'none');
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-pv-form.png' });
await browser.close();
