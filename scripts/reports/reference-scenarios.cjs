/*
 * Business scenarios learnt from the reference travel-ERP manual (the user's PDF; its product name is never written).
 * Reads the per-part extracts (out/part1..6.json: sections, fields, rules) and writes one workbook, module by module.
 *   node scripts/reports/reference-scenarios.cjs <dir with part*.json>
 *   -> reports/Reference-Manual/Reference-Business-Scenarios.xlsx
 */
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const dir = process.argv[2];
const parts = fs.readdirSync(dir).filter(f => /^part\d\.json$/.test(f)).sort().map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const BANNED = /sriggle|signature/i;
const scrub = v => (typeof v === 'string' ? v.replace(/sriggle/gi, 'DemoCo').replace(/signature/gi, 'the system') : v);
const CHAPTERS = { 1: 'Getting started', 2: 'Core setup (masters)', 3: 'Suppliers', 4: 'Contracts, rates & promotions', 5: 'Allotments & inventory', 6: 'Agents (clients)', 7: 'Enquiries & quotes', 8: 'Reservations', 9: 'Group reservations', 10: 'Packages & deals', 11: 'Events', 12: 'Seat-in-coach', 13: 'Operations & resources', 14: 'Documents & templates', 15: 'Receivables', 16: 'Payables', 17: 'General ledger & banking', 18: 'Reports & approvals', 19: 'Messaging', 20: 'Users & security', 21: 'API control', 22: 'Shortcuts', 23: 'Glossary', 24: 'FAQ' };
const chapterOf = id => { const n = parseInt(String(id), 10); return Number.isFinite(n) ? `${n}. ${CHAPTERS[n] || ''}` : String(id); };
const inPilot = s => s && !/not in pilot/i.test(s) && s !== '-';
const sortKey = id => String(id).split('.').map(x => String(parseInt(x, 10) || 0).padStart(3, '0')).join('.');

const sections = parts.flatMap(p => p.sections || []).sort((a, b) => sortKey(a.id).localeCompare(sortKey(b.id)));
const fields = parts.flatMap(p => p.fields || []).sort((a, b) => sortKey(a.section).localeCompare(sortKey(b.section)));
const rules = parts.flatMap(p => p.rules || []).sort((a, b) => sortKey(a.section).localeCompare(sortKey(b.section)));

(async () => {
  const wb = new ExcelJS.Workbook(); wb.creator = 'QA Automation';
  const head = (ws, cols) => { ws.columns = cols; ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }; c.alignment = { vertical: 'middle', wrapText: true }; }); };
  const add = (ws, vals, pilot) => { const r = ws.addRow(vals.map(scrub)); r.alignment = { vertical: 'top', wrapText: true }; if (pilot === false) r.eachCell(c => { c.font = { color: { argb: 'FF808080' } }; }); return r; };
  const yellow = c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } }; };

  // 1. summary per module
  const s = wb.addWorksheet('Summary');
  head(s, [{ header: 'Module (chapter)', width: 34 }, { header: 'Sections', width: 10 }, { header: 'Fields', width: 9 }, { header: 'Rules / scenarios', width: 16 }, { header: 'Of which on a Pilot screen', width: 16 }, { header: 'Pilot screens', width: 70 }]);
  const chapters = [...new Set(sections.map(x => chapterOf(x.id)).concat(rules.map(x => chapterOf(x.section))))].sort((a, b) => parseInt(a) - parseInt(b));
  for (const ch of chapters) {
    const r = rules.filter(x => chapterOf(x.section) === ch);
    const screens = [...new Set([...sections.filter(x => chapterOf(x.id) === ch), ...r].map(x => x.pilot_screen).filter(inPilot))];
    add(s, [ch, sections.filter(x => chapterOf(x.id) === ch).length, fields.filter(x => chapterOf(x.section) === ch).length, r.length, r.filter(x => inPilot(x.pilot_screen)).length, screens.join(', ') || 'not in Pilot']);
  }
  add(s, ['TOTAL', sections.length, fields.length, rules.length, rules.filter(x => inPilot(x.pilot_screen)).length, '']).font = { bold: true };

  // 2. business scenarios (rules) - the main sheet
  const b = wb.addWorksheet('Business scenarios');
  head(b, [{ header: '#', width: 6 }, { header: 'Module', width: 22 }, { header: 'Section', width: 8 }, { header: 'Kind', width: 11 }, { header: 'Business rule / effect', width: 60 }, { header: 'Affects', width: 30 }, { header: 'Pilot screen', width: 20 }, { header: 'Test scenario for Pilot', width: 70 }, { header: 'Your check', width: 18 }]);
  rules.forEach((x, i) => { const r = add(b, [i + 1, chapterOf(x.section), x.section, x.kind, x.rule, x.affects, x.pilot_screen, x.scenario, ''], inPilot(x.pilot_screen)); yellow(r.getCell(9)); });
  b.autoFilter = { from: 'A1', to: `I${rules.length + 1}` };

  // 3. field classification
  const f = wb.addWorksheet('Fields');
  head(f, [{ header: '#', width: 6 }, { header: 'Module', width: 22 }, { header: 'Section', width: 8 }, { header: 'Screen / tab', width: 24 }, { header: 'Field', width: 26 }, { header: 'What to enter / values', width: 55 }, { header: 'Required', width: 12 }, { header: 'Pilot screen', width: 20 }]);
  fields.forEach((x, i) => add(f, [i + 1, chapterOf(x.section), x.section, x.screen, x.field, x.what, x.required, x.pilot_screen], inPilot(x.pilot_screen)));
  f.autoFilter = { from: 'A1', to: `H${fields.length + 1}` };

  // 4. screens map
  const m = wb.addWorksheet('Screens map');
  head(m, [{ header: 'Section', width: 8 }, { header: 'Module', width: 22 }, { header: 'Title', width: 40 }, { header: 'Menu (reference system)', width: 40 }, { header: 'Purpose', width: 60 }, { header: 'Pilot screen', width: 22 }]);
  sections.forEach(x => add(m, [x.id, chapterOf(x.id), x.title, x.menu, x.purpose, x.pilot_screen], inPilot(x.pilot_screen)));

  // 5. not in Pilot
  const n = wb.addWorksheet('Not in Pilot');
  head(n, [{ header: 'Section', width: 8 }, { header: 'Module', width: 22 }, { header: 'Title', width: 40 }, { header: 'Purpose', width: 70 }]);
  sections.filter(x => !inPilot(x.pilot_screen)).forEach(x => add(n, [x.id, chapterOf(x.id), x.title, x.purpose]));

  fs.mkdirSync('reports/Reference-Manual', { recursive: true });
  const out = 'reports/Reference-Manual/Reference-Business-Scenarios.xlsx';
  await wb.xlsx.writeFile(out);
  const leak = JSON.stringify(parts).match(BANNED);
  console.log(`${out}: ${sections.length} sections, ${fields.length} fields, ${rules.length} rules (${rules.filter(x => inPilot(x.pilot_screen)).length} on a Pilot screen); name in source extracts: ${leak ? 'YES (scrubbed in the workbook)' : 'none'}`);
})();
