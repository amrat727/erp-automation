// WRITE (user OK): Agent Invoices > To Invoice > Raise Invoice for <ref>; correct the line to Net + UAE VAT 5% + revenue 4100; Post.
//  node p1-invoice.mjs <event> <ref> <net> <taxAmt> <dueDate "DD Mon YYYY"> "<notes>"
import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
const [EV, REF, NET, TAX, DUE, NOTES] = process.argv.slice(2);
const { browser, page, log } = await session();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto('/agentinvoices'); await page.waitForTimeout(9000);
  await page.getByRole('button', { name: /To Invoice/ }).click(); await page.waitForTimeout(5000);
  const list = page.locator('[role=dialog]:visible').last();
  await list.locator('tr').filter({ hasText: REF }).first().getByText('Raise Invoice').click(); await page.waitForTimeout(5000);
  const f = page.locator('[role=dialog]:visible').last();
  const dates = f.getByPlaceholder('DD MMM YYYY'); console.log('invoice date default', await dates.nth(0).inputValue());
  if (DUE) await typeDate(page, dates.nth(1), DUE);
  const net = f.locator('input[placeholder="0"]').first(); await net.fill(NET);
  await pick(page, f.getByPlaceholder('None').first(), 'UAE VAT 5', /UAE VAT 5% \(Standard Rated\)/); await page.waitForTimeout(1500);
  const taxIn = f.locator('input[placeholder="0"]').nth(1); console.log('tax amount shown after choosing VAT 5%:', JSON.stringify(await taxIn.inputValue())); if (TAX && !(+await taxIn.inputValue())) await taxIn.fill(TAX);
  if (process.env.REV !== 'default') await pick(page, f.getByPlaceholder('Default').first(), '4100', /^4100/);
  if (NOTES) await f.locator('textarea:visible').last().fill(NOTES).catch(() => console.log('no notes field'));
  await page.waitForTimeout(1000);
  console.log('FORM', (await f.innerText()).replace(/\s+/g, ' ').slice(0, 600));
  await f.screenshot({ path: `reports/Accounts-Validation/shots/p1-${EV}-invoice-form.png` });
  const rp = page.waitForResponse(r => /\/accounts\/agent-invoices(\?|$)/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 });
  await f.getByRole('button', { name: 'Post Invoice' }).click(); const r = await rp; const t = await r.text(); console.log('POST', r.status(), t.slice(0, 700));
  await page.waitForTimeout(6000); await shot(page, `p1-${EV}-invoice-after`);
  let j; try { j = JSON.parse(t); } catch {}
  if (r.status() < 300) {
    const inv = j?.invoice ?? j; const jid = inv?.journalEntryId; const jr = jid ? await api(`/accounts/journals/${jid}`) : null;
    const lines = (jr?.lines || []).map(l => ({ acc: l.accountCode, dr: l.baseDebit, cr: l.baseCredit, cur: l.currencyCode, fx: l.exchangeRate, amt: l.debit || l.credit }));
    console.log('INVOICE', inv?.number, 'journal', jr?.header?.number, JSON.stringify(lines));
    addToBook({ event: EV, type: 'Agent invoice', number: inv?.number, journal: jr?.header?.number, journalId: jid, reservation: REF, date: inv?.invoiceDate, currency: inv?.currencyCode, net: +NET, tax: +TAX, total: inv?.totalAmount,
      expected: { note: 'accountant view: Dr 1200 total / Cr 4100 net / Cr 2300 VAT (in base AED)' }, actualLines: lines });
  }
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-invoice-error`); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 400)).join('\n'));
await browser.close();
