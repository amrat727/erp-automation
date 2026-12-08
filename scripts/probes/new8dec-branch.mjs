// 8 Dec 2026 (READ-ONLY, NEW company): what the Branch and Airport screens call and show.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const calls = []; page.on('response', async r => { if (/apiproxy/.test(r.url()) && r.request().method() === 'GET') calls.push(`${r.status()} ${r.url().replace(/^https:\/\/[^/]+/, '')} ${(await r.text().catch(() => '')).slice(0, 220)}`); });
for (const p of ['/organization/branches', '/airports']) {
  calls.length = 0; await page.goto(p); await page.waitForTimeout(9000);
  console.log('==', p, clean(await page.locator('main').innerText()).slice(0, 500));
  console.log(calls.filter(c => !/notification|menu|me\/|lookups\/currencies/.test(c)).join('\n'));
  await page.screenshot({ path: `screenshots/acct7dec/new${p.replace(/\//g, '-')}.png` });
}
await browser.close();
