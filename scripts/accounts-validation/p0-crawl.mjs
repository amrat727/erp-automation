// READ ONLY (writes blocked): Phase 0 look at every Finance screen + Reports
import { open, text, buttons } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
const R = [['journals','/journals'],['contra','/contravouchers'],['payment','/paymentvouchers'],['receipt','/receiptvouchers'],['recurring','/recurringjournals'],['bankrecon','/bankreconciliation'],['reconaccounts','/bankreconaccounts'],['agentinv','/agentinvoices'],['supinv','/supplierinvoices'],['receivables','/receivables'],['wallet','/walletposting'],['payables','/payables'],['accrual','/payablesaccrual'],['supstmt','/supplierstatements'],['refunds','/refundpayouts'],['accgroup','/accountgroup'],['coa','/chartofaccounts'],['exchtype','/exchangetypes'],['exchrate','/exchangerates'],['settings','/accountingsettings'],['periods','/financialperiods'],['serviceacc','/servicetypeaccounts'],['tax','/tax'],['taxdetail','/taxdetail'],['reports','/reports']];
const log = []; const { browser, page } = await open({ log });
const out = {};
for (const [k, p] of (process.argv[2] ? R.filter(r => process.argv.slice(2).includes(r[0])) : R)) {
  try {
    await page.goto(p); await page.waitForTimeout(9000);
    out[k] = { url: page.url(), buttons: await buttons(page), text: (await text(page)).slice(0, 3500) };
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-${k}.png`, fullPage: true, timeout: 60000 }).catch(() => {});
    console.log('OK', k, out[k].text.slice(0, 120));
  } catch (e) { out[k] = { err: String(e).slice(0, 200) }; console.log('ERR', k, e.message.slice(0, 100)); }
}
fs.writeFileSync(`scratch/acct22/p0-${process.argv[2] ? 'part' : 'all'}.json`, JSON.stringify(out, null, 1));
fs.writeFileSync('scratch/acct22/p0-blocked.log', log.join('\n'));
await browser.close();
