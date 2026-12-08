// 6 Dec 2026 (READ-ONLY): evidence for the overpayment bug - Record Receipt on QA booking 000279 (due AED 2,203.20) filled with AED 3,203.20: no warning, Record enabled. NOT recorded (probe-lib blocks writes, Record not clicked).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto('/reservations/279'); await page.waitForTimeout(9000);
await page.getByRole('tab', { name: /^Accounting/ }).click(); await page.waitForTimeout(3000);
await page.locator('main').getByRole('button', { name: 'Record Receipt' }).first().click(); await page.waitForTimeout(2500);
const d = page.locator('.MuiDialog-paper:visible', { hasText: 'Record Agent Receipt' }).last();
await d.getByLabel(/^Amount/).first().fill('3203.20'); await d.locator('textarea').first().click(); await page.waitForTimeout(1200);
console.log('DIALOG:', (await d.innerText()).replace(/\s+/g, ' '));
console.log('Record enabled:', await d.getByRole('button', { name: 'Record', exact: true }).isEnabled());
await page.screenshot({ path: 'screenshots/res6dec/overpay-dialog.png' });
await d.getByRole('button', { name: 'Cancel', exact: true }).click();
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
