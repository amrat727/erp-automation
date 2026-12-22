// READ ONLY: Receivables > Record Advance form (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/receivables'); await page.waitForTimeout(9000);
await page.locator('main input').first().click(); await page.waitForTimeout(1500);
await page.getByRole('option', { name: 'Arabian Gulf Holidays LLC' }).first().click(); await page.waitForTimeout(8000);
await page.getByRole('button', { name: 'Record Advance' }).click(); await page.waitForTimeout(5000);
const d = page.locator('[role=dialog]:visible').last();
console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 1200));
console.log('INPUTS', (await d.locator('input,textarea').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
const cs = d.getByRole('combobox'); for (let i = 0; i < await cs.count(); i++) { await cs.nth(i).click(); await page.waitForTimeout(1500); console.log('COMBO', i, (await page.getByRole('option').allInnerTexts()).join(' | ').slice(0, 500)); await page.keyboard.press('Escape'); }
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-advance-form.png' });
await page.keyboard.press('Escape'); await page.goto('/accountingsettings'); await page.waitForTimeout(9000);
console.log('SETTINGS', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
await browser.close();
