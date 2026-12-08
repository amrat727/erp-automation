// 7 Dec 2026 (READ-ONLY, searches only; types a dummy mobile, clicks Book: the write is BLOCKED by probe-lib and only logged): reservation 000003 > Product Search > Transfer DXB T1 -> Atlantis 4 Feb 2027 > Book Now -> does the page stay responsive with the Book Transfer dialog open? (nothing is booked: writes blocked, dialog cancelled)
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1600, height: 1000 });
const alive = async (tag) => { const t0 = Date.now(); const r = await Promise.race([page.evaluate(() => document.querySelectorAll('*').length).then(n => 'ok ' + n), new Promise(r => setTimeout(() => r('NO ANSWER in 15s'), 15000))]); console.log(`[${tag}] page responsive: ${r} (${Date.now() - t0}ms)`); return String(r).startsWith('ok'); };
const cdp = await page.context().newCDPSession(page);
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
await page.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(2500);
await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click(); await page.waitForTimeout(2000);
const panel = page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
await panel.getByRole('button', { name: 'Transfer', exact: true }).first().click(); await page.waitForTimeout(1000);
await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
await page.getByRole('option', { name: /Dubai/ }).first().click();
for (const [l, w] of [[/^Pickup/, 'DXB Terminal 1'], [/^Drop-off/, 'Atlantis The Palm']]) { await page.getByLabel(l).filter({ visible: true }).first().click(); await page.getByRole('option', { name: w, exact: true }).click(); }
const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first(); await date.click(); await page.waitForTimeout(800);
for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('gridcell', { name: '4', exact: true }).first().click();
await page.getByRole('button', { name: 'Search Transfers' }).click(); await page.waitForTimeout(8000);
await alive('results');
const btn = page.locator('main').getByRole('button', { name: /^Book onto this reservation/ }).first();
await btn.scrollIntoViewIfNeeded(); await alive('scrolled');
await btn.click({ timeout: 20000, noWaitAfter: true }).then(() => console.log('click ok')).catch(e => console.log('click error', String(e).split('\n')[0]));
await page.waitForTimeout(3000);
const d = page.locator('.MuiDialog-paper:visible').last();
const mobile = d.locator('input[aria-label="Lead passenger mobile"]');
const pick = d.locator('input').nth(2);   // Pickup (Choose a landmark)
await pick.fill('+971500000000', { timeout: 15000 }).then(() => console.log('pickup fill ok')).catch(e => console.log('pickup fill error', String(e).slice(0, 150)));
await alive('after FILL of the pickup box with text that matches no landmark');
await page.waitForTimeout(3000); await alive('3s later');
console.log('mobile field count', await mobile.count(), 'placeholder', await mobile.getAttribute('placeholder'), 'type', await mobile.getAttribute('type'));
await mobile.click({ timeout: 10000 }).then(() => console.log('mobile click ok')).catch(e => console.log('mobile click error', String(e).slice(0, 150)));
await alive('after click mobile');
await page.keyboard.type('+97150', { delay: 100 }).then(() => console.log('typed +97150'));
await alive('after typing 6 chars');
await page.keyboard.type('0000000', { delay: 100 }).then(() => console.log('typed rest'));
await page.waitForTimeout(800);
const bookBtn = d.getByRole('button', { name: 'Book', exact: true });
page.on('request', q => { if (q.url().includes('transfer/book')) console.log('FULL BOOK BODY:', q.postData()); });
console.log('Book enabled', await bookBtn.isEnabled());
await bookBtn.click({ timeout: 10000 }).catch(e => console.log('book click error', String(e).slice(0, 120)));   // probe-lib BLOCKS the write and logs it
await page.waitForTimeout(4000);
console.log('BLOCKED WRITE(S):', JSON.stringify(log).slice(0, 3000));
for (const s of [1, 2, 3]) { if (!(await alive('dialog open ' + s))) { const m = await Promise.race([cdp.send('Runtime.evaluate', { expression: '1', timeout: 3000 }).then(() => 'cdp ok'), new Promise(r => setTimeout(() => r('cdp no answer'), 5000))]); console.log('   CDP:', m); } await page.waitForTimeout(5000); }
await page.screenshot({ path: 'screenshots/res7dec/book-transfer-dialog.png', timeout: 20000 }).then(() => console.log('screenshot ok')).catch(e => console.log('screenshot failed', String(e).split('\n')[0]));
console.log('BLOCKED', JSON.stringify(log));
await browser.close().catch(() => {}); process.exit(0);
