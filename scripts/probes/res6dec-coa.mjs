// 6 Dec 2026 (READ-ONLY): what exists for accounting setup - Chart of Accounts, Account Groups, Financial Periods, and the Accounting Settings form options. GET only, nothing saved.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/accountingsettings'); await page.waitForTimeout(9000);
const r = await page.evaluate(async () => { const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const g = async p => { const x = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } }); return x.status + ' ' + (await x.text()).slice(0, 2500); };
  return { calls: urls.filter(u => /apiproxy/.test(u)).map(u => u.replace(/^.*\/pilot/, '')).slice(-15) }; });
console.log('SETTINGS PAGE CALLS:', JSON.stringify(r.calls));
for (const c of await page.locator('main [role=combobox], main input').all()) {
  const lab = await c.evaluate(e => e.closest('.MuiFormControl-root, .MuiAutocomplete-root')?.querySelector('label')?.innerText || e.getAttribute('aria-label') || e.placeholder);
  await c.click().catch(() => {}); await page.waitForTimeout(900);
  const o = (await page.getByRole('option').allInnerTexts()).map(clean); console.log('FIELD', clean(lab), '->', JSON.stringify(o).slice(0, 300));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
}
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
