// Helper (not a test): READ-ONLY look at what the supplier field-effect tests will need.
//  - Product Search: which product tabs exist (Hotel, Excursion, Transfer ...)
//  - Supplier 47 "B2b Service testing" (user's example) and supplier 18 "Testing season 3": raw fields from the API
//  - Add contract: which products are offered for a supplier (only its ticked services?)
//   node scripts/probes/probe-supplier-effects.mjs
import { open } from '../lib/probe-lib.mjs';

const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
let base = '';
page.on('request', r => { const m = r.url().match(/^(https:\/\/[^/]*pilottest[^/]*)\//); if (m) base = m[1]; });
const api = path => page.evaluate(async ([b, p]) => { const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const r = await fetch(b + p, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } }); return { status: r.status, body: (await r.text()).slice(0, 3000) }; }, [base, path]);

await page.goto('/suppliers'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
for (const id of [47, 18, 10]) {
  const r = await api(`/suppliers/${id}`);
  console.log(`supplier ${id} API ${r.status}:`, r.body.slice(0, 1500));
}

await page.goto('/product-search'); await page.waitForTimeout(6000);
console.log('product search text:', clean(await page.locator('main').innerText()).slice(0, 600));
await page.locator('main').getByRole('combobox').first().click();
await page.keyboard.type('QA Auto B2B Agent', { delay: 20 });
await page.getByRole('option', { name: /QA Auto B2B Agent/ }).first().click({ timeout: 30000 });
await page.getByRole('button', { name: 'Continue' }).last().click(); await page.waitForTimeout(5000);
console.log('product tabs:', JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean).slice(0, 40)));
await page.screenshot({ path: 'screenshots/supplier-effects-product-search.png' });

await page.goto('/suppliers/47/products'); await page.waitForTimeout(6000);
console.log('supplier 47 products tab:', clean(await page.locator('main').innerText()).slice(0, 800));
await browser.close();
