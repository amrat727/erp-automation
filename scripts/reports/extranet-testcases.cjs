// Builds reports/Extranet/Extranet-Test-Cases.xlsx from reports/Extranet/cases.txt
// Line format: Priority(H/M/L)|Type|Test case|Steps / data|Expected result|Result|Bug
// Run: node scripts/reports/extranet-testcases.cjs
const fs = require('fs'), X = require('exceljs');
const D = 'reports/Extranet/';
const RUN = '20-12-2026';
const RESULTS = ['Passed', 'Failed', 'Blocked', 'Not run'];
const PRI = { H: 'High', M: 'Medium', L: 'Low' };

let area = ''; const n = {}, cases = [];
for (const l of fs.readFileSync(D + 'cases.txt', 'utf8').split(/\r?\n/)) {
  if (!l.trim()) continue;
  if (l[0] === '#') { area = l.slice(2); continue; }
  const p = l.split('|'); if (p.length !== 7) throw Error('bad line: ' + l);
  if (!PRI[p[0]] || !RESULTS.includes(p[5])) throw Error('bad priority/result: ' + l);
  const k = area.split(' ')[0].padStart(2, '0'); n[k] = (n[k] || 0) + 1;
  cases.push({ id: `EXT-${k}-${String(n[k]).padStart(2, '0')}`, area: area.replace(/^\d+ /, ''), p });
}

const bugs = [
  ['PEXT-1', 'Highest', 'Contracts screen: contract record and Add contract never open - "contract service is unavailable" (502)', 'Open'],
  ['PEXT-14', 'Highest', 'Allotments screen: Add allotment and allotment records never open - "allotment service is unavailable" (502)', 'Open'],
  ['PEXT-15', 'Highest', 'Promotions screen: Add promotion and promotion records never open - "promotion service is unavailable" (502)', 'Open'],
  ['PEXT-2', 'High', 'Profile > Inclusions / Exclusions show pages of junk text (lorem ipsum + novel text with swear words)', 'Open'],
  ['KAN-323', 'Low', 'Reservation hotel line priced with a promotion keeps Contract ID and Promotion ID empty (res 000459, Early Bird 15%)', 'Open'],
  ['PEXT-3', 'Medium', 'My profile > Location shows Country "Not provided" although ERP has United Arab Emirates', 'Open'],
  ['PEXT-4', 'Low', 'Browser tab title is the same on every screen (screen name missing)', 'Open'],
  ['PEXT-5', 'Low', 'Company login page /t/DMC shows placeholder logo image of the characters "标识" (= "logo")', 'Open'],
  ['PEXT-16', 'High', 'Invoice API accepts any currency (USD, INR, XYZ) and an invoice with no date (saved 0001-01-01)', 'Open'],
  ['PEXT-17', 'Medium', 'Invoice upload: non-PDF file renamed .pdf is stored as the invoice document', 'Open'],
  ['PEXT-18', 'Low', 'Change request API accepts a section / field that does not exist', 'Open'],
  ['PEXT-19', 'Low', 'Extranet API answers with X-Powered-By: ASP.NET', 'Open'],
  ['PEXT-13', 'High', 'No lockout or delay after repeated wrong passwords (10 wrong, then correct signs in)', 'Open'],
  ['PEXT-12', 'High', 'Changing the portal password in ERP does not end sessions signed in with the old password', 'Open'],
  ['PEXT-11', 'Medium', 'Service set to On Request in ERP never reaches the supplier portal (Awaiting confirmation stays 0)', 'Open'],
  ['PEXT-10', 'High', 'Blocked supplier can still sign in and keeps full access (session not ended, invoices accepted)', 'Open'],
  ['PEXT-6', 'High', 'Scan invoice (OCR) fills in made-up data (other invoice no., INR amounts) not in the file - even for a non-PDF file', 'Open'],
  ['PEXT-7', 'High', 'Same booking can be invoiced twice; amount different from booking cost accepted - no warning in portal or ERP', 'Open'],
  ['PEXT-8', 'Medium', 'Request a change accepts invalid phone ("abc") and email ("oryx@@reservations")', 'Open'],
  ['PEXT-9', 'Low', '"2 adults, 1 children" and service name shown twice on bookings / redemption', 'Open'],
  ['KAN-325', 'High', 'Book Activity: traveller names typed in the booking form are not saved (0 of N named); portal shows reservation name as guest', 'Open'],
  ['KAN-326', 'Medium', 'Switching supplier Portal login off erases the portal password and all module / rights settings', 'Open'],
  ['KAN-324', 'Medium', 'Reservation > Add product > Activity search starts with 2 adults / 0 children although the reservation has a child', 'Open'],
];

(async () => {
  const w = new X.Workbook();
  const add = (name, head, widths, rows) => {
    const s = w.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    s.addRow(head); rows.forEach(r => s.addRow(r));
    widths.forEach((x, i) => { s.getColumn(i + 1).width = x; });
    s.eachRow((r, i) => r.eachCell(c => {
      c.alignment = { wrapText: true, vertical: 'top' };
      if (i === 1) { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } }; }
    }));
    s.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: head.length } };
    return s;
  };
  const areas = [...new Set(cases.map(c => c.area))];
  const cnt = f => cases.filter(f).length;
  const row = (label, f) => [label, cnt(f), cnt(c => f(c) && c.p[0] === 'H'), ...RESULTS.map(r => cnt(c => f(c) && c.p[5] === r))];
  add('Summary', ['Area', 'Test cases', 'High', 'Passed', 'Failed', 'Blocked', 'Not run'], [30, 12, 8, 10, 10, 10, 10], [
    ...areas.map(a => row(a, c => c.area === a)),
    row('Total', () => true),
    [],
    ['Run on ' + RUN + ' as W Abu Dhabi - Yas Island (AUH-001), company DMC, READ ONLY. Cases that need saving use a test supplier (Arabian Oryx 548), never a real supplier.'],
    ['Blocked = cannot be checked until PEXT-1 is fixed.'],
  ]);
  const colour = { Passed: 'FFC6EFCE', Failed: 'FFFFC7CE', Blocked: 'FFFFEB9C' };
  const s = add('Test cases', ['TC ID', 'Area', 'Test case', 'Steps / data', 'Expected result', 'Type', 'Priority', 'Result', 'Run date', 'Bug'],
    [11, 18, 34, 58, 58, 13, 9, 11, 11, 10],
    cases.map(c => [c.id, c.area, c.p[2], c.p[3], c.p[4], c.p[1], PRI[c.p[0]], c.p[5], c.p[5] === 'Not run' ? '' : RUN, c.p[6]]));
  for (let i = 2; i <= cases.length + 1; i++) {
    const cell = s.getCell('H' + i);
    cell.dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + RESULTS.join(',') + '"'] };
    if (colour[cell.value]) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colour[cell.value] } };
  }
  add('Bugs', ['Key', 'Priority', 'Summary', 'Status on ' + RUN], [10, 10, 90, 16], bugs);
  await w.xlsx.writeFile(D + 'Extranet-Test-Cases.xlsx');
  console.log('cases', cases.length, '|', areas.map(a => a + ' ' + cnt(c => c.area === a)).join(', '),
    '|', RESULTS.map(r => r + ' ' + cnt(c => c.p[5] === r)).join(', '));
})();
