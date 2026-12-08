// 8 Dec 2026 (READ-ONLY, NEW company): open a supplier from the list, list its tabs, open Products > add form, print fields; scan loaded JS for a regex (argv[2]).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const urls = new Set(); page.on('response', r => { if (/\.js(\?|$)/.test(r.url())) urls.add(r.url()); });
await page.goto('/suppliers'); await page.waitForTimeout(8000);
await page.getByText('W Abu Dhabi - Yas Island').first().click(); await page.waitForTimeout(8000);
console.log('URL', page.url(), 'TABS', JSON.stringify(await page.getByRole('tab').allInnerTexts()));
const tab = page.getByRole('tab', { name: /Product/ }); if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(5000); }
console.log('PRODUCTS TAB:', clean(await page.locator('main').innerText()).slice(0, 600));
const add = page.locator('main').getByRole('button', { name: /^(\+ )?(Add|New)/ }); console.log('buttons', JSON.stringify(await add.allInnerTexts()));
const addRoom = page.locator('main').getByRole('button', { name: 'Add room' }); if (await addRoom.count()) { await addRoom.first().click(); await page.waitForTimeout(6000); } console.log('URL now', page.url());
const d = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
console.log('FORM:', (await d.count()) ? clean(await d.innerText()).slice(0, 2500) : clean(await page.locator('body').innerText()).replace(/^.*?Reports/, '').slice(0, 3000));
await page.screenshot({ path: 'screenshots/acct7dec/new-supplier-product-form.png', fullPage: true });
if (process.argv[2]) { const re = new RegExp(process.argv[2], 'g'); const out = new Set();
  for (const u of urls) { const t = await (await fetch(u)).text(); for (const m of t.matchAll(re)) out.add(t.slice(Math.max(0, m.index - 250), m.index + 250).replace(/\s+/g, ' ')); }
  console.log('CODE:\n' + [...out].slice(0, 8).join('\n----\n')); }
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
