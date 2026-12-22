// READ ONLY: open each report screen, set To / As-of = 31 Dec 2026, capture tables, totals, API calls, Excel + PDF exports, screenshots at 1366 and 1920.
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
import { typeDate, setRangeYear } from './post-lib.mjs';
import fs from 'fs';
const R = { 'Trial Balance': 'trial-balance', 'Profit & Loss': 'profit-loss', 'Balance Sheet': 'balance-sheet', 'Agent Balances': 'agent-balances', 'Supplier Balances': 'supplier-balances', 'Profitability': 'profitability', 'Day Book': 'day-book', 'Cash & Bank Book': 'cash-book', 'Sales Register': 'sales-register', 'Purchase Register': 'purchase-register', 'VAT Return': 'vat-return', 'Profit per Booking': 'booking-profit', 'Account Ledger': 'ledger' };
const ONLY = process.argv[2]; const log = []; const { browser, page } = await open({ log }); const out = {};
const calls = []; page.on('request', q => { if (/apiproxy|pilottest/.test(q.url()) && q.method() === 'GET' && /reports|ledger/.test(q.url())) calls.push(q.url().replace(/^https:\/\/[^/]+(\/pilot)?/, '')); });
for (const [name, slug] of Object.entries(R)) {
  if (ONLY && !ONLY.split(',').includes(slug)) continue;
  const o = out[name] = { slug };
  try {
    await page.setViewportSize({ width: 1500, height: 950 });
    await page.goto('/financereports/' + slug); await page.waitForTimeout(11000);
    const dates = page.locator('main input[placeholder="DD MMM YYYY"]:visible'); o.dateInputs = await dates.evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || '') + '=' + e.value));
    calls.length = 0;
    o.rangeBefore = await page.locator('main').getByText(/\d{2} \w{3} \d{4}( – \d{2} \w{3} \d{4})?$/).first().innerText().catch(() => null);
    if (o.rangeBefore && o.rangeBefore.includes('–')) o.rangeSet = await setRangeYear(page);
    else if (o.rangeBefore) { await page.locator('main').getByText(o.rangeBefore, { exact: true }).first().click(); await page.waitForTimeout(1500); const pop = page.locator('.MuiPopover-paper:visible, .MuiPopper-root:visible').last(); o.singlePicker = (await pop.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300); for (let i = 0; i < 3 && !/December 2026/.test(await pop.innerText().catch(() => '')); i++) await pop.getByRole('button', { name: /Next month/ }).click().catch(() => {}); await pop.getByRole('button', { name: /^31$/ }).or(pop.getByRole('gridcell', { name: /^31$/ })).last().click().catch(e => o.singleErr = String(e).slice(0, 100)); await pop.getByRole('button', { name: 'Apply' }).click().catch(() => {}); }
    o.rangeAfterLbl = null;
    const n = await dates.count(); if (n) { await typeDate(page, dates.nth(n - 1), '31 Dec 2026'); await page.keyboard.press('Tab'); }
    if (n > 1 && slug !== 'ledger') { const v = await dates.nth(0).inputValue(); if (v !== '01 Jan 2026') { await typeDate(page, dates.nth(0), '01 Jan 2026'); await page.keyboard.press('Tab'); } }
    await page.waitForTimeout(12000);
    o.rangeAfterLbl = await page.locator('main').getByText(/\d{2} \w{3} \d{4}( – \d{2} \w{3} \d{4})?$/).first().innerText().catch(() => null);
    o.dateInputsAfter = await dates.evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || '') + '=' + e.value));
    o.api = [...new Set(calls)];
    o.buttons = await buttons(page);
    o.text = (await page.locator('main').innerText()).replace(/[\u200b]/g, '').replace(/[ \t]+/g, ' ');
    o.rows = await page.locator('main').evaluate(m => [...m.querySelectorAll('tr, [role=row]')].map(r => [...r.querySelectorAll('th, td, [role=gridcell], [role=columnheader]')].map(c => c.innerText.replace(/\s+/g, ' ').trim())).filter(r => r.length));
    o.truncated = await page.locator('main').evaluate(m => [...m.querySelectorAll('td, th, [role=gridcell], [role=columnheader], button, label')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map(e => e.innerText.trim()).filter(Boolean).slice(0, 25));
    o.hScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p2-${slug}-1500.png`, fullPage: true, timeout: 60000 }).catch(() => {});
    for (const fmt of ['Excel', 'PDF']) {
      try { const dl = page.waitForEvent('download', { timeout: 60000 }); await page.getByRole('button', { name: fmt, exact: true }).first().click(); const d = await dl; const f = `scratch/acct22/exports/${slug}-${fmt}-${d.suggestedFilename()}`; await d.saveAs(f); o[fmt] = { file: f, name: d.suggestedFilename(), size: fs.statSync(f).size }; }
      catch (e) { o[fmt] = { err: String(e).split('\n')[0].slice(0, 150) }; await page.keyboard.press('Escape'); }
      await page.waitForTimeout(1500);
    }
    await page.setViewportSize({ width: 1366, height: 768 }); await page.waitForTimeout(1500);
    o.hScroll1366 = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    o.truncated1366 = await page.locator('main').evaluate(m => [...m.querySelectorAll('td, th, [role=gridcell], [role=columnheader], button, label')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map(e => e.innerText.trim()).filter(Boolean).slice(0, 25));
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p2-${slug}-1366.png`, timeout: 60000 }).catch(() => {});
    await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(1500);
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p2-${slug}-1920.png`, timeout: 60000 }).catch(() => {});
    console.log('OK', name, '| range', o.rangeBefore, '->', o.rangeAfterLbl, o.dateInputs.join(','), '->', o.dateInputsAfter.join(','), '| api', o.api.slice(-2).join(' '), '| rows', o.rows.length, '| xlsx', o.Excel?.size ?? o.Excel?.err, '| pdf', o.PDF?.size ?? o.PDF?.err, '| trunc', o.truncated1366.length, '| hscroll1366', o.hScroll1366);
  } catch (e) { o.err = String(e).split('\n')[0]; console.log('ERR', name, o.err); }
  const prev0 = fs.existsSync('scratch/acct22/p2-screens.json') ? JSON.parse(fs.readFileSync('scratch/acct22/p2-screens.json', 'utf8')) : {}; fs.writeFileSync('scratch/acct22/p2-screens.json', JSON.stringify({ ...prev0, [name]: o }, null, 1));
}
await browser.close();
