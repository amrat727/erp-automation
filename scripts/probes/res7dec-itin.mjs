// 7 Dec 2026 (READ-ONLY): Itinerary editing on reservation 000003 - row actions, Add Product dialog (kinds, fields), Product Search from the reservation, Re-price all, row edit dialog, reservation Edit (arrival/departure). Saves blocked (probe-lib); dialogs closed with Cancel/Escape.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1600, height: 1000 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const dlg = () => page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible, [role=dialog]:visible').last();
const dump = async (name) => {
  const d = dlg(); if (!(await d.count())) { console.log(`== ${name}: no dialog; url ${page.url()}`); return false; }
  await page.waitForTimeout(2000);
  console.log(`== ${name}:`, clean(await d.innerText()).slice(0, 1400));
  console.log(`== ${name} INPUTS:`, JSON.stringify(await d.locator('input, textarea').evaluateAll(es => es.map(e => [e.type, e.placeholder, e.value, e.getAttribute('aria-label'), e.disabled ? 'disabled' : ''].join('|')))).slice(0, 1200));
  await page.screenshot({ path: `screenshots/res7dec/${name}.png` });
  return true;
};
const close = async () => { const d = dlg(); await d.getByRole('button', { name: /^(Cancel|Close)$/ }).first().click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(800); };
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(3000);
const row = page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr').first();
console.log('ROW CELLS:', JSON.stringify((await row.locator('td').allInnerTexts()).map(clean)));
console.log('ROW BUTTONS:', JSON.stringify(await row.locator('button, [role=button]').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || '') + '|' + e.innerText.trim()))));
console.log('HEAD:', JSON.stringify((await page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('thead th').allInnerTexts()).map(clean)));
// row "more" menu
const more = row.locator('button[aria-label*="ore"], button[aria-label*="ction"], button[aria-label*="enu"]').last();
if (await more.count()) { await more.click(); await page.waitForTimeout(1000); console.log('ROW MENU:', JSON.stringify((await page.locator('[role=menuitem]:visible').allInnerTexts()).map(clean))); await page.screenshot({ path: 'screenshots/res7dec/row-menu.png' }); await page.keyboard.press('Escape'); }
// edit the row
const edit = row.locator('button[aria-label*="dit"]').first();
if (await edit.count()) { await edit.click(); await dump('row-edit'); await close(); }
for (const b of ['Add Product', 'Re-price all', 'Add Package', 'Product Search']) {
  const btn = page.locator('main button:visible').filter({ hasText: new RegExp(`^\s*${b}\s*$`) }).first();
  await btn.click(); await page.waitForTimeout(2500);
  const had = await dump(b.replace(/\W+/g, '-'));
  if (b === 'Add Product' && had) {
    for (const c of await dlg().locator('[role=combobox], input[readonly]').all()) { await c.click().catch(() => {}); await page.waitForTimeout(800); const o = (await page.getByRole('option').allInnerTexts()).map(clean); if (o.length) console.log('   ADD PRODUCT OPTIONS:', JSON.stringify(o).slice(0, 400)); await page.keyboard.press('Escape'); }
  }
  if (had) await close(); else { console.log(b, '-> url', page.url()); await page.goto('/reservations/3'); await page.waitForTimeout(8000); await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(2500); }
}
// reservation header edit (arrival / departure)
await page.getByRole('tab', { name: /^Summary/ }).click(); await page.waitForTimeout(2500);
console.log('SUMMARY BUTTONS:', JSON.stringify((await page.locator('main button:visible').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || '') + '|' + e.innerText.trim()))).filter(s => s !== '|')).slice(0, 900));
const e2 = page.locator('main button[aria-label*="Edit"], main button:has-text("Edit")').first();
if (await e2.count()) { await e2.click(); await page.waitForTimeout(2500); await dump('reservation-edit'); await close(); }
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
