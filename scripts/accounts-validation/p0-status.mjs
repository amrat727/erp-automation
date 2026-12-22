// READ ONLY: status chip + itinerary line actions on reservation 819 (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations/819'); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
const hdr = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
console.log('URL', page.url(), '| shows', hdr.match(/(\d{6}) ×/g)?.join(','), '| title', hdr.match(/Iyer family|Menon couple|Thompson couple/)?.[0]);
const chips = page.getByRole('button', { name: /Pending/ }).filter({ visible: true }); console.log('pending buttons', await chips.count(), JSON.stringify(await chips.allInnerTexts()));
await chips.first().click(); await page.waitForTimeout(2000);
console.log('MENU', JSON.stringify(await page.locator('[role=menu], [role=listbox], .MuiPopover-paper:visible').last().innerText().catch(() => 'none')));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-status-menu.png' });
await page.keyboard.press('Escape');
await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(3000);
const row = page.locator('main tr').filter({ hasText: 'Bastakiya' }).first();
console.log('ROW', (await row.innerText()).replace(/\s+/g, ' '), '| buttons', JSON.stringify(await row.locator('button').evaluateAll(b => b.map(x => x.innerText.trim() || x.getAttribute('aria-label')))));
await row.locator('button').last().click().catch(() => {}); await page.waitForTimeout(1500);
console.log('ROW MENU', JSON.stringify(await page.locator('[role=menu]:visible, .MuiPopover-paper:visible').last().innerText().catch(() => 'none')));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-itin-row-menu.png' });
await browser.close();
