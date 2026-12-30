// 30 Dec READ-ONLY: look at the v1.0.2 Reservations list DOM (toolbar, headers, first rows, pager) to build locators.
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, log, api } = await start(1500, 1000);
const out = {};
await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }).catch(e => out.waitErr = String(e).slice(0, 200)); await page.waitForTimeout(5000);
out.url = page.url();
out.buttons = await vis(page.locator('main button')).evaluateAll(e => e.map(x => `${(x.innerText || '').replace(/\s+/g, ' ').trim()}|aria=${x.getAttribute('aria-label') || ''}|title=${x.title || ''}`).slice(0, 80));
out.inputs = await vis(page.locator('main input')).evaluateAll(e => e.map(x => `${x.placeholder}|${x.getAttribute('aria-label')}|${x.value}`));
out.headers = await vis(page.locator('main thead th')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
out.rows = (await vis(page.locator('main tbody tr')).allInnerTexts()).slice(0, 6).map(t => t.replace(/\s+/g, ' ').slice(0, 220));
out.pager = clean(await vis(page.locator('.MuiTablePagination-root, [class*=agination]')).first().innerText().catch(() => '?'));
out.row1Html = await vis(page.locator('main tbody tr')).first().evaluate(r => r.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 6000)).catch(() => '');
out.toolbarHtml = await page.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /Amendments/.test(x.innerText)); let p = b; for (let i = 0; i < 3 && p; i++) p = p.parentElement; return p ? p.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 6000) : 'none'; });
await sh('list-1500', false);
out.log = log; out.api = api.map(a => `${a.m} ${a.url} ${a.status}`);
fs.writeFileSync('scratch/res29/p16-list-dom.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 20000));
await browser.close();
