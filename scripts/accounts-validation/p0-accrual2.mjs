// READ ONLY: accrual preview at 31 Dec 2026 + Wallet Setup dialog (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
import { typeDate } from './post-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/payablesaccrual'); await page.waitForTimeout(10000);
await typeDate(page, page.getByPlaceholder('DD MMM YYYY').first(), '31 Dec 2026'); await page.keyboard.press('Tab'); await page.waitForTimeout(9000);
console.log('ACCRUAL 31 DEC', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 2500));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-accrual-31dec.png', fullPage: true });
await page.goto('/walletposting'); await page.waitForTimeout(10000);
await page.getByRole('button', { name: 'Setup' }).click(); await page.waitForTimeout(4000);
const d = page.locator('[role=dialog]:visible').last();
console.log('SETUP', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 1200));
console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-wallet-setup.png' });
await browser.close();
