// 8 Dec 2026 (READ-ONLY, NEW company): Tax Detail add form - options and the API calls that feed them.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const calls = []; page.on('response', async r => { if (/apiproxy/.test(r.url()) && r.request().method() === 'GET' && /lookup|service|state|tax/i.test(r.url())) calls.push(`${r.status()} ${r.url().replace(/^https:\/\/[^/]+/, '')} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
await page.goto('/taxdetail'); await page.waitForTimeout(8000);
await page.locator('main').getByRole('button', { name: /^(Add|New)/ }).first().click(); await page.waitForTimeout(3000);
const d = page.locator('.MuiDialog-paper:visible').last();
for (const c of await d.locator('[role=combobox], input[placeholder^="Select"]').all()) {
  const lab = await c.evaluate(e => e.closest('.MuiFormControl-root, .MuiAutocomplete-root')?.querySelector('label')?.innerText || '');
  await c.click().catch(() => {}); await page.waitForTimeout(1500);
  console.log('FIELD', clean(lab), '->', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)).slice(0, 400));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
}
console.log(calls.join('\n')); console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
