// READ ONLY: open each Finance > Reports item by clicking the menu; record URL, text, buttons, API calls
import { open, text, buttons } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
const R = ['Trial Balance','Profit & Loss','Balance Sheet','Account Ledger','Agent Balances','Supplier Balances','Profitability','Day Book','Cash & Bank Book','Sales Register','Purchase Register','VAT Return','Profit per Booking'];
const log = []; const { browser, page } = await open({ log }); const out = {};
const calls = []; page.on('request', q => { if (/apiproxy|pilottest/.test(q.url()) && q.method() === 'GET') calls.push(q.url().replace(/^https:\/\/[^/]+\/pilot/, '')); });
await page.goto('/dashboard'); await page.waitForTimeout(8000);
for (const r of R) {
  try {
    const nav = page.locator('nav, aside, [class*=Drawer]').first();
    if (!(await nav.getByText(r, { exact: true }).first().isVisible().catch(() => false))) {
      await nav.getByText('Finance', { exact: true }).first().click(); await page.waitForTimeout(1000);
      if (!(await nav.getByText(r, { exact: true }).first().isVisible().catch(() => false))) { await nav.getByText('Reports', { exact: true }).first().click(); await page.waitForTimeout(1000); }
    }
    calls.length = 0;
    await nav.getByText(r, { exact: true }).first().click(); await page.waitForTimeout(12000);
    out[r] = { url: page.url().replace(/^https:\/\/[^/]+/, ''), buttons: await buttons(page), api: [...new Set(calls)].filter(u => !/notification|ai\/|chat|me$|menu/.test(u)).slice(0, 12), text: (await text(page)).slice(0, 4000) };
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-rpt-${r.replace(/[^a-z]+/gi, '-').toLowerCase()}.png`, fullPage: true, timeout: 60000 }).catch(() => {});
    console.log('OK', r, out[r].url);
  } catch (e) { out[r] = { err: e.message.slice(0, 200) }; console.log('ERR', r, e.message.slice(0, 100)); }
}
fs.writeFileSync('scratch/acct22/p0-finreports2.json', JSON.stringify(out, null, 1));
await browser.close();
