// 6 Dec 2026 (READ-ONLY): the dialog shown when the reservation status is set to Cancelled (QA booking 000237). Saves blocked (probe-lib); dialog closed with Escape.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations/237'); await page.waitForTimeout(9000);
const head = clean(await page.locator('main').innerText());
console.log('HEADER has 000237:', head.includes('000237'), '| QA Lead:', head.includes('QA Auto Lead LVKNTT'), '| status btn:', await page.locator('main [aria-label="Change reservation status"] button').first().innerText());
await page.locator('main [aria-label="Change reservation status"] button').first().click(); await page.waitForTimeout(1000);
await page.getByRole('menuitem', { name: 'Cancelled', exact: true }).click(); await page.waitForTimeout(2500);
const dlg = page.locator('.MuiDialog-paper:visible, .swal2-popup:visible, [role=dialog]:visible').last();
console.log('DIALOG:', clean(await dlg.innerText().catch(() => 'none')));
console.log('DIALOG BUTTONS:', JSON.stringify((await dlg.locator('button').allInnerTexts().catch(() => [])).map(clean)));
console.log('DIALOG INPUTS:', JSON.stringify(await dlg.locator('input, textarea, [role=combobox]').evaluateAll(es => es.map(e => e.tagName + '|' + (e.getAttribute('placeholder') || '') + '|' + (e.getAttribute('aria-label') || '') + '|req=' + e.required)).catch(() => [])));
await page.screenshot({ path: 'screenshots/res6dec/cancel-dialog.png' });
await page.keyboard.press('Escape');
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
