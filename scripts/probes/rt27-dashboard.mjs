// Retest 27 Nov 2026 (READ-ONLY): Dashboard KAN-127, 156, 167-173, 175 - text of every tab + screenshots.
//   node scripts/probes/rt27-dashboard.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const D = 'screenshots/rt27'; fs.mkdirSync(D, { recursive: true });
await page.goto('/dashboard'); await page.getByText(/^Overview$/).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(6000);
const out = {};
for (const tab of ['Overview', 'Sales', 'Partners', 'Contracts', 'Allotments', 'Look-to-book', 'Quotations']) {
  await page.getByRole('tab', { name: new RegExp('^' + tab) }).first().click().catch(() => page.getByText(tab, { exact: true }).first().click().catch(() => {}));
  await page.waitForTimeout(5000);
  out[tab] = clean(await page.locator('main').innerText());
  console.log(`\n=== ${tab}: ${out[tab].slice(0, 2500)}`);
  await page.screenshot({ path: `${D}/dashboard-${tab.toLowerCase().replace(/\W+/g, '-')}.png`, fullPage: true });
}
fs.writeFileSync(`${D}/dashboard-text.json`, JSON.stringify(out, null, 1));
await browser.close();
