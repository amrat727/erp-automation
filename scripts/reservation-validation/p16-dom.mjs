// read-only DOM look at booking header + itinerary row (to build locators)
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, shownRef, openRes, log } = await start();
const out = {};
await openRes(894); out.ref = await shownRef();
out.headerHtml = await page.evaluate(() => { const t = [...document.querySelectorAll('main *')].find(e => /^Status$/.test(e.textContent.trim()) && e.children.length === 0); let p = t; for (let i = 0; i < 6 && p; i++) p = p.parentElement; return p ? p.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 9000) : 'none'; });
out.infoIcons = await page.evaluate(() => [...document.querySelectorAll('main svg')].filter(s => s.getBoundingClientRect().width > 0 && s.getBoundingClientRect().width < 18).map(s => (s.getAttribute('data-testid') || s.getAttribute('class') || '').slice(0, 60) + ' @' + Math.round(s.getBoundingClientRect().x) + ',' + Math.round(s.getBoundingClientRect().y)));
await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(5000);
out.ref2 = await shownRef();
out.rows = await page.evaluate(() => [...document.querySelectorAll('main tr, main [role=row]')].filter(r => r.offsetParent).map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 200)));
out.rowHtml = await page.evaluate(() => { const r = [...document.querySelectorAll('main tr, main [role=row]')].find(r => /Courtyard/.test(r.innerText)); return r ? r.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 9000) : 'none'; });
await sh('dom-itin');
out.log = log;
fs.writeFileSync('scratch/res29/p16-dom.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 25000));
await browser.close();
