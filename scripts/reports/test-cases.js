/*
 * Builds the module-wise TEST CASE document from the automated Playwright suite:
 *   reports/Test-Cases/ERP-Test-Cases.xlsx  ->  "Summary" sheet + one sheet per module
 * Each row = one test case: ID, sub-module / screen, test case (what is checked = expected behaviour), type, priority,
 * automated test (file:line), known bug, last result (latest run report in full-run/*.json).
 *   node scripts/reports/test-cases.js
 */
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'reports', 'Test-Cases', 'ERP-Test-Cases.xlsx');

// ---------- 1. all tests (list only, nothing runs) ----------
const list = JSON.parse(execSync('npx playwright test --list --reporter=json', { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const tests = [];
// the root lists one suite per FILE; below that every suite is a test.describe (screen / feature)
const walk = (s, trail, isRoot = false) => {
  for (const x of s.suites ?? []) walk(x, isRoot ? [] : [...trail, x.title]);
  for (const sp of s.specs ?? []) for (const t of sp.tests)
    if (t.projectName !== 'setup') tests.push({ project: t.projectName, file: sp.file.replace(/\\/g, '/'), line: sp.line, trail: trail.filter(Boolean), title: sp.title, tags: sp.tags ?? [] });
};
walk(list, [], true);

// ---------- 2. last result per test (oldest report first, newest wins) ----------
const reports = fs.readdirSync(path.join(ROOT, 'full-run')).filter(f => f.endsWith('.json'))
  .map(f => ({ f, t: fs.statSync(path.join(ROOT, 'full-run', f)).mtimeMs })).sort((a, b) => a.t - b.t);
const last = new Map();
const key = (file, title) => `${path.basename(file)}|${title}`;
for (const { f, t } of reports) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(ROOT, 'full-run', f), 'utf8')); } catch { continue; }
  const day = new Date(t).toISOString().slice(0, 10);
  const w = s => { for (const x of s.suites ?? []) w(x); for (const sp of s.specs ?? []) for (const te of sp.tests) {
    const r = te.results?.at(-1); if (!r) continue;
    const v = { status: r.status, expected: te.expectedStatus, day, note: (te.annotations ?? []).find(a => a.type === 'fail')?.description ?? '' };
    last.set(key(sp.file, sp.title), v);
    last.set(`title|${sp.title}`, v);              // fallback when a spec file was moved / renamed (e.g. tests/system)
  } };
  w(j);
}
const resultOf = r => {
  if (!r) return 'Not run yet';
  if (r.status === 'skipped') return 'Skipped';
  if (r.expected === 'failed') return r.status === 'passed' ? 'Passed (known bug fixed?)' : 'Known bug reproduced';
  return r.status === 'passed' ? 'Passed' : r.status === 'timedOut' ? 'Failed (timeout)' : 'Failed';
};

// ---------- 3. columns ----------
const MODULE = { login: 'Login', core: 'Core', system: 'System', supplier: 'Supplier', agent: 'Agent (B2B)', contracts: 'Contracts', package: 'Package', quotes: 'Quotes',
  reservation: 'Reservation', crm: 'CRM', insights: 'Insights', 'portal-cms': 'Portal CMS', e2e: 'E2E Journeys', consistency: 'Cross-module Consistency' };
const typeOf = f => /bug-evidence/.test(f) ? 'Bug evidence' : /cleanup/.test(f) ? 'Test-data cleanup' : /crud|data-flow|actions/.test(f) ? 'Data flow (add / edit / deactivate)'
  : /rules|business/.test(f) ? 'Business rule' : /e2e|booking-flow/.test(f) ? 'End-to-end journey' : /sales/.test(f) ? 'Price / sales check'
  : /login/.test(f) ? 'Login' : /consistency/.test(f) ? 'Cross-module consistency' : /-ui|master-ui|ui\.spec|readonly|special|screens|groups/.test(f) ? 'Screen / UI check' : 'Functional';
const prioOf = (t, type) => t.tags.includes('@smoke') || /@smoke/.test(t.title) ? 'High (smoke)'
  : /Data flow|Business rule|End-to-end|Price/.test(type) ? 'High' : type === 'Bug evidence' || type === 'Test-data cleanup' ? 'n/a' : 'Medium';
const subOf = t => (t.trail[0] ?? path.basename(t.file).replace(/\.spec\.ts$|\.ts$/, '')).replace(/ screen$/, '').replace(/: end-to-end data flow$/, ' (data flow)');
const idOf = t => t.title.match(/^(TC-[A-Z0-9]+(?:-[A-Za-z0-9]+)*|BUG-\d+)/)?.[1] ?? '';
const textOf = t => t.title.replace(/^(TC-[A-Z0-9]+(?:-[A-Za-z0-9]+)*|BUG-\d+)\s*:?\s*/, '').replace(/\s*@smoke\b/, '').trim();

const rows = tests.map(t => {
  const type = typeOf(t.file), r = last.get(key(t.file, t.title)) ?? last.get(`title|${t.title}`);
  // modules whose runs were never saved as a JSON report (agent run log has no summary; e2e / consistency not saved)
  const noReport = ['agent', 'e2e', 'consistency'].includes(t.project);
  return { module: MODULE[t.project] ?? t.project, id: idOf(t), sub: subOf(t), text: textOf(t), type, prio: prioOf(t, type),
    automated: `${t.file}:${t.line}`, bug: (r?.note.match(/BUG-\d+/g) ?? []).join(', ') || (type === 'Bug evidence' ? idOf(t) : ''),
    result: r ? resultOf(r) : noReport ? 'No saved result' : 'Not run yet', day: r?.day ?? '' };
});
// number the cases that have no TC id in their title (module prefix + running number)
const seq = {};
for (const r of rows) if (!r.id) { const p = r.module.replace(/[^A-Z]/g, '').slice(0, 4) || 'TC'; seq[p] = (seq[p] ?? 0) + 1; r.id = `TC-${p}-A${String(seq[p]).padStart(3, '0')}`; }

// ---------- 4. workbook ----------
(async () => {
  const wb = new ExcelJS.Workbook(); wb.creator = 'QA Automation (Playwright)'; wb.created = new Date();
  const HEAD = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }, alignment: { vertical: 'middle', wrapText: true } };
  const COLOR = { 'Passed': 'FFC6EFCE', 'Known bug reproduced': 'FFFFEB9C', 'Passed (known bug fixed?)': 'FFDDEBF7', 'Failed': 'FFFFC7CE', 'Failed (timeout)': 'FFFFC7CE', 'Skipped': 'FFEDEDED', 'Not run yet': 'FFF2F2F2', 'No saved result': 'FFF2F2F2' };
  const order = Object.values(MODULE);

  // Summary
  const sum = wb.addWorksheet('Summary', { views: [{ state: 'frozen', ySplit: 4 }] });
  sum.getCell('A1').value = 'ERP Test Cases - module wise'; sum.getCell('A1').font = { bold: true, size: 16 };
  sum.getCell('A2').value = `Stage https://erp.nexgenpilot.com · ${rows.length} test cases (all automated with Playwright) · generated ${new Date().toISOString().slice(0, 10)} · bugs are tracked in Jira project KAN`;
  const cols = ['Module', 'Test cases', 'Passed', 'Known bug reproduced', 'Known bug fixed?', 'Failed', 'Skipped', 'Not run yet / no saved result', 'Last run'];
  sum.getRow(4).values = cols; sum.getRow(4).eachCell(c => Object.assign(c, HEAD));
  sum.columns = [{ width: 28 }, { width: 12 }, { width: 10 }, { width: 20 }, { width: 16 }, { width: 10 }, { width: 10 }, { width: 13 }, { width: 13 }];
  let rIdx = 5;
  for (const m of order) {
    const rs = rows.filter(r => r.module === m); if (!rs.length) continue;
    const n = s => rs.filter(r => r.result === s).length;
    sum.getRow(rIdx++).values = [m, rs.length, n('Passed'), n('Known bug reproduced'), n('Passed (known bug fixed?)'), n('Failed') + n('Failed (timeout)'), n('Skipped'), n('Not run yet') + n('No saved result'),
      rs.map(r => r.day).filter(Boolean).sort().at(-1) ?? ''];
  }
  const tot = sum.getRow(rIdx); tot.values = ['Total', { formula: `SUM(B5:B${rIdx - 1})` }, { formula: `SUM(C5:C${rIdx - 1})` }, { formula: `SUM(D5:D${rIdx - 1})` }, { formula: `SUM(E5:E${rIdx - 1})` },
    { formula: `SUM(F5:F${rIdx - 1})` }, { formula: `SUM(G5:G${rIdx - 1})` }, { formula: `SUM(H5:H${rIdx - 1})` }, '']; tot.font = { bold: true };
  sum.getCell(`A${rIdx + 2}`).value = 'Result meaning: Passed = works as agreed · Known bug reproduced = the bug in the "Known bug" column still happens · Known bug fixed? = a known-bug check passed, verify and close the bug · Not run yet = new or renamed check, runs on the next execution.';

  // one sheet per module
  for (const m of order) {
    const rs = rows.filter(r => r.module === m); if (!rs.length) continue;
    const ws = wb.addWorksheet(m.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = [
      { header: 'TC ID', key: 'id', width: 26 }, { header: 'Sub-module / screen', key: 'sub', width: 26 }, { header: 'Test case (what is checked = expected behaviour)', key: 'text', width: 80 },
      { header: 'Type', key: 'type', width: 22 }, { header: 'Priority', key: 'prio', width: 12 }, { header: 'Known bug', key: 'bug', width: 14 },
      { header: 'Last result', key: 'result', width: 22 }, { header: 'Last run', key: 'day', width: 11 }, { header: 'Automated test (file:line)', key: 'automated', width: 44 }];
    ws.getRow(1).eachCell(c => Object.assign(c, HEAD)); ws.getRow(1).height = 30;
    for (const r of rs.sort((a, b) => a.sub.localeCompare(b.sub) || a.id.localeCompare(b.id, undefined, { numeric: true }))) {
      const row = ws.addRow(r); row.alignment = { vertical: 'top', wrapText: true };
      row.getCell('result').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR[r.result] ?? 'FFFFFFFF' } };
    }
    ws.autoFilter = { from: 'A1', to: `I${rs.length + 1}` };
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await wb.xlsx.writeFile(OUT);
  console.log(`Written ${OUT}: ${rows.length} test cases`);
  for (const m of order) { const rs = rows.filter(r => r.module === m); if (rs.length) console.log(`  ${m.padEnd(26)} ${String(rs.length).padStart(5)}  passed ${rs.filter(r => r.result === 'Passed').length}, known bug ${rs.filter(r => r.result === 'Known bug reproduced').length}, failed ${rs.filter(r => /^Failed/.test(r.result)).length}, not run ${rs.filter(r => r.result === 'Not run yet').length}`); }
})();
