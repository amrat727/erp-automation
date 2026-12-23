// Builds reports/Accounts-Validation/Accounts-Missing-Screens-23Dec2026.xlsx:
// missing Finance screens + reports, the screens the Finance menu has today, and the 21 gaps of MISSING-FEATURES.md.
//   node scripts/accounts-validation/build-missing-screens.mjs
import ExcelJS from 'exceljs'; import fs from 'fs';

const DIR = 'reports/Accounts-Validation';
const OUT = `${DIR}/Accounts-Missing-Screens-23Dec2026.xlsx`;
const FONT = { name: 'Arial', size: 10 };
const VAL = 'Found in the validation 22-23 Dec';
const MENU = 'Finance menu compared with standard accounting';

const missing = [
  ['Screen', 'Fixed-asset register', 'No asset screen. The laptop purchase and its depreciation had to be entered as manual journals.',
    'Asset list (cost, purchase date, useful life, method), monthly depreciation run that posts the journal, disposal / write-off.',
    'Assets and depreciation must be traceable per asset for the auditor; manual journals are easy to forget or double-post.', 'High', VAL],
  ['Screen', 'Payroll / salary posting', 'Salaries can only be posted as a manual journal (done into 2400).',
    'Employee list, monthly salary sheet, posting to salary expense / accrued salaries, payment run (WPS file for UAE).',
    'Salaries are a monthly fixed cost; a manual journal gives no per-employee record.', 'Medium', VAL],
  ['Screen', 'Post-dated cheques (PDC) register', 'Bank has a cheque payment mode (ENBD-AED-CHQ) but nothing tracks a cheque from receipt to clearing.',
    'List of cheques received and issued with due date; deposit, clear, bounce and replace actions that post the right entries.',
    'PDCs are common in the UAE; the accountant needs to know which cheques fall due and which bounced.', 'Medium', MENU],
  ['Screen', 'Budgets', 'No budget screen in Finance.',
    'Budget per account per month for the year, with a Budget vs Actual report.',
    'The owner compares spending and sales with the plan every month.', 'Low', MENU],
  ['Screen', 'Month-end closing checklist', 'Accrual, revaluation, depreciation, bank reconciliation and period lock are on separate screens with no guided close.',
    'One checklist per month: each step with status, who did it and when, and the period lock at the end.',
    'Stops steps being missed before a month is locked.', 'Medium', VAL],
  ['Report', 'Cash Flow Statement', 'Not in Reports. Reports has Trial Balance, P&L and Balance Sheet only as main statements.',
    'Cash from operating, investing and financing activities for a date range, matching the Cash & Bank Book movement.',
    'One of the three main financial statements; banks and auditors ask for it.', 'High', MENU],
  ['Report', 'UAE VAT 201 return + company TRN', 'VAT Return exists, but not in the FTA VAT 201 box layout, and the company TRN is not set ("No company tax registration number yet").',
    'TRN in company settings; VAT Return laid out as the FTA form (box 1 standard-rated by emirate ... box 9 recoverable input tax).',
    'The VAT figures are typed into the FTA portal box by box; the report should match the form.', 'High', VAL],
  ['Report', 'Printable bank reconciliation statement', 'Bank Reconciliation lets you tick lines and Finish, but prints nothing.',
    'Statement showing book balance, uncleared deposits, uncleared payments and bank statement balance, for each finished statement.',
    'Month-end evidence for the auditor that the bank is reconciled.', 'Medium', VAL],
];

const existing = [
  ['Transactions', 'Journals'], ['Transactions', 'Contra'], ['Transactions', 'Receipt'], ['Transactions', 'Payment'],
  ['Transactions', 'Recurring Journals'], ['Transactions', 'Accrual'],
  ['Agents & suppliers', 'Agent Invoices'], ['Agents & suppliers', 'Supplier Invoices'], ['Agents & suppliers', 'Receivables'],
  ['Agents & suppliers', 'Payables'], ['Agents & suppliers', 'Agent Wallet'], ['Agents & suppliers', 'Supplier Statement'],
  ['Agents & suppliers', 'Refunds'],
  ['Bank', 'Bank Reconciliation'], ['Bank', 'Reconciliation Accounts'],
  ['Setup', 'Account Groups'], ['Setup', 'Chart of Accounts'], ['Setup', 'Exchange Types'], ['Setup', 'Exchange Rates'],
  ['Setup', 'Settings'], ['Setup', 'Financial Periods'], ['Setup', 'Service Accounts'], ['Setup', 'Tax'], ['Setup', 'Tax Details'],
  ['Reports', 'Reports (13 reports: Trial Balance, P&L, Balance Sheet, Agent / Supplier Balances, Profitability, Day Book, Cash & Bank Book, Sales / Purchase Registers, VAT Return, Profit per Booking, Account Ledger)'],
];

// the 21 gaps, read from MISSING-FEATURES.md so both stay the same
const md = fs.readFileSync(`${DIR}/MISSING-FEATURES.md`, 'utf8');
const gaps = md.split('\n').filter(l => /^\| \d+ \|/.test(l))
  .map(l => l.split('|').slice(1, -1).map(c => c.trim().replace(/\*\*/g, '')))
  .map(([n, area, what, why]) => [Number(n), area, what, why === '—' ? '' : why]);
if (gaps.length !== 21) throw new Error(`expected 21 gaps, got ${gaps.length}`);

const wb = new ExcelJS.Workbook();
const head = (ws, cols) => {
  ws.columns = cols.map(([h, w]) => ({ header: h, width: w }));
  const r = ws.getRow(1); r.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
  r.alignment = { vertical: 'middle', wrapText: true }; r.height = 22;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
};
const body = ws => ws.eachRow((row, i) => { if (i > 1) row.eachCell({ includeEmpty: true }, c => {
  c.font = { ...FONT, ...(c.font?.bold ? { bold: true } : {}) }; c.alignment = { vertical: 'top', wrapText: true };
  c.border = { bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } } }; }); });

// 1. Missing screens & reports
const m = wb.addWorksheet('Missing screens & reports');
head(m, [['#', 5], ['Type', 9], ['Missing screen / report', 28], ['Today in the system', 45], ['What it should do', 50], ['Why an accountant needs it', 42], ['Suggested priority', 12], ['Where it came from', 26]]);
missing.forEach((r, i) => m.addRow([i + 1, ...r]));
const pc = { High: 'FFF8CBAD', Medium: 'FFFFE699', Low: 'FFE2EFDA' };
for (let i = 2; i <= missing.length + 1; i++) { const c = m.getCell(i, 7); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pc[c.value] } }; }
body(m);
for (let i = 2; i <= missing.length + 1; i++) m.getCell(i, 3).font = { ...FONT, bold: true };
const n = missing.length + 1;
m.addRow([]);
const tot = [['Missing screens', `COUNTIF(B2:B${n},"Screen")`, 5], ['Missing reports', `COUNTIF(B2:B${n},"Report")`, 3],
  ['High priority', `COUNTIF(G2:G${n},"High")`, 3]];
for (const [label, f, res] of tot) { const r = m.addRow(['', '', label, { formula: f, result: res }]); r.getCell(3).font = { ...FONT, bold: true }; r.getCell(4).font = FONT; r.getCell(4).alignment = { horizontal: 'left' }; }
const note = m.addRow(['', '', 'Note: "Suggested priority" is the tester\'s suggestion, not agreed with the owner. Nothing here is raised in Jira yet.']);
note.getCell(3).font = { ...FONT, italic: true, color: { argb: 'FF595959' } };

// 2. Finance screens today
const e = wb.addWorksheet('Finance screens today');
head(e, [['#', 5], ['Area', 20], ['Screen in the Finance menu', 90]]);
existing.forEach((r, i) => e.addRow([i + 1, ...r]));
body(e);

// 3. Gaps inside existing screens
const g = wb.addWorksheet('Gaps in existing screens');
head(g, [['#', 5], ['Area', 18], ['What is missing', 70], ['Why an accountant needs it', 55]]);
gaps.forEach(r => g.addRow(r));
body(g);
g.addRow([]);
g.addRow(['', '', 'Source: reports/Accounts-Validation/MISSING-FEATURES.md (validation on DMC, 22-23 Dec 2026).']).getCell(3).font = { ...FONT, italic: true, color: { argb: 'FF595959' } };

await wb.xlsx.writeFile(OUT);
console.log(`${OUT}: ${missing.length} missing, ${existing.length} existing screens, ${gaps.length} gaps`);
