// 7 Dec 2026 (READ-ONLY): text + screenshot of reservation tabs.   node scripts/probes/res7dec-tabs.mjs 331 Accounting Amendments
import { open } from '../lib/probe-lib.mjs';
const [id, ...tabs] = process.argv.slice(2);
const { browser, page } = await open({ log: [] });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto(`/reservations/${id}`); await page.waitForTimeout(8000);
for (const t of tabs) {
  await page.getByRole('tab', { name: new RegExp(`^${t}`) }).first().click().catch(e => console.log('tab', String(e).split('\n')[0])); await page.waitForTimeout(4000);
  const m = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  console.log(`## ${t}:`, m.slice(m.indexOf('Feedback') + 8, m.indexOf('Feedback') + 2500));
  await page.screenshot({ path: `screenshots/res7dec/res-${id}-${t.toLowerCase()}.png`, fullPage: true });
}
await browser.close();
