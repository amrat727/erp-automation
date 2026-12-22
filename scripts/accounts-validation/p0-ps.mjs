// READ ONLY: what does Product Search open on reservation 819
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations/819'); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Product Search' }).filter({ visible: true }).last().click(); await page.waitForTimeout(6000);
console.log('URL', page.url());
const dlg = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
console.log('dialog?', await dlg.count());
console.log((await (await dlg.count() ? dlg : page.locator('main')).innerText()).replace(/\s+/g, ' ').slice(0, 1500));
console.log('BTNS', (await buttons(page, 'body')).filter(b => b.length < 30).slice(-40).join(' / '));
const ins = await page.locator('input:visible').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '=' + e.value));
console.log('INPUTS', ins.join(' ; '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-product-search.png', fullPage: true });
await browser.close();
