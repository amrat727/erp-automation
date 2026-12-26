// X (READ ONLY): at 1366 hover cut texts and read tooltips: contracts list names, reservation 852 itinerary product, supplier 603 extras table.
import { session } from './lib.mjs'; const { browser, page } = await session({ allowWrites: false }); const SH = 'reports/Setup-Matrix-Validation/shots/';
await page.setViewportSize({ width: 1366, height: 768 }); const out = {};
const tip = async (loc, k) => { const box = await loc.evaluate(e => ({ text: e.textContent.trim(), sw: e.scrollWidth, cw: e.clientWidth, title: e.title || e.closest('[title]')?.title || '' })); await loc.hover(); await page.waitForTimeout(1500); box.tooltip = await page.getByRole('tooltip').allInnerTexts().catch(() => []); await page.screenshot({ path: `${SH}X-hover-${k}.png` }); out[k] = box; await page.mouse.move(5, 5); await page.waitForTimeout(500); };
try {
  await page.goto('/contracts'); await page.waitForTimeout(9000); await tip(page.locator('tbody tr td').filter({ hasText: /Al Ras Heritage Inn Spring/ }).first().locator('xpath=.//*[contains(text(),"Al Ras Heritage Inn Spring")]').first(), 'contract-name');
  await page.goto('/reservations/852'); await page.waitForTimeout(9000); await page.getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(4000);
  await tip(page.locator('tbody').getByText(/^Al Ras Heritage Inn — /).first(), 'res-product'); await tip(page.locator('tbody td').getByText(/^Al Ras Heritage Inn$/).first(), 'res-partner');
  await page.goto('/suppliers/603/overview'); await page.waitForTimeout(9000); await page.getByRole('tab', { name: 'Configuration' }).first().click(); await page.waitForTimeout(5000);
  const t = page.locator('xpath=(//*[normalize-space(text())="Mand."])[last()]/ancestor::table[1]'); out.extrasTable = await t.evaluate(e => ({ w: e.scrollWidth, box: e.parentElement.clientWidth, heads: [...e.querySelectorAll('thead th')].map(h => { const r = h.getBoundingClientRect(); return h.innerText.trim() + ':' + Math.round(r.left) + '-' + Math.round(r.right); }), parentOverflowX: getComputedStyle(e.parentElement).overflowX }));
  await tip(t.getByText(/^Airport Transfer/).first(), 'extras-addon'); await tip(t.getByText(/^Deluxe/).first(), 'extras-room');
} catch (e) { out.error = String(e).slice(0, 300); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
