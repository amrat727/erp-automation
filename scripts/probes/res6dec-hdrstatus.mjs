// 6 Dec 2026 (READ-ONLY): header reservation-status control on 000003 - open its menu, choose nothing. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
const els = await page.locator('main').getByText('Confirmed', { exact: true }).evaluateAll(es => es.map(e => { let p = e; const chain = []; for (let i = 0; i < 4 && p; i++, p = p.parentElement) chain.push(p.tagName + '[' + (p.getAttribute('role') || '') + '|' + (p.getAttribute('aria-label') || '') + '|' + (p.getAttribute('aria-haspopup') || '') + ']'); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), vis: r.width > 0, chain: chain.join(' < ') }; }));
console.log(JSON.stringify(els, null, 1));
const hdr = page.locator('main [aria-haspopup]:visible').filter({ hasText: /^\s*Confirmed\s*$/ });
console.log('haspopup Confirmed count:', await hdr.count(), JSON.stringify(await hdr.evaluateAll(es => es.map(e => e.tagName + '|' + e.getAttribute('aria-label') + '|' + Math.round(e.getBoundingClientRect().top)))));
const top = page.locator('main').getByText('Confirmed', { exact: true }).locator('visible=true').first();
await top.click(); await page.waitForTimeout(1500);
console.log('MENU:', JSON.stringify((await page.getByRole('menuitem').allInnerTexts()).map(clean)), 'OPTIONS:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)), 'POP:', clean(await page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible').last().innerText().catch(() => 'none')).slice(0, 400));
await page.screenshot({ path: 'screenshots/res6dec/hdr-status.png' });
await page.keyboard.press('Escape');
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
