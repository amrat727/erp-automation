// READ ONLY: Receivables > agent > Receive form (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const AG = process.argv[2] || 'Arabian Gulf Holidays LLC';
const log = []; const { browser, page } = await open({ log });
await page.goto('/receivables'); await page.waitForTimeout(9000);
await page.locator('main input').first().click(); await page.waitForTimeout(1500);
await page.getByRole('option', { name: AG }).first().click(); await page.waitForTimeout(8000);
console.log('PAGE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-receivables-agh.png', fullPage: true });
await page.getByRole('button', { name: /^Receive$/ }).click(); await page.waitForTimeout(5000);
const d = page.locator('[role=dialog]:visible').last();
console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 1500));
console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
const combos = d.getByRole('combobox'); for (let i = 0; i < await combos.count(); i++) { await combos.nth(i).click(); await page.waitForTimeout(1500); console.log('COMBO', i, (await page.getByRole('option').allInnerTexts()).join(' | ')); await page.keyboard.press('Escape'); }
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-receive-form.png' });
await browser.close();
