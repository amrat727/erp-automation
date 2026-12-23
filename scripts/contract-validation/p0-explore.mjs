// READ-ONLY (saves blocked): Contracts list (headers, filters, buttons, rows), supplier 602 Products tab per product type, Add <product> form.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const mainT = async () => clean(await vis(page.locator('main')).last().innerText());
const out = {};
const step = async (n, f) => { try { await f(); } catch (e) { out[n + ' error'] = String(e).slice(0, 300); await shot(page, `p0-${n}-error`, false); } };
await step('list', async () => { await page.goto('/contracts'); await page.waitForTimeout(12000);
  out.listText = (await mainT()).slice(0, 3000); out.headers = (await vis(page.locator('main thead th')).allInnerTexts()).map(clean);
  out.buttons = [...new Set((await vis(page.locator('main button')).allInnerTexts()).map(clean).filter(Boolean))].slice(0, 40); await shot(page, 'p0-list'); });
await step('products', async () => { await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  out.productsText = (await mainT()).split('Financials\nContent').pop().slice(0, 2000); await shot(page, 'p0-602-products');
  out.productTypeButtons = [...new Set((await vis(page.locator('main button, main [role=tab]')).allInnerTexts()).map(clean).filter(Boolean))].slice(0, 40); });
await step('addProduct', async () => { const b = vis(page.getByRole('button', { name: /^Add Desert Safari/ })).last(); if (!(await b.count())) { out.noAddBtn = true; return; }
  await b.click(); await page.waitForTimeout(6000); out.addUrl = page.url();
  const root = vis(page.locator('[role=dialog]')).last(); const r = (await root.count()) ? root : vis(page.locator('main')).last();
  out.addText = clean(await r.innerText()).slice(0, 5000); await shot(page, 'p0-add-desert-safari');
  out.addControls = await r.evaluate(x => [...x.querySelectorAll('input, textarea, [role=combobox], [role=checkbox], [role=switch], button')].filter(e => e.getBoundingClientRect().width).map(e => `${e.tagName} ${e.type || ''} role=${e.getAttribute('role') || ''} ph="${e.placeholder || ''}" aria="${e.getAttribute('aria-label') || ''}" max=${e.maxLength > 0 ? e.maxLength : ''} val="${(e.value || '').slice(0, 30)}" txt="${(e.innerText || '').slice(0, 25)}"`)); });
fs.writeFileSync('scratch/con23/p0.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ headers: out.headers, buttons: out.buttons, productTypeButtons: out.productTypeButtons, addUrl: out.addUrl, errors: Object.keys(out).filter(k => /error/.test(k)) }, null, 1));
await browser.close();
