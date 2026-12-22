// Screen text + Excel export vs report API (31 Dec 2026). A value "matches" when its formatted form appears on the screen / in the Excel.
import fs from 'fs';
const R = JSON.parse(fs.readFileSync('scratch/acct22/after-reports.json', 'utf8'));
const S = fs.existsSync('scratch/acct22/p2-screens.json') ? JSON.parse(fs.readFileSync('scratch/acct22/p2-screens.json', 'utf8')) : {};
const X = fs.existsSync('scratch/acct22/exports.json') ? JSON.parse(fs.readFileSync('scratch/acct22/exports.json', 'utf8')) : {};
const fmt = n => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = n => Math.round(n * 100) / 100;
const out = {};
const xl = slug => { const k = Object.keys(X).find(f => f.startsWith(slug + '-Excel') && /12-31/.test(f)) || Object.keys(X).find(f => f.startsWith(slug + '-Excel')); return k ? { file: k, flat: X[k].flat().map(v => typeof v === 'number' ? fmt(v) : String(v)).join(' | ') } : null; };
const pdf = slug => { const d = 'scratch/acct22/pdftxt/'; const k = fs.readdirSync(d).find(f => f.startsWith(slug + '-PDF') && /12-31/.test(f)); return k ? fs.readFileSync(d + k, 'utf8') : null; };
function chk(name, slug, items) {
  const s = S[name] || { text: null };
  const text = s.text || ''; const x = xl(slug); const P = pdf(slug);
  out[name] = { range: s.rangeAfterLbl, api: s.api?.slice(-1)[0], excel: x?.file || s.Excel?.err || null, pdf: s.PDF?.name || s.PDF?.err || null, rows: items.map(([item, v]) => {
    if (v == null) return { item, api: null };
    const f = fmt(v); const zero = Math.abs(v) < 0.005;
    const onScreen = s.text == null ? null : zero ? true : text.includes(f); const inXl = !x ? null : zero ? true : x.flat.includes(f);
    const inPdf = P == null ? 'n/a' : zero || P.includes(f) ? 'shown' : 'NOT FOUND';
    return { item, api: r2(v), pdf: inPdf, screen: onScreen == null ? 'n/a' : onScreen ? 'shown' : 'NOT FOUND', excel: inXl == null ? 'n/a' : inXl ? 'shown' : 'NOT FOUND' }; }) };
}
const tb = R.tb.rows; chk('Trial Balance', 'trial-balance', [...tb.flatMap(r => [[`${r.accountCode} debit`, r.periodDebit], [`${r.accountCode} credit`, r.periodCredit], [`${r.accountCode} closing`, r.closingBalance]]), ['Total debit', R.tb.totalDebit], ['Total credit', R.tb.totalCredit]]);
const plr = R.tbPL.rows.filter(r => r.classification === 'Revenue' || r.classification === 'Expense'); const rev = plr.filter(r => r.classification === 'Revenue').reduce((s, r) => s + r.periodCredit - r.periodDebit, 0), exp = plr.filter(r => r.classification === 'Expense').reduce((s, r) => s + r.periodDebit - r.periodCredit, 0);
chk('Profit & Loss', 'profit-loss', [...plr.map(r => [`${r.accountCode} ${r.accountName}`, r.classification === 'Revenue' ? r.periodCredit - r.periodDebit : r.periodDebit - r.periodCredit]), ['Total revenue', rev], ['Total expenses', exp], ['Net profit / loss', rev - exp]]);
const assets = tb.filter(r => r.classification === 'Assets').reduce((s, r) => s + r.closingBalance, 0), liab = -tb.filter(r => r.classification === 'Liability').reduce((s, r) => s + r.closingBalance, 0);
chk('Balance Sheet', 'balance-sheet', [...tb.filter(r => r.classification === 'Assets' || r.classification === 'Liability').map(r => [`${r.accountCode} ${r.accountName}`, r.closingBalance]), ['Total assets', assets], ['Liabilities + equity', liab], ['Current year earnings', rev - exp], ['Liabilities + equity + earnings', liab + rev - exp]]);
for (const [n, k, sl] of [['Agent Balances', 'ageAgents', 'agent-balances'], ['Supplier Balances', 'ageSuppliers', 'supplier-balances']]) chk(n, sl, [...R[k].rows.flatMap(r => [[`${r.partyName} ${r.currencyCode} balance`, r.balance], [`${r.partyName} AED`, r.baseBalance]]), ['Total AED', R[k].rows.reduce((s, r) => s + r.baseBalance, 0)], ['Control account', R[k].control?.controlAccountsBase]]);
chk('Profitability', 'profitability', [['Revenue', R.profitability.totalRevenue], ['Expenses', R.profitability.totalExpenses], ['Profit', R.profitability.totalProfit]]);
chk('Day Book', 'day-book', [['Sum of journal totals', R.dayBook.entries.reduce((s, e) => s + e.baseTotal, 0)], ...R.dayBook.entries.slice(-8).map(e => [`${e.number} total`, e.baseTotal])]);
chk('Cash & Bank Book', 'cash-book', R.cashBook.accounts.flatMap(a => [[`${a.accountCode} receipts`, a.receipts], [`${a.accountCode} payments`, a.payments], [`${a.accountCode} closing`, a.closing]]));
for (const [n, k, sl] of [['Sales Register', 'sales', 'sales-register'], ['Purchase Register', 'purchase', 'purchase-register']]) chk(n, sl, [...R[k].rows.map(r => [`${r.number} total`, r.total]), ['Total base net', R[k].rows.reduce((s, r) => s + r.baseNet, 0)], ['Total base tax', R[k].rows.reduce((s, r) => s + r.baseTax, 0)], ['Total base', R[k].rows.reduce((s, r) => s + r.baseTotal, 0)]]);
chk('VAT Return', 'vat-return', [['Output taxable', R.vat.totalOutputTaxable], ['Output VAT', R.vat.totalOutputTax], ['Input taxable', R.vat.totalInputTaxable], ['Input VAT', R.vat.totalInputTax], ['Net payable', R.vat.netPayable]]);
chk('Profit per Booking', 'booking-profit', [...R.bookingProfit1.rows.flatMap(r => [[`${r.ref} sell`, r.sell], [`${r.ref} cost`, r.cost], [`${r.ref} profit`, r.profit]]), ['Total sell', R.bookingProfit1.totalSell], ['Total cost', R.bookingProfit1.totalCost], ['Total profit', R.bookingProfit1.totalProfit]]);
fs.writeFileSync('scratch/acct22/screen-compare.json', JSON.stringify(out, null, 1));
for (const [n, o] of Object.entries(out)) { if (o.err) { console.log(n, 'ERR', o.err); continue; } const rs = o.rows.filter(r => r.api != null); const bs = rs.filter(r => r.screen === 'NOT FOUND'), bx = rs.filter(r => r.excel === 'NOT FOUND'), bp = rs.filter(r => r.pdf === 'NOT FOUND');
  console.log(`${n}: ${rs.length} values | range ${o.range} | not on screen ${bs.length} | not in Excel ${bx.length} | not in PDF ${bp.length} (${o.excel ? 'xlsx' : 'no xlsx'}, ${o.pdf ? 'pdf' : 'no pdf'})`); bs.slice(0, 6).forEach(b => console.log('   screen missing:', b.item, b.api)); bx.slice(0, 4).forEach(b => console.log('   excel missing:', b.item, b.api)); bp.slice(0, 6).forEach(b => console.log('   pdf missing:', b.item, b.api)); }
