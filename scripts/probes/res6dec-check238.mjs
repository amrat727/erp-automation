// 6 Dec 2026 (READ-ONLY): state of QA booking 000238 after e2e run 6; open QA bookings; allotment holds; list Name search. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations/238'); await page.waitForTimeout(9000);
console.log('238 header status:', clean(await page.locator('main [aria-label="Change reservation status"] button').first().innerText()));
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(3000);
console.log('238 line status:', await page.locator('main [aria-label="Change service status"] button').first().getAttribute('aria-label'));
await page.getByRole('tab', { name: /^Accounting/ }).click(); await page.waitForTimeout(3000);
const acc = clean(await page.locator('main').innerText()); console.log('238 accounting:', acc.slice(acc.lastIndexOf('Accounting'), acc.lastIndexOf('Accounting') + 300));
const holds = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const proxy = urls.find(u => /apiproxy\./.test(u));
  const base = new URL(proxy).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const d = await (await fetch(base + '/dashboard/ops/allotments', { headers: { Authorization: 'Bearer ' + tok } })).json(); return { activeHolds: d.activeHolds, used: d.used };
});
console.log('allotment now:', JSON.stringify(holds), '(before booking: activeHolds 10, used 1)');
await page.goto('/reservations'); await page.waitForTimeout(8000);
await page.screenshot({ path: 'screenshots/res6dec/list-after-run6.png' });
const th = page.locator('main thead th').filter({ hasText: /^Name/ }).first();
console.log('Name th count:', await th.count(), 'heads:', JSON.stringify((await page.locator('main thead th').allInnerTexts()).map(clean)));
await th.hover(); await page.waitForTimeout(800);
console.log('Search name visible:', await page.getByPlaceholder('Search name').isVisible().catch(e => e.message));
await page.getByPlaceholder('Search name').fill('QA Auto Lead').catch(e => console.log('fill failed', e.message.slice(0, 100)));
await page.waitForTimeout(4000);
console.log('QA bookings:', JSON.stringify((await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))).map(s => s.slice(0, 70))));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
