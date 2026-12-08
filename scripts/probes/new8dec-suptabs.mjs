// 8 Dec 2026 (READ-ONLY, NEW company): open a supplier (argv[2] = id) and print + screenshot every tab.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const id = process.argv[2] || '398';
for (const t of ['overview', 'contacts', 'products', 'financials', 'content']) {
  await page.goto(`/suppliers/${id}/${t}`); await page.waitForTimeout(8000);
  const txt = clean(await page.locator('main').innerText()).replace(/^.*?Page 1 of 1/, '');
  console.log(`== ${t.toUpperCase()}: ${txt.slice(0, Number(process.env.LEN || 1400))}`);
  await page.screenshot({ path: `screenshots/acct7dec/sup-${id}-${t}.png`, fullPage: true });
}
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
