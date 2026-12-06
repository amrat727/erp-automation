// 6 Dec 2026 (READ-ONLY): new Reservation screen - status menu (opened, nothing chosen), itinerary line details, list row click. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const S = 'screenshots/res6dec/';
const safe = async (label, fn) => { try { await fn(); } catch (e) { console.log('!! ' + label + ': ' + e.message.split('\n')[0]); } };
// list row click -> URL
await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
await page.locator('main thead th').filter({ hasText: /^Ref/ }).first().hover();
await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(3500);
await safe('row click', async () => { await page.locator('main tbody tr', { hasText: '000003' }).locator('td').first().click(); await page.waitForTimeout(5000); console.log('ROW CLICK URL:', page.url()); });
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
// header status menu
await safe('status menu', async () => {
  const b = page.locator('main').getByRole('button', { name: /^Confirmed/ }).first();
  console.log('status button:', clean(await b.innerText()), await b.getAttribute('aria-haspopup'));
  await b.click(); await page.waitForTimeout(1500);
  console.log('MENU items:', JSON.stringify((await page.getByRole('menuitem').allInnerTexts()).map(clean)), '| options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
  console.log('popover:', clean(await page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible, [role=menu]:visible').last().innerText().catch(() => 'none')));
  await page.screenshot({ path: S + 'status-menu.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
// itinerary line details
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(3500);
const row = page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr', { hasText: 'Marina Bay Hotel' }).first();
console.log('ROW buttons:', JSON.stringify(await row.locator('button, [role=button]').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || '') + '/' + (e.getAttribute('title') || '') + '/' + e.innerText.trim()))));
console.log('ROW status cell html:', (await row.locator('td').nth(8).innerHTML()).replace(/class="[^"]*"/g, '').slice(0, 500));
await safe('expand', async () => { await row.locator('td').first().locator('button').first().click(); await page.waitForTimeout(2500);
  console.log('EXPANDED:', clean(await page.locator('main table:visible', { hasText: 'VOUCHER' }).last().innerText()).slice(0, 2000)); await page.screenshot({ path: S + 'itin-expanded.png', fullPage: true }); });
await safe('row status click', async () => { await row.locator('td').nth(8).click(); await page.waitForTimeout(1500);
  console.log('ROW STATUS MENU:', JSON.stringify((await page.getByRole('menuitem').allInnerTexts()).map(clean)), JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean))); await page.screenshot({ path: S + 'itin-status.png' }); await page.keyboard.press('Escape'); await page.waitForTimeout(800); });
await safe('voucher click', async () => { await row.locator('td').nth(1).click(); await page.waitForTimeout(3000);
  console.log('VOUCHER CLICK:', page.url(), '|', clean(await page.locator('.MuiDialog-paper:visible, [role=dialog]:visible, .MuiDrawer-paper:visible').last().innerText().catch(() => 'none')).slice(0, 1500)); await page.screenshot({ path: S + 'itin-voucher.png' }); await page.keyboard.press('Escape'); await page.waitForTimeout(800); });
await safe('info', async () => { await row.locator('button').last().click(); await page.waitForTimeout(3000);
  console.log('INFO:', clean(await page.locator('.MuiDialog-paper:visible, [role=dialog]:visible, .MuiDrawer-paper:visible, .MuiPopover-paper:visible').last().innerText().catch(() => 'none')).slice(0, 1500)); await page.screenshot({ path: S + 'itin-info.png' }); await page.keyboard.press('Escape'); });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
