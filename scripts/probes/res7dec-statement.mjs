// 7 Dec 2026 READ-ONLY: compare GET /reservations/{id}/statement with the amounts the reservation page shows.
//   node scripts/probes/res7dec-statement.mjs 3
import { open } from '../lib/probe-lib.mjs';
const ID = process.argv[2] ?? '3';
const log = []; const { browser, page } = await open({ log, allowWrites: false });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto(`/reservations/${ID}`); await page.waitForTimeout(9000);
const get = async p => { const r = await page.request.fetch(base + p, { headers: { authorization: auth } }); return [r.status(), (await r.text()).slice(0, 1500)]; };
console.log('STATEMENT', ...(await get(`/reservations/${ID}/statement`)));
const txt = (await page.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ');
console.log('PAGE', txt.match(/.{0,60}(due|paid|received|total|invoiced|balance).{0,60}/gi)?.slice(0, 15).join(' | '));
await page.screenshot({ path: `screenshots/res7dec/statement-${ID}.png`, fullPage: true });
await browser.close();
