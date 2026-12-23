// Builds reports/Operations/Operations-BRD-Test-Cases.xlsx from cases.txt + questions.json.
// Run: node scripts/reports/operations-testcases.cjs <text of the BRD>   (stops if a BRD requirement has no test case)
const fs = require('fs'), X = require('exceljs');
const D = 'reports/Operations/';
const brd = fs.readFileSync(process.argv[2], 'latin1');
const reqs = [...new Set(brd.match(/\b(RS|RA|RD|TA|EQ|BU)-\d\d\b/g))];
for (let i = 1; i <= 16; i++) reqs.push('AC-' + String(i).padStart(2, '0'));

let area = ''; const n = {}, cases = [];
for (const l of fs.readFileSync(D + 'cases.txt', 'utf8').split(/\r?\n/)) {
  if (!l.trim()) continue;
  if (l[0] === '#') { area = l.slice(2); continue; }
  const p = l.split('|'); if (p.length !== 6) throw Error('bad line: ' + l);
  const k = area.split(' ')[0].padStart(2, '0'); n[k] = (n[k] || 0) + 1;
  cases.push({ id: `OPS-${k}-${String(n[k]).padStart(2, '0')}`, area: area.replace(/^\d+ /, ''), p });
}
const miss = reqs.filter(r => !cases.some(c => c.p[0] === r));
const odd = [...new Set(cases.map(c => c.p[0]))].filter(r => r !== 'NFR' && !reqs.includes(r));
if (miss.length || odd.length) throw Error(`not covered: ${miss} / unknown: ${odd}`);

const NL = 'Module not live';
const base = [
  ['OPS-B01', 'Field catalog has 19 fixed fields', 'Passed', ''],
  ['OPS-B02', 'Time Slot is Morning / Afternoon', 'Failed', 'Live values: Morning, Afternoon, Evening, Full Day. The BRD text is wrong (Q13); not an ERP bug'],
  ['OPS-B03', 'Vehicle category is Sedan, SUV, Van, Bus, Coach', 'Passed', ''],
  ['OPS-B04', 'City Operates and Languages read a master list', 'Passed', ''],
  ['OPS-B05', 'Types are only Personnel or Asset', 'Passed', ''],
  ['OPS-B06', 'Mappings link one person to one asset, with primary flag', 'Passed', 'Checked on the 5 existing mappings. Saving a person-to-person link was not tried, because it could create a record'],
  ['OPS-B07', 'Seven service statuses in the BRD order', 'Passed', ''],
  ['OPS-B08', 'Service line has the fields the BRD lists', 'Passed', 'Reservation 000691'],
  ['OPS-B09', 'City and supplier can be found for the backfill', 'Passed', 'Only the contracted lines of 000691 were checked'],
  ['OPS-B10', 'Active vehicles have a Passenger Capacity', 'Passed', 'Failed at first: Nissan Patrol - Dubai T 55810, a record made by our own API tests, had no data. Corrected on 17 Dec'],
  ['OPS-S01', 'Operations menu is not there yet', 'Passed', NL],
  ['OPS-S02', 'No Operations endpoints in the API yet', 'Passed', NL],
  ['OPS-S03', 'No contact, hours or expiry fields yet', 'Passed', NL],
  ['OPS-S04', 'No duty sheet or resource templates yet', 'Passed', NL],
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
  const cnt = (f) => cases.filter(f).length;
  add('Summary', ['Area', 'Test cases', 'High', 'Medium', 'Run', 'Status'], [34, 12, 10, 10, 10, 60], [
    ...areas.map(a => [a, cnt(c => c.area === a), cnt(c => c.area === a && c.p[1] === 'H'), cnt(c => c.area === a && c.p[1] === 'M'), 0, 'Waiting: not built in the ERP on 17 Dec 2026']),
    ['Total BRD cases', cases.length, cnt(c => c.p[1] === 'H'), cnt(c => c.p[1] === 'M'), 0, `All ${reqs.length} BRD ids (${reqs.length - 16} requirements + 16 acceptance) have at least one case`],
    ['Baseline (what exists today)', base.length, '', '', base.length, `${base.filter(b => b[2] === 'Passed').length} passed, ${base.filter(b => b[2] === 'Failed').length} failed - see sheet "Baseline results"`],
  ]);
  const s = add('Test cases', ['TC ID', 'BRD ID', 'Area', 'Test case', 'Steps / data', 'Expected result', 'Type', 'Priority', 'Result', 'Run date', 'Bug'],
    [12, 9, 20, 34, 58, 58, 15, 10, 20, 12, 12],
    cases.map(c => [c.id, c.p[0], c.area, c.p[3], c.p[4], c.p[5], c.p[2], c.p[1] === 'H' ? 'High' : 'Medium', 'Waiting - not built', '', '']));
  for (let i = 2; i <= cases.length + 1; i++) s.getCell('I' + i).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Waiting - not built,Passed,Failed,Blocked,Skipped"'] };
  add('Baseline results', ['Test', 'What was checked', 'Result', 'Note', 'Date'], [12, 52, 12, 80, 12], base.map(b => [...b, '17-12-2026']));
  add('Questions for BRD owner', ['No.', 'Importance', 'BRD part', 'What I found', 'Question', 'Answer'], [7, 12, 24, 70, 60, 40], JSON.parse(fs.readFileSync(D + 'questions.json', 'utf8')));
  await w.xlsx.writeFile(D + 'Operations-BRD-Test-Cases.xlsx');
  console.log('cases', cases.length, '| BRD ids', reqs.length, '|', areas.map(a => a + ' ' + cnt(c => c.area === a)).join(', '));
})();
