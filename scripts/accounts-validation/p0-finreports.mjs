// READ ONLY: Finance > Reports submenu items, open each
import { open, text, buttons } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
const log = []; const { browser, page } = await open({ log }); const out = { items: [], pages: {} };
await page.goto('/dashboard'); await page.waitForTimeout(8000);
await page.getByText('Finance', { exact: true }).first().click(); await page.waitForTimeout(1500);
const nav = page.locator('nav, aside, [class*=Drawer]').first();
await nav.getByText('Reports', { exact: true }).first().click(); await page.waitForTimeout(2000);
out.menuAfter = (await nav.innerText()).replace(/\s+/g, ' ');
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-finance-reports-menu.png' }).catch(() => {});
const links = await nav.locator('a').evaluateAll(as => as.map(a => [a.innerText.trim(), a.getAttribute('href')]));
out.links = links;
fs.writeFileSync('scratch/acct22/p0-finreports.json', JSON.stringify(out, null, 1));
const skip = /^\/(dashboard|company|reservations?|quotes|agents?|suppliers?|packages?|contracts|enquiries|amendment|feedback|playground|reports|operations|product-search)/;
const known = ['/journals','/contravouchers','/paymentvouchers','/receiptvouchers','/recurringjournals','/bankreconciliation','/bankreconaccounts','/agentinvoices','/supplierinvoices','/receivables','/walletposting','/payables','/payablesaccrual','/supplierstatements','/refundpayouts','/accountgroup','/chartofaccounts','/exchangetypes','/exchangerates','/accountingsettings','/financialperiods','/servicetypeaccounts','/tax','/taxdetail','/price-rules'];
for (const [name, href] of links) {
  if (!href || known.includes(href) || skip.test(href)) continue;
  await page.goto(href); await page.waitForTimeout(10000);
  out.pages[href] = { name, url: page.url(), buttons: await buttons(page), text: (await text(page)).slice(0, 3000) };
  await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-rpt${href.replace(/\//g, '-')}.png`, fullPage: true }).catch(() => {});
}
fs.writeFileSync('scratch/acct22/p0-finreports.json', JSON.stringify(out, null, 1));
await browser.close();
