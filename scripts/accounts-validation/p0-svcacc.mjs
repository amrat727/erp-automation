// READ ONLY: how a Service Accounts row is edited (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/servicetypeaccounts'); await page.waitForTimeout(10000);
const row = page.locator('main tr').filter({ hasText: 'Hotel' }).first();
console.log('ROW INPUTS', await row.locator('input').count(), 'html', (await row.innerHTML()).replace(/class="[^"]*"/g, '').slice(0, 1500));
await row.locator('td').nth(2).click(); await page.waitForTimeout(3000);
console.log('AFTER CLICK dialogs', await page.locator('[role=dialog]:visible').count(), 'options', (await page.getByRole('option').allInnerTexts()).slice(0, 5).join(' | '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-svcacc-click.png' });
await browser.close();
