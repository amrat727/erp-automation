// Retest 4 Dec 2026 (READ-ONLY): KAN-205 agent Access, KAN-206 CMS Documents screens, KAN-208 reservation itinerary grid. Saves blocked.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
await page.setViewportSize({ width: 1500, height: 1000 });
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const SH = 'screenshots/rt4dec/';
await page.goto('/agents'); await page.waitForTimeout(6000);
await page.locator('tbody tr').first().click(); await page.waitForTimeout(5000);
await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(5000);
let t = clean(await page.locator('main').innerText());
console.log('KAN-205 Access text:', t.slice(0, 1400));
await page.screenshot({ path: SH + 'KAN-205-agent-access.png', fullPage: true });
// KAN-206
await page.goto('/portal-cms/documents'); await page.waitForTimeout(7000);
console.log('KAN-206 list buttons:', JSON.stringify([...new Set((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean))].slice(0, 20)));
await page.screenshot({ path: SH + 'KAN-206-documents-list.png' });
await page.locator('tbody tr').first().click().catch(() => {}); await page.waitForTimeout(5000);
console.log('KAN-206 after row click, url:', page.url(), '| dialog open:', await page.getByRole('dialog').count());
console.log('  text:', clean(await page.locator('main').innerText()).slice(0, 700));
await page.screenshot({ path: SH + 'KAN-206-document-editor.png' });
// KAN-208
await page.goto('/reservations'); await page.waitForTimeout(7000);
await page.locator('tbody tr').first().click().catch(() => {}); await page.waitForTimeout(7000);
console.log('KAN-208 url:', page.url());
await page.getByRole('tab', { name: /Itinerary/ }).first().click().catch(() => {}); await page.waitForTimeout(5000);
console.log('  itinerary text:', clean(await page.locator('main').innerText()).slice(0, 900));
console.log('  buttons:', JSON.stringify([...new Set((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean))].slice(0, 25)));
await page.screenshot({ path: SH + 'KAN-208-reservation-itinerary.png' });
console.log('blocked:', JSON.stringify(log));
await browser.close();
