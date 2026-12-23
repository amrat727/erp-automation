// Builds reports/Contract-Validation/Contract-Missing-Fields-23Dec2026.xlsx: fields a contracting user needs on product / contract screens that are not there
// (23 Dec validation: Al Wasl Desert Adventures 602, products 228/229, contracts 232-235). Not raised in Jira (missing fields go to the user as a list).
//   node scripts/contract-validation/build-missing-fields.mjs
import ExcelJS from 'exceljs';

const OUT = 'reports/Contract-Validation/Contract-Missing-Fields-23Dec2026.xlsx';
const FONT = { name: 'Arial', size: 10 };

// [area, missing field, today in the system, what it should do, why a DMC needs it, seen in the test, priority, where]
const missing = [
  ['Activity product', 'Duration and start / pick-up time',
    'Product has name, city, service on/by, max capacity, age policy, description, remarks, policies, notes. No duration, no start time.',
    'Duration (hours), start time or pick-up window (e.g. 14:30-15:00), drop-off time; shown on search, voucher and Operations.',
    'Guests and drivers need the pick-up time; Operations plans vehicles by it. A desert safari is 15:00-21:30 - today only in free text.',
    'Evening Desert Safari with BBQ Dinner (Al Wasl): pick-up time could only go into the description.',
    'High', 'Supplier > Products > (activity)'],
  ['Activity product', 'Pick-up zones / areas covered (and areas with a surcharge)',
    'Activities have no landmarks or zones (transfers now have "Landmarks served").',
    'Areas included in the price (Downtown, Marina...), areas with a supplement, and "no pick-up" (meet at location).',
    'Safari and city-tour prices include pick-up only from some areas; Sharjah / Abu Dhabi pick-ups cost extra.',
    'Al Wasl safari pick-up "Dubai hotels" written in the description.',
    'Medium', 'Supplier > Products > (activity)'],
  ['Activity product', 'Minimum guests to operate / minimum age per activity',
    'Max capacity and age bands only.',
    'Minimum pax to operate (else cancel / pay single supplement), minimum age (e.g. dune bashing not under 3, quad bike 16+).',
    'Safety rules and private tours priced from 2 guests; sales must not sell what the supplier will refuse.',
    'Desert safari: dune bashing restrictions (pregnant, under 3) only in Policies text.',
    'Medium', 'Supplier > Products > (activity)'],
  ['Transfer product', 'Vehicle type, model and luggage allowance',
    'Transfer has Max capacity only; vehicle shows as "Vehicle (18/20)" in the route grid.',
    'Vehicle type (Sedan / SUV / Van / Coach), model ("Toyota Camry or similar"), seats, large + small bags.',
    'Agents choose the vehicle by luggage; 3 guests with 4 big bags need an SUV, not a sedan.',
    'Private Transfer Dubai - Sedan: model and bags typed in the description.',
    'High', 'Supplier > Products > Private Transfer'],
  ['Transfer product', 'Free waiting time and meeting point',
    'Not on product or contract (only Inclusion text).',
    'Free waiting minutes (airport / hotel), extra waiting charge per hour, meeting point text for the voucher.',
    'Flight delays: drivers wait 60 min at DXB free, then charge; the voucher must tell the guest where to meet.',
    'Put "60 minutes free waiting" in the contract Inclusion.',
    'Medium', 'Contract > Notes / Product'],
  ['Contract', 'Supplier reference / signed date / signed by',
    'Contract file upload, code, name, remarks. No date signed or signatory.',
    'Supplier\'s own contract reference, date signed, signed by (supplier) and approved by (DMC).',
    'Audits and disputes need to know which signed version is loaded.',
    'Contracts 232-234 have no place for the signed date.',
    'Low', 'Contract > Contract details'],
  ['Contract', 'Release / cut-off days for activities and transfers (not only "Book before")',
    'Book before (days) only; allotment has release days for hotels.',
    'Separate "stop selling X days before" and "amend / cancel free until" per contract (cancellation bands cover only the charge).',
    'Suppliers ask for the final name list 24 h before; Operations need the cut-off on screen.',
    'Al Wasl: book before 1 day; no amendment cut-off.',
    'Low', 'Contract > Contract details'],
  ['Copy / roll over', 'Contract code in the Copy or roll over dialog',
    'Dialog has Years to shift, Price uplift %, Name of the copy. Copy gets no code (raised as KAN-459).',
    'Code field, pre-filled with the year moved on (AWDS-2027 -> AWDS-2028).',
    'Codes are used to find contracts and on supplier statements.',
    'Al Wasl Evening Desert Safari 2028: code empty.',
    'Low', 'Contract > Copy or roll over'],
];

// fields the Contract screens have today (23 Dec 2026, build v1.0.2)
const today = [
  ['Activity product', 'Product name*, City*, Landmarks served (transfers), Service on*, Service by*, Max capacity*, Pinned, Sell to agents (B2B) + display name, Sell to travellers (B2C) + display name, Ad-hoc bookings, Sell as, Redeemable, Car with driver (transfers), Sub services, Group pricing bands, Age policy (infant / child / adult), Description, Images, Remarks, Policies, Notes'],
  ['Contract details', 'Product / Transfer*, Contract name*, Active, Code, Rate basis* (transfers), Rate for / Base plan*, Markets*, Currency*, Priority, Valid from / to*, Sell from / to*, Book before (+ unit), Tax inclusive / exclusive, VAT %, Tourism fee (hotels)'],
  ['Rates', 'Pax bands or By pax type: from / to dates, valid days, pax from / to, adult / child / infant cost; hotels: seasons, room category, occupancy, board, cost, stay'],
  ['Route prices (transfers)', 'Transfer product, Season (add / edit / remove), Vehicle tab, landmark-to-landmark grid (cost per vehicle), Copy grid from season'],
  ['Group rates (hotels)', 'Group from (rooms), group rate rows, Copy Normal Rates, Add Group Rate'],
  ['Cancellation policy', 'Service from / to, No-show, Days before service, Charge (percentage / amount / nights), Value, Remarks'],
  ['Notes and terms', 'Inclusion, Remarks, Contract file upload, Terms and conditions (rich text)'],
  ['List / actions', 'Approve, Back to draft, Copy or roll over (years, uplift %, name), Share, Active switch, column filters, Columns, Audit History'],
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
const note = m.addRow(['', '', 'Note: found in the Contracts module validation on DMC, 23 Dec 2026 (supplier DXB-195 Al Wasl Desert Adventures LLC, safari product 228, transfer product 229, contracts 232-235). "Suggested priority" is the tester\'s suggestion, not agreed with the owner. Not raised in Jira.']);
note.getCell(3).font = { ...FONT, italic: true, color: { argb: 'FF595959' } };
m.mergeCells(note.number, 3, note.number, 7); note.height = 30; note.getCell(3).alignment = { wrapText: true, vertical: 'top' };
m.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

const t = wb.addWorksheet('Contract fields today');
head(t, [['#', 5], ['Section', 18], ['Fields on the product / contract screens today', 110]]);
today.forEach((r, i) => t.addRow([i + 1, ...r]));
body(t);
for (let i = 2; i <= today.length + 1; i++) t.getCell(i, 2).font = { ...FONT, bold: true };

await wb.xlsx.writeFile(OUT);
console.log('written', OUT, missing.length, 'missing fields');
