// 8 Dec 2026 (READ-ONLY, NEW company): dropdown options on /suppliers/new. Writes blocked.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/suppliers/new'); await page.waitForTimeout(9000);
for (const c of await page.locator('main [role=combobox], main input[placeholder^="Select"], main input[placeholder^="Search"]').all()) {
  const lab = await c.evaluate(e => e.closest('.MuiFormControl-root, .MuiAutocomplete-root')?.querySelector('label')?.innerText || e.getAttribute('aria-label') || e.placeholder || '');
  await c.click().catch(() => {}); await page.waitForTimeout(1200);
  console.log('  FIELD', clean(lab), '->', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)).slice(0, 400));
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
}
await page.screenshot({ path: 'screenshots/acct7dec/new-supplier-add.png', fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
