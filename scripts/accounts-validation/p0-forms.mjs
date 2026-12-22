// READ ONLY (writes blocked): open the Add forms (no save) and record fields + API GETs; service accounts API
import { open, text, buttons } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
const log = []; const { browser, page } = await open({ log }); const out = {};
const calls = []; page.on('response', async r => { const u = r.url(); if (/pilottest|apiproxy/.test(u) && r.request().method() === 'GET' && !/notification|ai\/|chat|lookups\/(countries|currencies)/.test(u)) calls.push([u.replace(/^https:\/\/[^/]+(\/pilot)?/, ''), (await r.text().catch(() => '')).slice(0, 1500)]); });
const F = [['serviceacc', '/servicetypeaccounts', null], ['journal', '/journals', 'Add Journal Voucher'], ['receipt', '/receiptvouchers', 'Add Receipt Voucher'], ['payment', '/paymentvouchers', 'Add Payment Voucher'], ['contra', '/contravouchers', 'Add Contra Voucher'], ['reconacc', '/bankreconaccounts', 'Add Reconciliation Account'], ['recurring', '/recurringjournals', 'Add Recurring Journal'], ['supinv', '/supplierinvoices', 'Enter Supplier Invoice'], ['agentinv', '/agentinvoices', 'Raise Invoice']];
for (const [k, p, btn] of F) {
  calls.length = 0;
  try {
    await page.goto(p); await page.waitForTimeout(9000);
    if (btn) { await page.getByRole('button', { name: btn }).first().click(); await page.waitForTimeout(6000); }
    const dlg = page.locator('[role=dialog]').last();
    const scope = (await dlg.count()) ? dlg : page.locator('main');
    out[k] = { url: page.url().replace(/^https:\/\/[^/]+/, ''), text: (await scope.innerText()).replace(/\s+/g, ' ').slice(0, 3000),
      labels: await scope.locator('label').allInnerTexts().catch(() => []), buttons: (await scope.locator('button:visible').allInnerTexts()).map(s => s.trim()).filter(Boolean),
      api: calls.map(c => c[0]).slice(0, 15) };
    if (k === 'serviceacc') out[k].apiBodies = calls.filter(c => /service/i.test(c[0])).map(c => c[0] + ' => ' + c[1]);
    await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-form-${k}.png`, fullPage: true }).catch(() => {});
    console.log('OK', k);
  } catch (e) { out[k] = { err: e.message.slice(0, 200) }; console.log('ERR', k, e.message.slice(0, 120)); }
}
fs.writeFileSync('scratch/acct22/p0-forms.json', JSON.stringify(out, null, 1)); fs.writeFileSync('scratch/acct22/p0-forms-blocked.log', log.join('\n'));
await browser.close();
