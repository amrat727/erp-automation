// READ ONLY: Bank Reconciliation for 1110 (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
import { pick } from './post-lib.mjs';
const MODE = process.argv[2] || 'GL account';
const log = []; const { browser, page } = await open({ log });
await page.goto('/bankreconciliation'); await page.waitForTimeout(10000);
await page.getByRole('button', { name: MODE }).click(); await page.waitForTimeout(1500);
console.log('INPUTS', (await page.locator('main input:visible').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '=' + e.value))).join(' ; '));
const first = page.locator('main input[role=combobox]:visible').first(); await first.click(); await page.waitForTimeout(2000);
console.log('OPTIONS', (await page.getByRole('option').allInnerTexts()).join(' | ').slice(0, 800)); await page.keyboard.press('Escape');
await pick(page, first, MODE === 'GL account' ? '1110' : 'Emirates', MODE === 'GL account' ? /^1110/ : /Emirates NBD current/); await page.waitForTimeout(9000);
console.log('PAGE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 3500));
console.log('BTNS', (await buttons(page)).join(' / '));
await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-bankrec-1110-${MODE.split(' ')[0]}.png`, fullPage: true });
await browser.close();
