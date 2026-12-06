// 6 Dec 2026 (READ-ONLY): evidence for Jira - Documents type list on reservation 000003, and the full Columns menu of the Reservations list. Nothing saved.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Documents', exact: true }).locator('visible=true').first().click(); await page.waitForTimeout(2000);
const dlg = page.locator('[role=dialog]:visible, .MuiDialog-paper:visible').last(); await dlg.getByText('Documents').first().waitFor({ timeout: 20000 });
await dlg.getByRole('combobox').first().click(); await page.waitForTimeout(1500);
console.log('DOC TYPES:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
await page.screenshot({ path: 'screenshots/res6dec/documents-types.png' });
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
await page.goto('/reservations'); await page.waitForTimeout(8000);
const chip = page.getByRole('button', { name: /^Clear .* filter$/ }); while (await chip.first().isVisible().catch(() => false)) { await chip.first().click(); await page.waitForTimeout(1200); }
await page.getByRole('button', { name: 'Columns' }).first().click(); await page.waitForTimeout(1500);
const menu = page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible').last();
console.log('COLUMNS MENU:', clean(await menu.innerText()));
await menu.evaluate(e => { const s = [...e.querySelectorAll('*')].find(x => x.scrollHeight > x.clientHeight + 5); if (s) s.scrollTop = 9999; });
await page.waitForTimeout(800);
await page.screenshot({ path: 'screenshots/res6dec/columns-menu-end.png' });
console.log('HEADS:', JSON.stringify((await page.locator('main thead th').allInnerTexts()).map(clean)));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
