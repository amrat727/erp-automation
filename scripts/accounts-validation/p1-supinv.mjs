// WRITE (own hotel 547, user OK): Supplier Invoices > Enter Supplier Invoice > Add from To Be Invoiced <ref>; correct line to Net + UAE VAT 5% + 5100; Post.
//  node p1-supinv.mjs <event> <ref> <supplierInvNo> <net> <tax> "<due DD Mon YYYY>" "<notes>"
import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
const [EV, REF, SINV, NET, TAX, DUE, NOTES] = process.argv.slice(2);
const { browser, page, log } = await session();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto('/supplierinvoices'); await page.waitForTimeout(9000);
  await page.getByRole('button', { name: 'Enter Supplier Invoice' }).click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]:visible').last();
  await pick(page, d.getByRole('combobox').first(), 'Bastakiya', /Bastakiya/); await page.waitForTimeout(1500);
  await d.getByPlaceholder("Enter supplier's invoice no.").fill(SINV);
  if (REF.startsWith('MANUAL:')) { await d.getByPlaceholder('e.g. AED').click(); await page.getByRole('option', { name: /^AED/ }).first().click(); await d.getByPlaceholder("What's being billed").last().fill(REF.slice(7)); } else {
  await d.getByRole('button', { name: 'Add from To Be Invoiced' }).click(); await page.waitForTimeout(4000);
  const row = d.locator('tr').filter({ hasText: REF }).first();
  await row.locator('input[type=checkbox]').first().check().catch(async () => { await row.click(); }); await page.waitForTimeout(800);
  await d.getByRole('button', { name: /^Add \d+ Lines?$/ }).click(); await page.waitForTimeout(2500); }
  console.log('AFTER ADD', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 700));
  console.log('currency now', await d.getByPlaceholder('e.g. AED').inputValue());
  const dates = d.getByPlaceholder('DD MMM YYYY'); if (DUE) await typeDate(page, dates.nth(1), DUE); await typeDate(page, dates.nth(2), '23 Dec 2026');
  const lineNet = d.getByPlaceholder("What's being billed").last().locator('xpath=ancestor::tr[1]').locator('input[type=number]');
  await lineNet.nth(0).fill(NET);
  await pick(page, d.getByPlaceholder('None').last(), 'UAE VAT 5', /UAE VAT 5% \(Standard Rated\)/); await page.waitForTimeout(1200);
  const taxIn = lineNet.nth(1); console.log('supplier tax amount after choosing VAT 5%:', JSON.stringify(await taxIn.inputValue())); if (!(+await taxIn.inputValue())) await taxIn.fill(TAX);
  await pick(page, d.getByPlaceholder('Default').last(), '5100', /^5100/);
  if (NOTES) await d.locator('textarea:visible').last().fill(NOTES).catch(() => console.log('no notes'));
  await page.waitForTimeout(1000);
  console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 900));
  await d.screenshot({ path: `reports/Accounts-Validation/shots/p1-${EV}-supinv-form.png` });
  const rp = page.waitForResponse(r => /\/accounts\/supplier-invoices(\?|$)/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 });
  await d.getByRole('button', { name: 'Post Invoice' }).click(); const r = await rp; const t = await r.text(); console.log('POST', r.status(), t.slice(0, 600));
  await page.waitForTimeout(6000); await shot(page, `p1-${EV}-supinv-after`);
  let j; try { j = JSON.parse(t); } catch {} const inv = j?.invoice ?? j;
  const jr = inv?.journalEntryId ? await api(`/accounts/journals/${inv.journalEntryId}`) : null;
  const lines = (jr?.lines || []).map(l => ({ acc: l.accountCode, dr: l.baseDebit, cr: l.baseCredit, cur: l.currencyCode, fx: l.exchangeRate, amt: l.debit || l.credit }));
  console.log('INVOICE', inv?.number, jr?.header?.number, JSON.stringify(lines));
  if (r.status() < 300) addToBook({ event: EV, type: 'Supplier invoice', number: inv?.number, supplierRef: SINV, journal: jr?.header?.number, journalId: inv?.journalEntryId, reservation: REF, date: inv?.invoiceDate, currency: inv?.currencyCode, net: +NET, tax: +TAX, total: inv?.totalAmount, actualLines: lines });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-supinv-error`); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 500)).join('\n'));
await browser.close();
