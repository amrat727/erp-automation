// WRITE (user OK): Receivables > agent > Receive. node p1-receive.mjs <event> "<agent>" "<DD Mon YYYY>" <modeCode> "<ref>" "<notes>" INV-x:amt,INV-y:amt
import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
const [EV, AG, DATE, MODE, REF, NOTES, ALLOC] = process.argv.slice(2);
const alloc = Object.fromEntries(ALLOC.split(',').map(x => x.split(':')));
const { browser, page, log } = await session();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto('/payables'); await page.waitForTimeout(9000);
  await pick(page, page.getByPlaceholder('Choose a supplier'), AG.slice(0, 9), new RegExp(AG));
  await page.waitForTimeout(8000); if (process.env.CUR) await page.locator('main').getByRole('button', { name: process.env.CUR, exact: true }).click().catch(() => {}); await page.waitForTimeout(3000);
  await page.locator('main button:visible').filter({ hasText: /^Pay$/ }).first().click(); await page.waitForTimeout(5000);
  const d = page.locator('[role=dialog]:visible').last();
  await typeDate(page, d.getByPlaceholder('DD MMM YYYY').first(), DATE);
  await pick(page, d.getByPlaceholder('Bank transfer, cheque…'), MODE, new RegExp(MODE));
  await d.getByPlaceholder('Enter reference').fill(REF); await d.getByPlaceholder('Enter notes').fill(NOTES);
  for (const tr of await d.locator('tr').all()) {
    const t = await tr.innerText(); const inv = Object.keys(alloc).find(k => t.includes(k)); const num = tr.locator('input[type=number]');
    if (!(await num.count())) continue;
    const cb = tr.locator('input[type=checkbox]');
    if (inv) { if (await cb.count() && !(await cb.isChecked())) await cb.click(); await num.fill(alloc[inv]); }
    else { if (await cb.count() && await cb.isChecked()) await cb.click(); }
  }
  await page.waitForTimeout(1000);
  console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 800));
  await d.screenshot({ path: `reports/Accounts-Validation/shots/p1-${EV}-pay-form.png` });
  const rp = page.waitForResponse(r => /\/accounts\//.test(r.url()) && r.request().method() === 'POST' && !/ai\//.test(r.url()), { timeout: 90000 });
  await d.getByRole('button', { name: /^Pay [A-Z]{3} / }).click(); const r = await rp; const t = await r.text(); console.log('POST', r.status(), r.url().replace(/^.*\/accounts/, '/accounts'), t.slice(0, 800));
  await page.waitForTimeout(7000); await shot(page, `p1-${EV}-pay-after`);
  console.log('AFTER', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
  let j; try { j = JSON.parse(t); } catch {}
  const h = j?.journal?.header ?? j?.header ?? j; const jid = h?.journalEntryId ?? h?.id;
  const jr = jid ? await api(`/accounts/journals/${jid}`) : null;
  const lines = (jr?.lines || []).map(l => ({ acc: l.accountCode, dr: l.baseDebit, cr: l.baseCredit, cur: l.currencyCode, fx: l.exchangeRate, amt: l.debit || l.credit }));
  console.log('JOURNAL', jr?.header?.number, JSON.stringify(lines));
  if (r.status() < 300) addToBook({ event: EV, type: 'Supplier payment', number: h?.number ?? jr?.header?.number, journal: jr?.header?.number, journalId: jid, agent: AG, date: DATE, mode: MODE, reference: REF, allocation: alloc, actualLines: lines });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-pay-error`); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 500)).join('\n'));
await browser.close();
