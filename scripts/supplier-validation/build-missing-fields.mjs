// Builds reports/Supplier-Validation/Supplier-Missing-Fields-23Dec2026.xlsx:
// fields a contracting / accounts user needs on the Supplier screens that are not there (23 Dec validation, supplier DXB-195 Al Wasl Desert Adventures LLC),
// plus the fields the Supplier screens have today. Not raised in Jira (user's instruction: missing fields go to the user as a list).
//   node scripts/supplier-validation/build-missing-fields.mjs
import ExcelJS from 'exceljs';

const OUT = 'reports/Supplier-Validation/Supplier-Missing-Fields-23Dec2026.xlsx';
const FONT = { name: 'Arial', size: 10 };

// [area, missing field, today in the system, what it should do, why a DMC needs it, seen in the test, priority, where]
const missing = [
  ['Licences', 'Trade licence and tourism (DET / DTCM) licence number with expiry date',
    'Only one "VAT" number; documents are 4 fixed types (fire safety, health and safety, factsheet, other compliance) with no number and no expiry.',
    'Trade licence no. + expiry, tourism / tour-operator licence no. + expiry and issuing authority, each with a copy and a reminder before expiry.',
    'A Dubai DMC may only contract licensed tour operators and desert-safari camps; an expired licence means the supplier must not be sold.',
    'Al Wasl Desert Adventures (desert safari camp operator) - nowhere to record its licences.',
    'High', 'Supplier > Overview > Documents'],
  ['Documents', 'Expiry date on every supplier document (fire / health certificates, insurance)',
    'Documents show only "x of 4 uploaded" and "Verified"; no dates.',
    'Issue and expiry date per document, list of documents expiring in the next 30 days, warning on the supplier and in contracting.',
    'Safety certificates and insurance are renewed yearly; selling a camp with an expired fire certificate is a liability.',
    'Supplier 548 shows "Verified" certificates with no date.',
    'High', 'Supplier > Overview > Documents'],
  ['Insurance', 'Public liability insurance: insurer, policy number, cover amount, expiry',
    'Not on the supplier (only free text in a factsheet PDF).',
    'Insurer, policy no., cover amount and currency, expiry, certificate copy.',
    'Activity and transport suppliers must carry liability cover; DMCs check it before contracting.',
    'Desert safari and dhow cruise supplier - no insurance details possible.',
    'Medium', 'Supplier > Overview or Financials'],
  ['Contacts', '24-hour emergency / duty number and WhatsApp',
    'Office phone on Overview and phone / mobile / fax per contact.',
    'A separate 24/7 duty number (shown on vouchers and run-sheets) and a WhatsApp number per contact.',
    'Operations call the supplier\'s duty line at night (late pick-ups, no-shows); most UAE suppliers work on WhatsApp.',
    'Voucher for 000833 prints no supplier phone at all (KAN-415).',
    'High', 'Supplier > Overview / Contacts'],
  ['Contacts', 'Reservations desk working hours and booking cut-off time',
    'Only free text in Internal notes.',
    'Working days and hours of the reservations desk, and the latest time a booking for the next day is accepted.',
    'Bookings sent after the cut-off are not confirmed; staff need to see it before promising a service.',
    'Had to write "Reservations work every day from 08:00 to 22:00" into notes / description.',
    'Medium', 'Supplier > Overview'],
  ['Financial', 'Our account number at the supplier (customer reference)',
    'Not available.',
    'The reference / account number the supplier uses for the DMC, printed on LPOs and payments.',
    'Suppliers match payments and LPOs to the DMC by their own customer code.',
    'LPO 000833 carries only the booking number.',
    'Low', 'Supplier > Financials'],
  ['Financial', 'Credit limit the supplier gives the DMC',
    'Payment terms and advance per currency only.',
    'Credit limit per currency with a warning in Payables / reservations when outstanding cost passes it.',
    'Camps and hotels stop confirming when the DMC goes over the credit they allow.',
    'Bastakiya: AED 420 open + advances; no way to see how much credit the hotel allows.',
    'Medium', 'Supplier > Financials > Currencies'],
  ['Financial', 'Supplier commission % (net vs commissionable rates)',
    'Account "4200 Supplier Commission Income" exists, but no commission field on the supplier.',
    'Default commission % or "net rates" per supplier / currency, used when rates are commissionable.',
    'Many activity suppliers pay 10-20% commission on published rates instead of giving net rates.',
    'Nothing to set for Al Wasl (safari operators often work on commission).',
    'Medium', 'Supplier > Financials'],
  ['Agreement', 'Supplier agreement: signed date, validity, signed copy',
    'Contracts exist per product; nothing at supplier level.',
    'Agreement start / end date, signed copy and renewal reminder (separate from rate contracts).',
    'General terms (liability, payment, cancellation) are signed once per supplier and renewed yearly.',
    'Internal notes used: "Rates renewed every October".',
    'Low', 'Supplier > Overview > Documents'],
  ['Rating', 'Supplier category / preferred flag and service rating',
    'Not available.',
    'Preferred / standard / do-not-use flag and an internal rating, shown in Product Search and reservations.',
    'Reservations staff should push preferred suppliers and avoid ones with complaints.',
    'No way to mark Al Wasl as preferred.',
    'Low', 'Supplier > Overview'],
];

// fields the Supplier screens have today (23 Dec 2026, build v1.0.2)
const today = [
  ['Add Supplier', 'Name*, City*, Status (Approved / On hold / Blocked), Default currency*, Branch, Department, Payment due* (days after / before invoice / arrival, day of month) + Days*, Advance type (% / fixed), Advance, Advance due (days), Cost account, Products offered (25 types)'],
  ['Overview', 'Status, Code (auto), Name*, Legal name, External code, Part of a chain, Website, Email, Phone, Sales channel, Ad-hoc bookings, Integration code, Products offered, Location (country, state, city*, street, landmarks, latitude, longitude, nearest airport + km, rail station + km, city centre km, nearby accommodation), Inclusions / exclusions, Internal notes, Documents (fire safety, health and safety, factsheet, other compliance), Supplier portal (login, password, 6 modules, 6 rights)'],
  ['Contacts', 'Contacts (Name*, Role* fixed list of 10, Designation, Department, Email*, Phone, Mobile, Fax, Primary contact), Primary address (3 lines, postal code, country, state, city, phone, email, fax), Correspondence address (or Same as primary)'],
  ['Configuration', 'Service coverage (service cities), Available addons, Extras (per product type: currency, sale from / to, rate for)'],
  ['Financials', 'Currencies (payment due, advance, branch / department, cost account, default star, remove), bank accounts per currency, VAT number + copy, Default tax, Stock, Supplier pays a brochure fee (type, fee, billed)'],
  ['Content', 'Publish online, Description per language (rich text), Images (upload, primary, captions), Property and rooms, Dining and recreation, Location and attractions, Policies and instructions, Fees and renovation (each section on / off + text)'],
  ['Other', 'Products per type (+ contract, allotment, promotions, rate check), History per tab, Suppliers list Audit History'],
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
const note = m.addRow(['', '', 'Note: found in the Supplier module validation on DMC, 23 Dec 2026 (supplier DXB-195 Al Wasl Desert Adventures LLC, Bastakiya 547 bookings, invoices and payments). "Suggested priority" is the tester\'s suggestion, not agreed with the owner. Not raised in Jira.']);
note.getCell(3).font = { ...FONT, italic: true, color: { argb: 'FF595959' } };
m.mergeCells(note.number, 3, note.number, 7); note.height = 30; note.getCell(3).alignment = { wrapText: true, vertical: 'top' };
m.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

const t = wb.addWorksheet('Supplier fields today');
head(t, [['#', 5], ['Section', 18], ['Fields on the Supplier screens today', 110]]);
today.forEach((r, i) => t.addRow([i + 1, ...r]));
body(t);
for (let i = 2; i <= today.length + 1; i++) t.getCell(i, 2).font = { ...FONT, bold: true };

await wb.xlsx.writeFile(OUT);
console.log('written', OUT, missing.length, 'missing fields');
