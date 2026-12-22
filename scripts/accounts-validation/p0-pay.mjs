// READ ONLY: Payables > Pay / Supplier views (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/payables'); await page.waitForTimeout(9000);
for (const tab of ['Supplier', 'Pay']) {
  await page.getByRole('button', { name: tab, exact: true }).or(page.getByRole('tab', { name: tab, exact: true })).first().click().catch(e => console.log('no tab', tab)); await page.waitForTimeout(5000);
  console.log('TAB', tab, (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
  console.log('INPUTS', (await page.locator('main input:visible').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '=' + e.value))).join(' ; '));
  await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-payables-${tab}.png`, fullPage: true });
}
await browser.close();
