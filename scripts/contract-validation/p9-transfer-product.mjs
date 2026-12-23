// WRITE (our own supplier 602, KAN-249 retest): Products > Private Transfer > Add: 'Private Transfer Dubai - Sedan', Dubai, landmarks served
// (DXB, Burj Khalifa, The Dubai Mall, Dubai Marina, Palm Jumeirah), service by Service (per vehicle), max 3 guests.
import { session, shot, clean, toast, rec } from './lib.mjs';
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
const field = l => vis(page.locator(`xpath=//main//*[normalize-space(text())="${l}"]/following::input[1]`)).first();
async function choose(input, re) { await input.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: re }).first().click(); await page.waitForTimeout(400); }
try {
  await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: /^Private Transfer/ }).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('button', { name: /^Add Private Transfer/ })).last().click(); await page.waitForTimeout(5000);
  await page.getByPlaceholder('Enter a product name').fill('Private Transfer Dubai - Sedan');
  const city = page.getByPlaceholder('Search cities').last(); await city.click(); await city.fill('Dubai'); await page.waitForTimeout(1500); await vis(page.getByRole('option')).filter({ hasText: /^Dubai/ }).first().click(); await page.waitForTimeout(1500);
  const ls = field('Landmarks served');
  for (const l of ['Dubai International Airport (DXB)', 'Burj Khalifa', 'The Dubai Mall', 'Dubai Marina', 'Palm Jumeirah']) { await ls.click(); await ls.fill(l.slice(0, 8)); await page.waitForTimeout(1200); await vis(page.getByRole('option', { name: l, exact: true })).first().click(); await page.waitForTimeout(400); }
  await page.keyboard.press('Escape');
  await choose(field('Service on'), /^Service$/); await choose(field('Service by'), /^Service$/); await field('Max capacity').fill('3');
  await page.getByPlaceholder('Anything to point out about this product').fill('Toyota Camry or similar, up to 3 guests with 2 large and 2 small bags. Driver meets arrivals in the DXB arrivals hall with a name board.');
  await shot(page, 'k249-product-filled');
  await vis(page.getByRole('button', { name: 'Create Product' })).last().click(); await page.waitForTimeout(5000);
  out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
  const p = api.find(a => a.m === 'POST' && /products/.test(a.url) && a.status < 300); if (p) { out.id = +p.res; rec({ kind: 'product', id: out.id, supplier: 602, name: 'Private Transfer Dubai - Sedan' }); }
  await shot(page, 'k249-product-after');
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'k249-product-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
