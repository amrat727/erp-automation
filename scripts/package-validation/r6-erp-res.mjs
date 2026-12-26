// 26 Dec retest, READ ONLY: open the newest reservation (or ID=) in the ERP like a user: header/status, itinerary lines with partner and status,
// each service's detail panel (transfer pick-up/drop-off/time/flight, contract, supplier), Travellers tab. Captures GET JSON of the reservation to confirm.
import { session, clean } from './lib.mjs';
import fs from 'fs';
const D = 'reports/Package-Validation/26dec/shots';
const shot = (p, n, full = true) => p.screenshot({ path: `${D}/${n}.png`, fullPage: full, timeout: 60000 }).catch(() => {});
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1600, height: 1200 });
const vis = l => l.filter({ visible: true });
const out = { gets: {} };
page.on('response', async r => { if (r.request().method() === 'GET' && /\/reservations\/\d+(\/(items|travellers|services)[^?]*)?(\?|$)/.test(r.url())) out.gets[r.url().replace(/^https:\/\/[^/]+(\/pilot)?/, '')] = (await r.text().catch(() => '')).slice(0, 40000); });
const panel = () => vis(page.locator('main')).last();
try {
  let id = process.env.ID;
  if (!id) { await page.goto('/reservations'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
    out.top = clean(await vis(page.locator('main tbody tr')).first().innerText()); id = String(Number(out.top.match(/^0*(\d+)/)[1])); }
  out.id = id;
  await page.goto('/reservations/' + id); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(5000);
  const t = clean(await panel().innerText()); out.header = t.slice(0, 600); out.summary = t.slice(t.indexOf('Summary'), t.indexOf('Summary') + 2500); await shot(page, `r6-${id}-summary`);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  out.itinerary = await page.evaluate(() => { const t = [...document.querySelectorAll('main table')].filter(x => x.offsetParent && /PARTNER/i.test(x.querySelector('thead')?.innerText || '')).pop(); if (!t) return 'no table';
    return [...t.querySelectorAll('tbody tr')].map(r => [...r.querySelectorAll('td')].map(td => (td.innerText || td.querySelector('input')?.value || '').trim().replace(/\s+/g, ' ')).filter(Boolean).join(' | ')).filter(Boolean); });
  await shot(page, `r6-${id}-itinerary`);
  // open each line's detail (expand arrow)
  const expanders = vis(page.locator('main tbody tr button')).filter({ has: page.locator('svg') }).first();
  const rows = vis(page.locator('main tbody tr')).filter({ has: page.locator('a, [class*=voucher]') });
  out.lineDetails = [];
  const n = await rows.count();
  for (let i = 0; i < n && i < 6; i++) { const r = rows.nth(i); const b = r.locator('button').first(); await b.click().catch(() => {}); await page.waitForTimeout(2500);
    const det = clean(await r.locator('xpath=following-sibling::tr[1]').innerText().catch(() => '')); out.lineDetails.push(det.slice(0, 1500)); await shot(page, `r6-${id}-line${i}`, false); await b.click().catch(() => {}); await page.waitForTimeout(800); }
  await vis(page.getByRole('tab', { name: /^Travellers/ })).first().click(); await page.waitForTimeout(4000);
  const tt = clean(await panel().innerText()); out.travellers = tt.slice(tt.indexOf('Travellers'), tt.indexOf('Travellers') + 2500); await shot(page, `r6-${id}-travellers`);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'r6-error'); }
fs.writeFileSync(`scratch/pkg26/r6-${out.id || 'x'}.json`, JSON.stringify(out, null, 1));
const { gets, ...rest } = out; console.log(JSON.stringify(rest, null, 1).slice(0, 14000)); console.log('GETS:', Object.keys(gets).join(', '));
await browser.close();
