// Rebuild every Finance report from the raw journals (after-journals.json) and compare with each report API (after-reports.json).
import fs from 'fs';
const J = JSON.parse(fs.readFileSync('scratch/acct22/after-journals.json', 'utf8'));
const R = JSON.parse(fs.readFileSync('scratch/acct22/after-reports.json', 'utf8'));
const F = R.tb.from, T = R.tb.to;
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const inR = d => d >= F && d <= T; const upto = d => d <= T;
const out = {}; const add = (rep, item, expected, api, note = '') => { (out[rep] ||= []).push({ item, expected: r2(expected), api: api == null ? null : r2(api), diff: api == null ? null : r2(api - expected), ok: api != null && Math.abs(api - expected) < 0.011, note }); };
const lines = J.flatMap(j => j.lines.map(l => ({ ...l, date: j.header.entryDate, jid: j.header.id, jno: j.header.number, src: j.header.source, resId: j.header.reservationId, status: j.header.status })));
const coa = Object.fromEntries(R.tb.rows.map(r => [r.accountCode, r]));
// 1 Trial balance
const acc = {}; for (const l of lines) { const a = acc[l.accountCode] ||= { op: 0, dr: 0, cr: 0, cls: coa[l.accountCode]?.classification, name: l.accountName };
  if (l.date < F) a.op += l.baseDebit - l.baseCredit; else if (upto(l.date)) { a.dr += l.baseDebit; a.cr += l.baseCredit; } }
for (const [code, a] of Object.entries(acc)) { const row = R.tb.rows.find(r => r.accountCode === code); if (!a.dr && !a.cr && !a.op && !row) continue;
  add('Trial Balance', `${code} ${a.name} debit`, a.dr, row?.periodDebit ?? 0); add('Trial Balance', `${code} ${a.name} credit`, a.cr, row?.periodCredit ?? 0); add('Trial Balance', `${code} ${a.name} closing (Dr-Cr)`, a.op + a.dr - a.cr, row?.closingBalance ?? 0); }
for (const row of R.tb.rows) if (!acc[row.accountCode]) add('Trial Balance', `${row.accountCode} in report but no journal lines`, 0, row.closingBalance);
const sum = f => Object.values(acc).reduce((s, a) => s + f(a), 0);
add('Trial Balance', 'TOTAL debit', sum(a => a.dr), R.tb.totalDebit); add('Trial Balance', 'TOTAL credit', sum(a => a.cr), R.tb.totalCredit);
add('Trial Balance', 'Debits = credits (difference)', 0, r2(R.tb.totalDebit - R.tb.totalCredit));
// 2 P&L
const rev = sum(a => a.cls === 'Revenue' ? a.cr - a.dr : 0), exp = sum(a => a.cls === 'Expense' ? a.dr - a.cr : 0);
const tbPLrev = R.tbPL.rows.filter(r => r.classification === 'Revenue').reduce((s, r) => s + r.periodCredit - r.periodDebit, 0);
const tbPLexp = R.tbPL.rows.filter(r => r.classification === 'Expense').reduce((s, r) => s + r.periodDebit - r.periodCredit, 0);
add('Profit & Loss', 'Total revenue', rev, tbPLrev); add('Profit & Loss', 'Total expenses', exp, tbPLexp); add('Profit & Loss', 'Net profit', rev - exp, tbPLrev - tbPLexp);
for (const [code, a] of Object.entries(acc)) if (a.cls === 'Revenue' || a.cls === 'Expense') { const row = R.tbPL.rows.find(r => r.accountCode === code); add('Profit & Loss', `${code} ${a.name}`, a.cls === 'Revenue' ? a.cr - a.dr : a.dr - a.cr, row ? (a.cls === 'Revenue' ? row.periodCredit - row.periodDebit : row.periodDebit - row.periodCredit) : 0); }
// 3 Balance sheet
const assets = sum(a => a.cls === 'Assets' ? a.op + a.dr - a.cr : 0), liab = sum(a => a.cls === 'Liability' ? -(a.op + a.dr - a.cr) : 0);
const tbAssets = R.tb.rows.filter(r => r.classification === 'Assets').reduce((s, r) => s + r.closingBalance, 0), tbLiab = -R.tb.rows.filter(r => r.classification === 'Liability').reduce((s, r) => s + r.closingBalance, 0);
add('Balance Sheet', 'Total assets', assets, tbAssets); add('Balance Sheet', 'Liabilities + equity (excl. current earnings)', liab, tbLiab); add('Balance Sheet', 'Current year earnings', rev - exp, tbPLrev - tbPLexp);
add('Balance Sheet', 'Assets - (liabilities + equity + earnings)', 0, r2(tbAssets - tbLiab - (tbPLrev - tbPLexp)));
// 4/5 Agent & supplier balances
for (const [rep, key, ctl, sign] of [['Agent Balances', 'ageAgents', '1200', 1], ['Supplier Balances', 'ageSuppliers', '2100', -1]]) {
  const p = {}; for (const l of lines) if (l.accountCode === ctl && upto(l.date)) { const k = `${l.partyName || '(no party)'} | ${l.currencyCode}`; const x = p[k] ||= { txn: 0, base: 0 }; x.txn += sign * (l.debit - l.credit); x.base += sign * (l.baseDebit - l.baseCredit); }
  for (const [k, x] of Object.entries(p)) { const [n, c] = k.split(' | '); const row = R[key].rows.find(r => r.partyName === n && r.currencyCode === c);
    if (Math.abs(x.txn) < 0.005 && !row) continue; add(rep, `${k} balance (txn currency)`, x.txn, row?.balance ?? 0); add(rep, `${k} balance (AED)`, x.base, row?.baseBalance ?? 0); }
  for (const row of R[key].rows) if (!p[`${row.partyName} | ${row.currencyCode}`]) add(rep, `${row.partyName} | ${row.currencyCode} in report, no ledger lines`, 0, row.baseBalance);
  const totBase = Object.values(p).reduce((s, x) => s + x.base, 0); add(rep, `TOTAL (AED) vs ledger ${ctl}`, totBase, R[key].rows.reduce((s, r) => s + r.baseBalance, 0));
  add(rep, `Control check: ${ctl} in TB`, sign * (acc[ctl].op + acc[ctl].dr - acc[ctl].cr), R[key].control?.controlAccountsBase);
  for (const row of R[key].rows) { const b = row.notDue + row.days1To30 + row.days31To60 + row.days61To90 + row.over90 + row.unapplied; if (Math.abs(b - row.balance) > 0.011) add(rep, `${row.partyName} ${row.currencyCode} ageing buckets add up to balance`, row.balance, b); }
}
// 6 Cash & bank book
for (const a of R.cashBook.accounts) { const x = acc[a.accountCode] || { op: 0, dr: 0, cr: 0 };
  add('Cash & Bank Book', `${a.accountCode} receipts`, x.dr, a.receipts); add('Cash & Bank Book', `${a.accountCode} payments`, x.cr, a.payments); add('Cash & Bank Book', `${a.accountCode} closing`, x.op + x.dr - x.cr, a.closing); }
// 7 Day book
const jIn = J.filter(j => inR(j.header.entryDate)); add('Day Book', 'Number of journals', jIn.length, R.dayBook.entries.length);
add('Day Book', 'Sum of journal totals', jIn.reduce((s, j) => s + j.header.baseTotal, 0), R.dayBook.entries.reduce((s, e) => s + e.baseTotal, 0));
let badDB = 0; for (const e of R.dayBook.entries) { const j = J.find(x => x.header.id === e.journalEntryId); const a = JSON.stringify(j?.lines.map(l => [l.accountCode, l.baseDebit, l.baseCredit])), b = JSON.stringify(e.lines.map(l => [l.accountCode, l.baseDebit, l.baseCredit])); if (a !== b) { badDB++; if (badDB < 4) add('Day Book', `${e.number} lines differ from journal`, 0, 1, a + ' vs ' + b); } }
add('Day Book', 'Journals whose lines differ', 0, badDB);
// 8/9 Registers
for (const [rep, key, list, revAcc] of [['Sales Register', 'sales', 'agentInv', 'Revenue'], ['Purchase Register', 'purchase', 'supInv', 'Expense']]) {
  const docs = (R[list].items || []).filter(i => inR(i.invoiceDate));
  add(rep, 'Number of documents (vs invoice list, all statuses)', docs.length, R[key].rows.length, 'register leaves out cancelled documents'); add(rep, 'Number of non-cancelled documents', docs.filter(i => i.status !== 2).length, R[key].rows.filter(r => !r.cancelled).length);
  const sgn = i => (i.kind === 2 ? -1 : 1); const fx = i => R[key].rows.find(r => r.number === i.number)?.exchangeRate ?? 1;
  for (const i of docs) { const row = R[key].rows.find(r => r.number === i.number); if (!row) { if (i.status !== 2) add(rep, `${i.number} missing`, i.totalAmount, null); continue; }
    if (Math.abs(Math.abs(row.net) - i.netAmount) > 0.011 || Math.abs(Math.abs(row.tax) - i.taxAmount) > 0.011 || (i.kind === 2) !== (row.net < 0)) add(rep, `${i.number} net/tax vs document`, sgn(i) * (i.netAmount + i.taxAmount), row.net + row.tax);
    if ((row.cancelled ? 1 : 0) !== (i.status === 2 ? 1 : 0)) add(rep, `${i.number} cancelled flag`, i.status === 2 ? 1 : 0, row.cancelled ? 1 : 0); }
  const live = R[key].rows.filter(r => !r.cancelled); const s = (f) => live.reduce((t, r) => t + f(r), 0); const fromDocs = f => docs.filter(i => i.status !== 2).reduce((t, i) => t + sgn(i) * f(i) * fx(i), 0);
  add(rep, 'Total base net vs documents', fromDocs(i => i.netAmount), s(r => r.baseNet)); add(rep, 'Total base tax vs documents', fromDocs(i => i.taxAmount), s(r => r.baseTax));
  const glNet = rep === 'Sales Register' ? rev : null; if (glNet != null) add(rep, 'Total base net vs P&L revenue', rev, s(r => r.baseNet), 'only differs by revenue not raised through an invoice');
}
// 10 VAT
const vat2300 = -(acc['2300'] ? acc['2300'].dr - acc['2300'].cr : 0), vat1400 = acc['1400'] ? acc['1400'].dr - acc['1400'].cr : 0;
add('VAT Return', 'Output VAT vs ledger 2300', vat2300, R.vat.totalOutputTax); add('VAT Return', 'Input VAT vs ledger 1400', vat1400, R.vat.totalInputTax); add('VAT Return', 'Net payable', vat2300 - vat1400, R.vat.netPayable);
const sl = R.sales.rows.filter(r => !r.cancelled), pl = R.purchase.rows.filter(r => !r.cancelled);
add('VAT Return', 'Output taxable vs Sales Register taxed net', sl.filter(r => r.baseTax).reduce((t, r) => t + r.baseNet, 0), R.vat.totalOutputTaxable);
add('VAT Return', 'Input taxable vs Purchase Register taxed net', pl.filter(r => r.baseTax).reduce((t, r) => t + r.baseNet, 0), R.vat.totalInputTaxable);
// 11 Profitability
add('Profitability', 'Total revenue vs P&L', rev, R.profitability.totalRevenue); add('Profitability', 'Total expenses vs P&L', exp, R.profitability.totalExpenses); add('Profitability', 'Profit vs P&L', rev - exp, R.profitability.totalProfit);
// 12 Profit per booking (basis 2 = by posting date?) - rebuild from journals tagged with a reservation
const bk = {}; for (const l of lines) if (l.resId && inR(l.date)) { const c = coa[l.accountCode]?.classification; const b = bk[l.resId] ||= { sell: 0, cost: 0 }; if (c === 'Revenue') b.sell += l.baseCredit - l.baseDebit; if (c === 'Expense') b.cost += l.baseDebit - l.baseCredit; }
for (const basis of ['bookingProfit1', 'bookingProfit2']) { const P = R[basis];
  if (P.basis === 2) add(`Profit per Booking (basis ${P.basis})`, 'Total sell vs revenue tagged to bookings in GL', Object.values(bk).reduce((s, b) => s + b.sell, 0), P.totalSell);
  if (P.basis === 2) add(`Profit per Booking (basis ${P.basis})`, 'Total cost vs cost tagged to bookings in GL', Object.values(bk).reduce((s, b) => s + b.cost, 0), P.totalCost);
  for (const row of P.rows) { const b = bk[row.reservationId] || { sell: 0, cost: 0 }; if (Math.abs(b.sell - row.sell) > 0.011 || Math.abs(b.cost - row.cost) > 0.011) add(`Profit per Booking (basis ${P.basis})`, `${row.ref} sell/cost`, b.sell - b.cost, row.sell - row.cost, `GL sell ${r2(b.sell)} cost ${r2(b.cost)} | report sell ${row.sell} cost ${row.cost}`); } }
fs.writeFileSync('scratch/acct22/compare.json', JSON.stringify(out, null, 1));
for (const [rep, rows] of Object.entries(out)) { const bad = rows.filter(r => !r.ok); console.log(`${rep}: ${rows.length} checks, ${bad.length} differ`); bad.slice(0, 12).forEach(b => console.log('   ', b.item, '| expected', b.expected, '| api', b.api, '| diff', b.diff, b.note ? '| ' + b.note.slice(0, 200) : '')); }
