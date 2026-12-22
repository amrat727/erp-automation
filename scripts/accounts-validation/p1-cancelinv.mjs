// WRITE (own invoice): Agent invoice detail > Cancel invoice (reason) . node p1-cancelinv.mjs <event> <number> "<reason>"
import { session, shot, addToBook } from './post-lib.mjs';
const [EV, NUM, REASON] = process.argv.slice(2);
const { browser, page, log } = await session();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto('/agentinvoices'); await page.waitForTimeout(9000);
  await page.locator('main tr').filter({ hasText: NUM }).first().getByText(NUM).click(); await page.waitForTimeout(5000);
  const d = page.locator('[role=dialog]:visible').last();
  await d.getByRole('button', { name: 'Cancel invoice' }).click(); await page.waitForTimeout(3000);
  const c = page.locator('[role=dialog]:visible').last();
  console.log('CANCEL DIALOG', (await c.innerText()).replace(/\s+/g, ' ').slice(0, 600));
  const inp = c.locator('textarea:visible, input[type=text]:visible').first(); if (await inp.count()) await inp.fill(REASON);
  await c.screenshot({ path: `reports/Accounts-Validation/shots/p1-${EV}-cancel-dialog.png` });
  const rp = page.waitForResponse(r => /agent-invoices\/\d+\/cancel/.test(r.url()), { timeout: 90000 });
  await c.getByRole('button', { name: 'Cancel It', exact: true }).last().click(); const r = await rp; const t = await r.text(); console.log('CANCEL', r.status(), t.slice(0, 800));
  await page.waitForTimeout(6000); await shot(page, `p1-${EV}-cancel-after`);
  let j; try { j = JSON.parse(t); } catch {}
  const inv = (await api(`/accounts/agent-invoices?page=1&pageSize=20`))?.items?.filter(i => i.number === NUM || i.originalInvoiceNumber === NUM) || [];
  for (const i of inv) { console.log('DOC', i.number, i.kind, i.status, i.totalAmount, i.journalNumber, i.cancelReason); }
  const cn = inv.find(i => i.originalInvoiceNumber === NUM);
  const jid = cn?.journalEntryId ?? j?.journalEntryId; const jr = jid ? await api(`/accounts/journals/${jid}`) : null;
  const lines = (jr?.lines || []).map(l => ({ acc: l.accountCode, dr: l.baseDebit, cr: l.baseCredit }));
  console.log('CANCEL JOURNAL', jr?.header?.number, JSON.stringify(lines));
  if (r.status() < 300) addToBook({ event: EV, type: 'Agent invoice cancelled', number: NUM, creditNote: cn?.number, journal: jr?.header?.number, reason: REASON, actualLines: lines });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-cancel-error`); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 300)).join('\n'));
await browser.close();
