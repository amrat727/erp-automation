// 8 Dec 2026 (READ-ONLY): DMC company - reservation list, one reservation (452) and the agent invoice list, with screenshots.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
for (const [name, url] of [['reservations', '/reservations'], ['res-452', '/reservations/452'], ['agent-invoices', '/agentinvoices']]) {
  await page.goto(url); await page.waitForTimeout(10000);
  console.log(`## ${name} ${page.url()}\n${clean(await page.locator('main').innerText()).slice(0, 1400)}\n`);
  await page.screenshot({ path: `screenshots/dmc8dec/${name}.png` });
}
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
