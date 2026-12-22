// READ ONLY: reservation 821 status -> Cancelled dialog (writes blocked; nothing saved)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations/821'); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
await page.getByRole('button', { name: /Confirmed/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(1500);
await page.locator('[role=menu]:visible, .MuiPopover-paper:visible').last().getByText('Cancelled', { exact: true }).click(); await page.waitForTimeout(4000);
const d = page.locator('.MuiDialog-paper:visible').last();
console.log('DIALOG', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 2000));
console.log('INPUTS', (await d.locator('input, textarea').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-cancel-821-dialog.png' });
console.log('BLOCKED', log.filter(l => !/ai\//.test(l)).join('\n').slice(0, 500));
await browser.close();
