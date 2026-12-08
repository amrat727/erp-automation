// 8 Dec 2026 (READ-ONLY, NEW company): Suppliers list + Add Supplier form and options. Writes blocked.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/dashboard'); await page.waitForTimeout(5000);
await page.getByText('Supplier', { exact: true }).first().click(); await page.waitForTimeout(8000);
console.log('URL', page.url(), 'LIST:', clean(await page.locator('main').innerText()).slice(0, 400));
await page.locator('main').getByRole('button', { name: /^(Add|New|Create)/ }).first().click(); await page.waitForTimeout(6000); console.log('URL after Add', page.url());
const d = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last(); const host = (await d.count()) ? d : page.locator('form, [role=tabpanel], .MuiContainer-root').first();
console.log('BODY:', clean(await page.locator('body').innerText()).replace(/^.*?Reports/, '').slice(0, 2500));
console.log('FORM:', clean(await host.innerText()).slice(0, 1500));
for (const c of await host.locator('[role=combobox], input[placeholder^="Select"], input[placeholder^="Search"]').all()) {
  const lab = await c.evaluate(e => e.closest('.MuiFormControl-root, .MuiAutocomplete-root')?.querySelector('label')?.innerText || e.getAttribute('aria-label') || e.placeholder || '');
  await c.click().catch(() => {}); await page.waitForTimeout(1200);
  console.log('  FIELD', clean(lab), '->', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)).slice(0, 400));
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
}
await page.screenshot({ path: 'screenshots/acct7dec/new-supplier-add.png', fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
