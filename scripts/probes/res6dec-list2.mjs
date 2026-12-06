// 6 Dec 2026 (READ-ONLY): Reservation list filter popovers, Columns menu, Active switch. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations');
await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
const fbtn = n => page.getByRole('button', { name: new RegExp(`^${n}:.*change filter`) });
// Ref filter
await fbtn('Ref').click(); await page.waitForTimeout(800);
console.log('after Ref click, visible inputs:', JSON.stringify(await page.locator('input:visible').evaluateAll(es => es.map(e => e.placeholder + '|' + e.getAttribute('role')))));
await page.screenshot({ path: 'screenshots/res6dec/ref-filter.png' });
await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(3000);
console.log('rows after ref 000003:', JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))));
console.log('Ref button label now:', JSON.stringify(await page.locator('main thead [role=button][aria-label*="change filter"]').evaluateAll(es => es.map(e => e.getAttribute('aria-label')))));
const r3 = page.locator('main tbody tr:visible').filter({ hasText: '000003' });
console.log('R3 last cells html:', (await r3.locator('td').last().innerHTML()).slice(0, 400), '\n  prev:', (await r3.locator('td').nth(-2).innerHTML()).slice(0, 400));
console.log('R3 switches:', JSON.stringify(await r3.locator('input').evaluateAll(es => es.map(e => ({ t: e.type, aria: e.getAttribute('aria-label'), checked: e.checked, role: e.getAttribute('role') })))));
await page.keyboard.press('Escape');
// clear ref
await page.getByRole('button', { name: 'Clear Ref filter' }).click().catch(e => console.log('clear failed', e.message.slice(0, 80)));
await page.waitForTimeout(2000);
console.log('range after clear:', JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()));
// Status / Type / Active filters
for (const n of ['Status', 'Type', 'Active', 'Arrival']) {
  await fbtn(n).click(); await page.waitForTimeout(800);
  const combos = page.locator('[role=combobox]:visible');
  console.log(n, 'visible combos:', await combos.count(), 'visible inputs:', JSON.stringify(await page.locator('input:visible').evaluateAll(es => es.map(e => e.placeholder + '|' + e.type))));
  if (n !== 'Arrival' && await combos.count()) { await combos.last().click(); await page.waitForTimeout(800); console.log('  options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean))); await page.keyboard.press('Escape'); }
  await page.screenshot({ path: `screenshots/res6dec/filter-${n}.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
}
// Columns menu
await page.getByRole('button', { name: 'Columns' }).click(); await page.waitForTimeout(1000);
console.log('COLUMNS MENU:', clean(await page.locator('[role=presentation]:visible, [role=menu]:visible, [role=dialog]:visible').last().innerText().catch(() => 'none')));
await page.screenshot({ path: 'screenshots/res6dec/columns.png' });
await page.keyboard.press('Escape'); await page.waitForTimeout(500);
// quick filter
await page.getByRole('button', { name: 'Arriving in 7 Days', exact: true }).click(); await page.waitForTimeout(3000);
console.log('Arriving in 7 Days rows:', JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => [...r.querySelectorAll('td')].slice(0, 6).map(td => td.innerText.trim()).join(' | ')))), JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()));
console.log('Arrival header label:', JSON.stringify(await page.locator('main thead [role=button][aria-label*="change filter"]').evaluateAll(es => es.map(e => e.getAttribute('aria-label')))));
await page.getByRole('button', { name: 'Amendment Requests', exact: true }).click(); await page.waitForTimeout(4000);
console.log('Amendment URL:', page.url(), JSON.stringify(await page.getByRole('heading').allInnerTexts()));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
