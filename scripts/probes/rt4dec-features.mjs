// Retest 4 Dec 2026 (READ-ONLY): KAN-204 Pricing Access, KAN-205 agent access, KAN-207 agent photo. Every save is blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
await page.setViewportSize({ width: 1500, height: 1000 });
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const SH = 'screenshots/rt4dec/';
// KAN-204
await page.goto('/restrictions'); await page.waitForTimeout(6000);
await page.locator('tbody tr').first().click(); await page.waitForTimeout(5000);
let t = clean(await page.locator('main').innerText());
console.log('KAN-204 group screen has Pricing Access:', /Pricing Access/i.test(t), '| Show Cost:', /Show Cost/i.test(t), '| Edit Cost:', /Edit Cost/i.test(t), '| Show Sell:', /Show Sell/i.test(t), '| Edit Sell:', /Edit Sell/i.test(t));
console.log('  order:', t.indexOf('Pricing Access'), 'before Module Access', t.indexOf('Module Access'));
await page.screenshot({ path: SH + 'KAN-204-restriction-group.png' });
// KAN-205 / 207
await page.goto('/agents'); await page.waitForTimeout(6000);
await page.locator('tbody tr').first().click(); await page.waitForTimeout(6000);
await page.screenshot({ path: SH + 'KAN-207-agent-detail.png' });
const photo = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('main img, main [class*=Avatar], main [class*=avatar]')].map(e => { const r = e.getBoundingClientRect(); return { tag: e.tagName, cls: String(e.className).slice(0, 60), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }; });
  return imgs.filter(i => i.w >= 30 && i.w <= 80).slice(0, 6);
});
console.log('KAN-207 candidate photo boxes:', JSON.stringify(photo));
console.log('KAN-207 camera icons in header:', await page.locator('main svg[data-testid*=Camera], main [data-testid*=PhotoCamera], main [aria-label*=hoto]').count());
console.log('agent tabs:', JSON.stringify((await page.getByRole('tab').allInnerTexts()).map(clean)));
await browser.close();
