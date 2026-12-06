// 6 Dec 2026 (READ-ONLY): Reservation list - quick filters (0 rows?) and how header filters open. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const S = 'screenshots/res6dec/';
const safe = async (label, fn) => { try { await fn(); } catch (e) { console.log('!! ' + label + ': ' + e.message.split('\n')[0]); } };
const state = async (tag) => {
  const rng = await page.getByText(/\d+–\d+ of \d+/).allInnerTexts();
  const refs = await page.locator('main tbody tr:visible td:first-child').allInnerTexts();
  console.log(tag, JSON.stringify(rng), JSON.stringify(refs.map(s => s.trim()).slice(0, 12)), 'url=' + page.url());
};
const apiCalls = [];
page.on('response', r => { if (/reservation/i.test(r.url()) && r.request().method() === 'GET') apiCalls.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
await state('START');
for (const q of ['Arriving in 7 Days', 'All', 'Travelling Now', 'All', 'Arriving Today', 'All']) {
  apiCalls.length = 0;
  await safe(q, async () => { await page.getByRole('button', { name: q, exact: true }).click(); await page.waitForTimeout(5000); await state('QUICK ' + q); console.log('   api:', JSON.stringify(apiCalls.slice(-3))); });
  await page.screenshot({ path: S + 'quick-' + q.replace(/\W/g, '') + '.png' });
}
// header filter open
await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
const th = page.locator('main thead th').filter({ hasText: /^Ref/ }).first();
await th.hover(); await page.waitForTimeout(800);
const f = th.locator('[aria-label*="change filter"]');
console.log('filter div box:', JSON.stringify(await f.boundingBox()), 'visible:', await f.isVisible());
await safe('force click filter', async () => { await f.click({ force: true }); await page.waitForTimeout(1200); });
await page.screenshot({ path: S + 'ref-filter-open.png' });
console.log('inputs visible after:', JSON.stringify(await page.locator('input:visible').evaluateAll(es => es.map(e => e.placeholder + '|' + (e.getAttribute('role') || '')))));
await safe('fill ref', async () => { await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(4000); await state('REF 000003'); });
await safe('R3 switch', async () => { console.log('R3 switch:', JSON.stringify(await page.locator('main tbody tr:visible').filter({ hasText: '000003' }).locator('input').evaluateAll(es => es.map(e => ({ aria: e.getAttribute('aria-label'), role: e.getAttribute('role'), checked: e.checked }))))); });
await page.screenshot({ path: S + 'ref-filtered.png' });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
