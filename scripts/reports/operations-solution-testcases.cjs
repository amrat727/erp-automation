// Builds reports/Operations/Operations-Solution-Test-Cases.xlsx from reports/Operations/solution-cases.txt
// (test cases written from the "Pilot Operations - solution document" of 21 Dec 2026 and the live screens of 22 Dec).
// Line format in solution-cases.txt:  Level|Type|Priority|Title|Steps / data|Expected result|Doc ref
//   Level = Basic / Advanced / Edge     Priority = H / M / L     "# <n> <Area>" starts an area.
// Results (optional): reports/Operations/solution-results.json  { "<TC id>": ["Passed|Failed|Blocked|Not run", "note", "bug"] }
// Gaps (optional):    reports/Operations/solution-gaps.json      [[no, area, what is missing, why it matters]]
// Run: node scripts/reports/operations-solution-testcases.cjs
const fs = require('fs'), X = require('exceljs');
const D = 'reports/Operations/';
// Optional: RESULTS=<json> OUT=<xlsx> build a second workbook from other results (used for the detailed local copy)
const RES = process.env.RESULTS || D + 'solution-results.json', OUT = process.env.OUT || D + 'Operations-Solution-Test-Cases.xlsx';
const LEVELS = ['Basic', 'Advanced', 'Edge'];
const PRI = { H: 'High', M: 'Medium', L: 'Low' };

let area = '', areaNo = ''; const n = {}, cases = [];
for (const l of fs.readFileSync(D + 'solution-cases.txt', 'utf8').split(/\r?\n/)) {
  if (!l.trim()) continue;
  if (l[0] === '#') { const m = l.match(/^#\s*(\d+)\s+(.+)$/); areaNo = m[1].padStart(2, '0'); area = m[2].trim(); continue; }
  const p = l.split('|').map(s => s.trim());
  if (p.length !== 7) throw Error('bad line (needs 7 parts): ' + l);
  if (!LEVELS.includes(p[0])) throw Error('bad level: ' + l);
  if (!PRI[p[2]]) throw Error('bad priority: ' + l);
  n[areaNo] = (n[areaNo] || 0) + 1;
  cases.push({ id: `OPS-${areaNo}-${String(n[areaNo]).padStart(3, '0')}`, area, level: p[0], type: p[1], pri: PRI[p[2]], title: p[3], steps: p[4], expected: p[5], ref: p[6] });
}
const results = fs.existsSync(RES) ? JSON.parse(fs.readFileSync(RES, 'utf8')) : {};
const gaps = fs.existsSync(D + 'solution-gaps.json') ? JSON.parse(fs.readFileSync(D + 'solution-gaps.json', 'utf8')) : [];
const unknown = Object.keys(results).filter(k => !cases.some(c => c.id === k));
if (unknown.length) throw Error('results for unknown test ids: ' + unknown);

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
  const res = c => (results[c.id] || ['Not run'])[0];
  const cnt = f => cases.filter(f).length;
  add('Summary', ['Area', 'Test cases', 'Basic', 'Advanced', 'Edge', 'High', 'Passed', 'Failed', 'Blocked', 'Not run'], [36, 11, 9, 10, 9, 9, 9, 9, 9, 9], [
    ...areas.map(a => { const f = c => c.area === a; return [a, cnt(f), ...LEVELS.map(l => cnt(c => f(c) && c.level === l)), cnt(c => f(c) && c.pri === 'High'), ...['Passed', 'Failed', 'Blocked', 'Not run'].map(r => cnt(c => f(c) && res(c) === r))]; }),
    ['Total', cases.length, ...LEVELS.map(l => cnt(c => c.level === l)), cnt(c => c.pri === 'High'), ...['Passed', 'Failed', 'Blocked', 'Not run'].map(r => cnt(c => res(c) === r))],
  ]);
  const s = add('Test cases', ['TC ID', 'Area', 'Level', 'Type', 'Priority', 'Test case', 'Steps / data', 'Expected result', 'Doc ref', 'Result', 'Note', 'Bug'],
    [13, 22, 10, 14, 9, 36, 60, 60, 16, 11, 40, 12],
    cases.map(c => { const r = results[c.id] || ['Not run', '', '']; return [c.id, c.area, c.level, c.type, c.pri, c.title, c.steps, c.expected, c.ref, r[0], r[1] || '', r[2] || '']; }));
  for (let i = 2; i <= cases.length + 1; i++) s.getCell('J' + i).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Not run,Passed,Failed,Blocked,Skipped"'] };
  if (gaps.length) add('Not in the document', ['No.', 'Area', 'What the document does not cover', 'Why it should be considered'], [6, 22, 70, 70], gaps);
  await w.xlsx.writeFile(OUT);
  console.log('cases', cases.length, '|', LEVELS.map(l => l + ' ' + cnt(c => c.level === l)).join(', '), '|', areas.length, 'areas');
  console.log(areas.map(a => a + ' ' + cnt(c => c.area === a)).join(' | '));
})();
