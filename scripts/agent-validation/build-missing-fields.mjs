// Builds reports/Agent-Validation/Agent-Missing-Fields-23Dec2026.xlsx:
// fields a real sales / accounts user needs on the Agent screens that are not there (23 Dec validation, agent AG-00832),
// plus the fields the Agent screens have today. Not raised in Jira (user's instruction).
//   node scripts/agent-validation/build-missing-fields.mjs
import ExcelJS from 'exceljs';

const OUT = 'reports/Agent-Validation/Agent-Missing-Fields-23Dec2026.xlsx';
const FONT = { name: 'Arial', size: 10 };

// [area, missing field, today in the system, what it should do, why a DMC needs it, seen in the test, priority, where]
const missing = [
  ['Company', 'Tax / registration numbers of an Indian or GCC agency (GSTIN, PAN, trade licence no., IATA / TIDS code)',
    'Only one "VAT" number with a certificate copy on Financials > Tax and documents.',
    'Separate fields for GSTIN and PAN (India), trade licence number and expiry (UAE / GCC), IATA or TIDS code, each with a document copy.',
    'Indian agents need GSTIN / PAN on every invoice (TCS on overseas tour packages); GCC agents are checked on their trade licence before credit is given.',
    'Blue Lagoon Travels (Mumbai) - nowhere to store its GSTIN or PAN; the VAT box is meant for a UAE TRN.',
    'High', 'Agent > Financials > Tax and documents'],
  ['Credit', 'Security deposit / bank guarantee against the credit line',
    'Only a credit limit (one line in the default currency) and a note.',
    'Guarantee type (cash deposit, bank guarantee, none), amount, bank and expiry date, with a reminder before it expires.',
    'DMCs give credit to new agencies only against a guarantee; the limit should not exceed it and must be reviewed when it expires.',
    'Credit raised 15,000 -> 20,000 USD with only a free-text note.',
    'High', 'Agent > Financials > Credit'],
  ['Credit', 'Credit review / expiry date and credit hold',
    'Credit stays at its limit until someone changes it; the only way to stop booking on credit is Blocked or switching credit off.',
    'Review date for the limit, and a "credit hold" switch that keeps the agent bookable (pre-paid) but stops new bookings on credit when it is overdue.',
    'Finance stops credit for late payers without blocking the whole agency.',
    'Blocking AG-00832 removed it from every picker and from the portal.',
    'Medium', 'Agent > Financials > Credit'],
  ['Agreement', 'Agreement / contract validity with the agency',
    'No dates on the agent at all except its creation date.',
    'Agreement start and end date, signed agreement upload, commission or markup terms reference.',
    'Rates and credit are given under a signed agreement that has to be renewed every year.',
    'Nothing to record for Blue Lagoon.',
    'Medium', 'Agent > Overview'],
  ['Company', 'Phone number and website on the agent itself',
    'Phone only inside each contact and in the address block; no website field.',
    'Main office phone and website on Overview, shown in the list and on documents.',
    'Reservations staff call the agency desk, not a named person; the website is checked when an agency applies.',
    'Phone typed twice (contact + address) for Blue Lagoon.',
    'Low', 'Agent > Overview'],
  ['Company', 'Branch / desk location and client type on the screen',
    'The agent record has "desk location" and "client type" (Audit History shows "Client type: General") but no field on any tab.',
    'Show Desk location (our branch that handles the agent) and Client type / segment on Overview, editable.',
    'Branch-wise sales reports and workload need the handling desk.',
    'Audit History of AG-00832 lists "Client type General" - not visible anywhere else.',
    'Medium', 'Agent > Overview'],
  ['Agent list', 'More list columns: City, Account manager, Default currency, Credit limit / available, Created on',
    'Columns menu offers only Code, Name, Email, Country, Sales channel, Status, Active.',
    'Optional columns for City, Account manager, Default currency, Credit used / available, Created on, plus filters on them.',
    'Sales managers look for "my agents" and "agents near their limit"; two agents with the same name are told apart by city.',
    'AG-00769 and AG-00832 (both Blue Lagoon Travels Pvt Ltd, India) look the same in the list except the code and e-mail.',
    'Medium', 'Agents list > Columns'],
  ['Audit', 'Search and filters in the Agents list Audit History',
    'Audit History of the Agents list shows 709 changes with only All / Created / Updated / Inactivated - no search by agent, user or date.',
    'Search by agent name / code, filter by user and date range.',
    'An auditor looking for one agent\'s credit change has to page through hundreds of entries.',
    '709 entries on 23 Dec; the Blue Lagoon entries only found because they were the newest.',
    'Medium', 'Agents list > Audit History'],
  ['Contacts', 'Free roles for agency contacts',
    'Contact Role is a fixed list built for hotels (Front Office, Guest Relations, Revenue Manager, Contracting Manager...). No "Managing Director", "Sales", "Ticketing".',
    'Agency roles (Owner / MD, Reservations, Sales, Accounts, Operations, Ticketing) or a free value.',
    'Mails and statements go by role (accounts gets invoices, reservations gets vouchers).',
    'Rohit Deshmukh (Managing Director) had to be saved as "Owner".',
    'Low', 'Agent > Contacts > Add Contact > Role'],
  ['Markup', 'Agent-specific markup / commission on the agent',
    'No markup or commission field on the agent; selling price comes only from Price Rules (with no rule, sell = cost, margin 0).',
    'Show which Price Rules apply to this agent (and a quick "agent markup %" or commission per product) on the agent.',
    'Sales users set and check an agency\'s rate level from the agent screen.',
    'Reservation 000833: Bastakiya Courtyard sold to Blue Lagoon at cost (USD 411.71, margin 0.00).',
    'Medium', 'Agent > Access or Financials'],
];

// fields the Agent screens have today (23 Dec 2026, build v1.0.2)
const today = [
  ['Add Agent', 'Agent name*, Email*, Exchange type*, Country*, State, City, Nationality, Account manager*, Status (Approved / On hold / Blocked), Sales channel (B2B, fixed), Default currency*, Credit (+ credit limit), Payment due* (days after / before invoice / arrival, day of month) + Days, Portal access'],
  ['Overview', 'Same as Add without currency / credit; Account manager and Sales channel read-only'],
  ['Contacts', 'Contacts (Name*, Role*, Designation, Department, Email*, Phone, Mobile, Fax, Primary contact), Primary address (3 lines, postal code, country, state, city, phone, email, fax), Correspondence address (or Same as primary)'],
  ['Financials', 'Currencies (payment terms + days per currency, default star, bank accounts per currency, active), one Credit line (allow, limit in default currency, note), Credit Requests, Ledger (wallet / credit), Record Settlement, Ledger Adjustment, Add Top-up, VAT number + certificate copy, Default tax'],
  ['Access', 'Products (25 product types), Products & suppliers (own inventory / API suppliers), Portal access (Allow sign-in, Login ID, Password), Login on behalf (up to 5 agents, who, role, end date, reason), Agency users / Sub-agents approvals, Markets, Allotment markets, Portal menus (13), Portal users'],
  ['Other', 'On-behalf activity (done for / by this agent), History per tab, Agents list Audit History, Credit Requests'],
];

const wb = new ExcelJS.Workbook();
const head = (ws, cols) => {
  ws.columns = cols.map(([h, w]) => ({ header: h, width: w }));
  const r = ws.getRow(1); r.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
  r.alignment = { vertical: 'middle', wrapText: true }; r.height = 24;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
};
const body = ws => ws.eachRow((row, i) => { if (i > 1) row.eachCell({ includeEmpty: true }, c => {
  c.font = { ...FONT, ...(c.font?.bold ? { bold: true } : {}) }; c.alignment = { vertical: 'top', wrapText: true };
  c.border = { bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } } }; }); });

const m = wb.addWorksheet('Missing fields');
head(m, [['#', 5], ['Area', 13], ['Missing field', 30], ['Today in the system', 42], ['What it should do', 46], ['Why a DMC needs it', 42], ['Seen in the 23 Dec test', 46], ['Suggested priority', 11], ['Where to add it', 30]]);
missing.forEach((r, i) => m.addRow([i + 1, ...r]));
const pc = { High: 'FFF8CBAD', Medium: 'FFFFE699', Low: 'FFE2EFDA' };
body(m);
for (let i = 2; i <= missing.length + 1; i++) {
  m.getCell(i, 3).font = { ...FONT, bold: true };
  const c = m.getCell(i, 8); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pc[c.value] } };
}
const n = missing.length + 1;
m.addRow([]);
const count = p => missing.filter(r => r[6] === p).length;
for (const [label, f, res] of [['Missing fields', `COUNTA(C2:C${n})`, missing.length], ['High priority', `COUNTIF(H2:H${n},"High")`, count('High')],
  ['Medium priority', `COUNTIF(H2:H${n},"Medium")`, count('Medium')], ['Low priority', `COUNTIF(H2:H${n},"Low")`, count('Low')]]) {
  const r = m.addRow(['', '', label, { formula: f, result: res }]);
  r.getCell(3).font = { ...FONT, bold: true }; r.getCell(4).font = FONT; r.getCell(4).alignment = { horizontal: 'left' };
}
const note = m.addRow(['', '', 'Note: found in the Agent module validation on DMC, 23 Dec 2026 (agent AG-00832 Blue Lagoon Travels, reservation 000833, invoice INV-2026-00036). "Suggested priority" is the tester\'s suggestion, not agreed with the owner. Not raised in Jira.']);
note.getCell(3).font = { ...FONT, italic: true, color: { argb: 'FF595959' } };
m.mergeCells(note.number, 3, note.number, 7); note.height = 30; note.getCell(3).alignment = { wrapText: true, vertical: 'top' };
m.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

const t = wb.addWorksheet('Agent fields today');
head(t, [['#', 5], ['Section', 18], ['Fields on the Agent screens today', 110]]);
today.forEach((r, i) => t.addRow([i + 1, ...r]));
body(t);
for (let i = 2; i <= today.length + 1; i++) t.getCell(i, 2).font = { ...FONT, bold: true };

await wb.xlsx.writeFile(OUT);
console.log('written', OUT, missing.length, 'missing fields');
