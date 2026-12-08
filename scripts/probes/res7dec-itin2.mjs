// 7 Dec 2026 (READ-ONLY): itinerary row Edit details, Add Product, Product Search, reservation Edit (dates) on reservation 000003. Saves blocked by probe-lib.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1600, height: 1000 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const dlg = () => page.locator('.MuiDialog-paper:visible, .MuiDrawer-paperAnchorRight:visible, .MuiPopover-paper:visible').last();
const dump = async (name) => {
  await page.waitForTimeout(3000);
  const d = dlg();
  if (!(await d.count())) { console.log(`== ${name}: no dialog; url ${page.url()}`); console.log('   MAIN:', clean(await page.locator('main').innerText()).slice(0, 900)); await page.screenshot({ path: `screenshots/res7dec/${name}.png` }); return false; }
  console.log(`== ${name}:`, clean(await d.innerText()).slice(0, 1500));
  console.log(`== ${name} FIELDS:`, JSON.stringify(await d.locator('input, textarea').evaluateAll(es => es.map(e => { const l = e.closest('.MuiFormControl-root')?.querySelector('label')?.innerText || e.getAttribute('aria-label') || e.placeholder; return [l, e.type, e.value, e.disabled ? 'disabled' : '', e.readOnly ? 'ro' : ''].join('|'); }))).slice(0, 1500));
  await page.screenshot({ path: `screenshots/res7dec/${name}.png` });
  return true;
};
const close = async () => { const d = dlg(); await d.getByRole('button', { name: /^(Cancel|Close)$/ }).first().click({ timeout: 3000 }).catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(800); };
const goItin = async () => { await page.goto('/reservations/3'); await page.waitForTimeout(9000); await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(3000); };
await goItin();
const row = page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr').first();
await row.getByRole('button', { name: 'Edit details' }).click(); await dump('row-edit'); await close();
await row.getByRole('button', { name: /Change status/ }).click(); await page.waitForTimeout(1000); console.log('LINE STATUS MENU:', JSON.stringify((await page.locator('[role=menuitem]:visible, [role=option]:visible').allInnerTexts()).map(clean))); await page.keyboard.press('Escape');
console.log('COPY/REMOVE enabled:', await row.getByRole('button', { name: 'Copy this service' }).isEnabled(), await row.getByRole('button', { name: 'Remove from itinerary' }).isEnabled());
await goItin();
await page.locator('main button:visible').filter({ hasText: /^\s*Add Product\s*$/ }).first().click();
if (await dump('add-product')) {
  const d = dlg();
  for (const c of await d.locator('[role=combobox]').all()) { await c.click().catch(() => {}); await page.waitForTimeout(1000); const o = (await page.getByRole('option').allInnerTexts()).map(clean); console.log('   OPTIONS:', JSON.stringify(o).slice(0, 500)); await page.keyboard.press('Escape'); }
  await close();
}
await goItin();
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await dump('product-search');
console.log('PS URL', page.url());
await goItin();
await page.getByRole('tab', { name: /^Summary/ }).click(); await page.waitForTimeout(2500);
await page.locator('main button:visible').filter({ hasText: /^\s*Edit\s*$/ }).first().click(); await dump('reservation-edit');
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
