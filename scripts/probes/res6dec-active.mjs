// 6 Dec 2026 (READ-ONLY): Active switch confirm dialog on 000003, Cancel only. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
await page.locator('main thead th').filter({ hasText: /^Ref/ }).first().hover();
await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(4000);
const sw = page.locator('main tbody tr:visible').filter({ hasText: '000003' }).locator('input[aria-label=Active]');
console.log('count', await sw.count(), 'checked', await sw.isChecked());
await sw.click(); await page.waitForTimeout(1500);
const pop = page.locator('.swal2-popup:visible, [role=dialog]:visible').last();
console.log('DIALOG:', clean(await pop.innerText()), '| title:', clean(await pop.locator('.swal2-title, h2').first().innerText().catch(() => '?')), JSON.stringify((await pop.locator('button:visible').allInnerTexts()).map(clean)));
await page.screenshot({ path: 'screenshots/res6dec/active-dialog.png' });
await pop.getByRole('button', { name: /^Cancel$/i }).click(); await page.waitForTimeout(1500);
console.log('after cancel checked:', await sw.isChecked(), 'BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
