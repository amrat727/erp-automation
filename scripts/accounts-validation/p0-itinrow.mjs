// READ ONLY: itinerary row controls on reservation 819 (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations/819'); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
await page.getByRole('tab', { name: /^Itinerary/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(4000);
const cell = page.getByText('Courtyard Room').filter({ visible: true }).first();
const row = cell.locator('xpath=ancestor::*[.//*[contains(normalize-space(.),"Pending")]][1]');
console.log('ROW', (await row.innerText()).replace(/\s+/g, ' ').slice(0, 400));
console.log('BTNS', JSON.stringify(await row.locator('button, [role=button]').evaluateAll(b => b.map(x => (x.innerText || '').trim() || x.getAttribute('aria-label') || x.getAttribute('title')))));
await row.getByText('Pending', { exact: true }).first().click().catch(e => console.log('no pending click', e.message.slice(0, 60))); await page.waitForTimeout(2000);
console.log('AFTER CLICK', JSON.stringify(await page.locator('[role=menu]:visible, .MuiPopover-paper:visible, .MuiDialog-paper:visible').last().innerText().catch(() => 'none')));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-itin-row.png' });
await browser.close();
