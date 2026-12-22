// READ ONLY: Sales/Purchase Register "Show cancelled" + Account Ledger for 1110, 1200, 4100, 2300 (full year)
import { open } from '../../scripts/lib/probe-lib.mjs';
import { setRangeYear, pick } from './post-lib.mjs';
import fs from 'fs';
const log = []; const { browser, page } = await open({ log }); const out = {};
const calls = []; page.on('request', q => { if (/reports|ledger/.test(q.url()) && q.method() === 'GET') calls.push(q.url().replace(/^https:\/\/[^/]+(\/pilot)?/, '')); });
for (const slug of ['sales-register', 'purchase-register']) {
  await page.goto('/financereports/' + slug); await page.waitForTimeout(10000); await setRangeYear(page); await page.waitForTimeout(8000);
  const before = (await page.locator('main').innerText()).match(/Documents\s+(\d+)/)?.[1];
  calls.length = 0; await page.getByText('Show cancelled').click(); await page.waitForTimeout(9000);
  const t = await page.locator('main').innerText(); out[slug] = { before, after: t.match(/Documents\s+(\d+)/)?.[1], api: calls.slice(-1)[0], has30: t.includes('INV-2026-00030'), cancelledWord: (t.match(/Cancelled/g) || []).length, summary: t.replace(/\s+/g, ' ').slice(0, 400) };
  await page.screenshot({ path: `reports/Accounts-Validation/shots/p2-${slug}-show-cancelled.png`, fullPage: true }).catch(() => {});
  console.log(slug, JSON.stringify(out[slug]).slice(0, 600));
}
for (const acc of ['1110', '1200', '4100', '2300']) {
  try {
    await page.goto('/financereports/ledger'); await page.waitForTimeout(10000);
    if (acc === '1110') console.log('LEDGER START', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 400), '| inputs', JSON.stringify(await page.locator('main input:visible').evaluateAll(es => es.map(e => e.placeholder + '=' + e.value))));
    await pick(page, page.locator('main input[role=combobox]:visible').first(), acc, new RegExp('^' + acc)); await page.waitForTimeout(6000);
    if (await page.locator('main').getByText(/\d{2} \w{3} \d{4} – /).count()) await setRangeYear(page);
    await page.waitForTimeout(9000);
    const t = (await page.locator('main').innerText()).replace(/[ \t]+/g, ' ');
    const rows = await page.locator('main').evaluate(m => [...m.querySelectorAll('tr, [role=row]')].map(r => [...r.querySelectorAll('td, th, [role=gridcell]')].map(c => c.innerText.replace(/\s+/g, ' ').trim())).filter(r => r.length));
    out['ledger-' + acc] = { api: calls.slice(-1)[0], text: t, rows }; console.log('LEDGER', acc, '| api', calls.slice(-1)[0], '| rows', rows.length, '|', t.replace(/\s+/g, ' ').slice(0, 300));
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p2-ledger-${acc}.png`, fullPage: true, timeout: 60000 }).catch(() => {});
  } catch (e) { console.log('ERR ledger', acc, String(e).split('\n')[0]); }
}
fs.writeFileSync('scratch/acct22/p2-ledger.json', JSON.stringify(out, null, 1));
await browser.close();
