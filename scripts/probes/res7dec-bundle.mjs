// 7 Dec 2026 (READ-ONLY): find how the front end records a transfer booking onto a reservation (search the loaded JS for "reservations/bookings" and "transfer/book").
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
const scripts = new Set(); page.on('response', r => { if (/\.js(\?|$)/.test(r.url())) scripts.add(r.url()); });
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(2000);
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await page.waitForTimeout(4000);
console.log('scripts', scripts.size);
for (const u of scripts) {
  const t = await (await page.request.get(u)).text();
  for (const key of (process.argv[2] ? process.argv.slice(2) : ['reservations/bookings', 'transfer/book', 'Booked onto'])) {
    let i = t.indexOf(key); let n = 0;
    while (i >= 0 && n < 3) { console.log(`== ${key} in ${u.split('/').pop()} @${i}:`, t.slice(Math.max(0, i - 700), i + 900).replace(/\s+/g, ' ')); i = t.indexOf(key, i + 1); n++; }
  }
}
await browser.close();
