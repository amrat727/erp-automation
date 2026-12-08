// 7 Dec 2026 (READ-ONLY): screenshot of a reservation's Pricing tab.   node scripts/probes/res7dec-pricingshot.mjs 331 name
import { open } from '../lib/probe-lib.mjs';
const [id, name] = [process.argv[2], process.argv[3] || 'pricing'];
const { browser, page } = await open({ log: [] });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto(`/reservations/${id}`); await page.waitForTimeout(8000);
await page.getByRole('tab', { name: /^Pricing/ }).first().click().catch(e => console.log('tab', String(e).split('\n')[0])); await page.waitForTimeout(4000);
console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
await page.screenshot({ path: `screenshots/res7dec/${name}.png`, fullPage: true });
await browser.close();
