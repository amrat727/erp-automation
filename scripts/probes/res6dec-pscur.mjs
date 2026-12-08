// 6 Dec 2026 (READ-ONLY): ERP Product Search for agent AG-00006 (AED + USD) - is there a currency choice? + AED->USD rate (Default Exchange) for 4 Feb 2027. No search, no booking.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/product-search'); await page.waitForTimeout(8000);
await page.locator('main').getByRole('combobox').first().click(); await page.keyboard.type('Amrat Choudhary', { delay: 20 }); await page.waitForTimeout(2500);
console.log('AGENT OPTIONS:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
await page.getByRole('option', { name: /Amrat Choudhary/ }).first().click();
await page.waitForTimeout(1500);
console.log('BEFORE CONTINUE:', clean(await page.locator('main').innerText()).slice(0, 600));
await page.getByRole('button', { name: 'Continue' }).last().click(); await page.waitForTimeout(5000);
console.log('AFTER CONTINUE:', clean(await page.locator('body').innerText()).slice(0, 1200));
const cur = page.getByText(/^(AED|USD)$/).first(); console.log('currency chip count:', await page.getByText(/^(AED|USD)$/).count());
await page.screenshot({ path: 'screenshots/res6dec/ps-agent6.png' });
if (await cur.count()) { await cur.click().catch(() => {}); await page.waitForTimeout(1200); console.log('CURRENCY MENU:', JSON.stringify((await page.locator('[role=option], [role=menuitem]').allInnerTexts()).map(clean))); await page.screenshot({ path: 'screenshots/res6dec/ps-agent6-cur.png' }); await page.keyboard.press('Escape'); }
const r = await page.evaluate(async () => { const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const g = async p => (await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } })).text();
  return { a2u: await g('/accounts/exchangerates/resolve?exchangeTypeId=1&from=AED&to=USD&date=2027-02-04'), u2a: await g('/accounts/exchangerates/resolve?exchangeTypeId=1&from=USD&to=AED&date=2027-02-04'), a2uNow: await g('/accounts/exchangerates/resolve?exchangeTypeId=1&from=AED&to=USD&date=2026-12-06') }; });
console.log('RATES:', JSON.stringify(r));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
