// 8 Dec 2026 (READ-ONLY): search the ERP front-end bundles for a term (field names the API wants). Usage: node ... <regex>
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
const urls = new Set(); page.on('response', r => { if (/\.js(\?|$)/.test(r.url())) urls.add(r.url()); });
await page.goto('/suppliers/398'); await page.waitForTimeout(9000);
for (const t of ['Products', 'Product']) { const x = page.getByRole('tab', { name: t }); if (await x.count()) { await x.first().click(); break; } }
await page.waitForTimeout(4000);
const add = page.locator('main').getByRole('button', { name: /^(Add|New)/ }); console.log('add buttons', await add.allInnerTexts()); if (await add.count()) { await add.last().click(); await page.waitForTimeout(5000); }
console.log('PAGE', (await page.locator('body').innerText()).replace(/s+/g, ' ').replace(/^.*?Reports/, '').slice(0, 1500));
const re = new RegExp(process.argv[2], 'g'); const out = new Set();
for (const u of urls) { const t = await (await fetch(u)).text(); for (const m of t.matchAll(re)) out.add(t.slice(Math.max(0, m.index - 160), m.index + 200).replace(/\s+/g, ' ')); }
console.log([...out].slice(0, 12).join('\n----\n'));
await browser.close();
