// READ ONLY: Receivables for Arabian Gulf Holidays after the cancellation (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/receivables'); await page.waitForTimeout(9000);
await page.locator('main input').first().click(); await page.waitForTimeout(1500);
await page.getByRole('option', { name: 'Arabian Gulf Holidays LLC' }).first().click(); await page.waitForTimeout(8000);
console.log('PAGE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 2000));
console.log('BTNS', (await buttons(page)).join(' / '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E13-receivables-after-cancel.png', fullPage: true });
const { browser: b2, page: p2 } = { browser, page }; await page.locator('main').getByRole('button', { name: 'Adjust', exact: true }).click(); await page.waitForTimeout(4000); const d = page.locator('[role=dialog]:visible').last(); console.log('ADJUST', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 1500)); console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; ')); const cs = d.getByRole('combobox'); for (let i = 0; i < await cs.count(); i++) { await cs.nth(i).click(); await page.waitForTimeout(1200); console.log('COMBO', i, (await page.getByRole('option').allInnerTexts()).join(' | ')); await page.keyboard.press('Escape'); } await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-adjust-dialog.png' }); await browser.close();
