// 7 Dec 2026 (READ-ONLY): existing amendment requests, one in detail, and the Amendment Requests screen.
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const get = async p => { const r = await page.request.fetch(base + p, { headers: { authorization: auth } }); const t = await r.text(); try { return { s: r.status(), j: JSON.parse(t) }; } catch { return { s: r.status(), j: t.slice(0, 300) }; } };
const list = await get('/reservation-amendments?take=50');
const items = list.j?.items ?? list.j ?? [];
console.log('list', list.s, 'count', Array.isArray(items) ? items.length : JSON.stringify(list.j).slice(0, 300));
if (Array.isArray(items)) for (const a of items.slice(0, 15)) console.log(JSON.stringify(a).slice(0, 400));
if (Array.isArray(items) && items[0]) console.log('DETAIL', JSON.stringify((await get('/reservation-amendments/' + items[0].id)).j).slice(0, 2500));
await page.locator('main').getByRole('button', { name: /^Amendment Requests/ }).first().click({ timeout: 60000 });
await page.waitForTimeout(5000);
console.log('SCREEN', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
await page.screenshot({ path: 'screenshots/res7dec/amendment-requests.png' });
await browser.close();
