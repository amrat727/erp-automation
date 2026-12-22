// Results workbook: reports/Accounts-Validation/Accounts-Validation-23Dec2026.xlsx
import ExcelJS from 'exceljs'; import fs from 'fs';
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const C = rd('scratch/acct22/compare.json'), SC = rd('scratch/acct22/screen-compare.json'), OURS = rd('scratch/acct22/ours.json');
const BUGS = rd('reports/Accounts-Validation/bugs-23dec.json').bugs; const MAP = fs.existsSync('reports/Accounts-Validation/jira-map.json') ? rd('reports/Accounts-Validation/jira-map.json').bugs : {};
const wb = new ExcelJS.Workbook(); wb.creator = 'ERP automation';
const head = (ws, cols) => { ws.columns = cols.map(([h, w]) => ({ header: h, width: w })); const r = ws.getRow(1); r.font = { bold: true, color: { argb: 'FFFFFFFF' } }; r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } }; ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } }; };
const mark = (cell, ok) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ok ? 'FFE2F0D9' : 'FFF8CBAD' } }; };
// Summary
const S = wb.addWorksheet('Summary'); head(S, [['Report', 28], ['GL rebuild checks', 18], ['Rebuild differences', 20], ['Values checked on screen / Excel / PDF', 34], ['Not on screen', 14], ['Not in Excel', 13], ['Not in PDF', 12], ['Result', 60]]);
const names = [...new Set([...Object.keys(C), ...Object.keys(SC)])];
for (const n of names) { const c = C[n] || C[Object.keys(C).find(k => k.startsWith(n))] || []; const s = SC[n]?.rows?.filter(r => r.api != null) || [];
  const d = c.filter(r => !r.ok); const ns = s.filter(r => r.screen === 'NOT FOUND').length, nx = s.filter(r => r.excel === 'NOT FOUND').length, np = s.filter(r => r.pdf === 'NOT FOUND').length;
  const res = d.length + ns + nx + np === 0 ? 'All values match' : d.map(x => x.item).join('; ').slice(0, 300);
  const row = S.addRow([n, c.length, d.length, s.length, ns, nx, np, res]); mark(row.getCell(8), d.length + ns + nx + np === 0); }
// Our documents
const O = wb.addWorksheet('Our documents'); head(O, [['Event', 8], ['What', 46], ['Journal', 16], ['Date', 12], ['Accountant entry (expected)', 52], ['Posted by system (actual)', 52], ['Match', 8], ['Note', 60]]);
for (const r of OURS) { const row = O.addRow([r.ev, r.what, r.journal, r.date, r.expected, r.actual, r.match, r.note]); mark(row.getCell(7), r.match === 'YES'); }
// One tab per report: rebuild vs API, then screen/excel/pdf
for (const n of names) {
  const ws = wb.addWorksheet(n.replace(/[\\/*?:[\]]/g, '').slice(0, 31)); head(ws, [['Check', 58], ['Expected (rebuilt from journals)', 22], ['Report API', 16], ['Difference', 12], ['OK', 6], ['Note', 50]]);
  for (const r of (C[n] || C[Object.keys(C).find(k => k.startsWith(n))] || [])) { const row = ws.addRow([r.item, r.expected, r.api, r.diff, r.ok ? 'YES' : 'NO', r.note]); mark(row.getCell(5), r.ok); [2, 3, 4].forEach(i => row.getCell(i).numFmt = '#,##0.00'); }
  const s = SC[n]; if (s?.rows) { ws.addRow([]); const h = ws.addRow(['Value (from report API)', 'API value', 'On screen', 'In Excel', 'In PDF', `Screen range: ${s.range || ''}`]); h.font = { bold: true };
    for (const r of s.rows.filter(r => r.api != null)) { const row = ws.addRow([r.item, r.api, r.screen, r.excel, r.pdf]); row.getCell(2).numFmt = '#,##0.00'; [3, 4, 5].forEach(i => mark(row.getCell(i), r[['', '', '', 'screen', 'excel', 'pdf'][i]] !== 'NOT FOUND')); } }
}
// Bugs
const B = wb.addWorksheet('Bugs'); head(B, [['Id', 8], ['Jira', 10], ['Priority', 9], ['Summary', 110]]);
for (const b of BUGS) B.addRow([b.id, MAP[b.id]?.key || '', b.priority, b.summary]);
// Setup + missing
const U = wb.addWorksheet('Setup changes'); head(U, [['What was empty', 40], ['What I set (23 Dec 2026)', 110]]);
[['Realization modes', 'ENBD-AED-TT, ENBD-AED-CHQ (1110), ENBD-USD-TT (1120), PC-DXB (1010) - all "Both"'], ['Recon account', '"Emirates NBD current - AED", IBAN AE07 0260 0010 1523 4567 801, GL 1110, charges 6500'], ['Agent Wallet vs GL', 'Deposit 2200, receipts bank 1110, adjustment 4900, go-live 23 Dec 2026 (opening balances NOT posted)'], ['Service Accounts', 'Accommodation 5100/4100; Car rental + Transfers 5110/4110; Excursions, Cruise, Restaurant 5120/4120; Visa 5130/4130; Package revenue 4140; Flight + Insurance left empty (no accounts in the chart)'], ['Agent 819 product access', 'Hotel switched on for Horizon Global Travels Pvt Ltd'], ['Recurring journal #8', 'Office rent Al Fahidi 12,500 monthly from 01 Jan 2027 - Paused'], ['Bank reconciliation', 'Statement 1, Emirates NBD current - AED, 23 Dec 2026, AED 33,568.50 (our 9 lines), Finished']].forEach(r => U.addRow(r));
const M = wb.addWorksheet('Missing features'); head(M, [['#', 5], ['Area', 18], ['Missing', 100], ['Why', 70]]);
for (const l of fs.readFileSync('reports/Accounts-Validation/MISSING-FEATURES.md', 'utf8').split('\n').filter(l => /^\| \d+/.test(l))) { const c = l.split('|').slice(1, -1).map(x => x.trim().replace(/\*\*/g, '')); M.addRow([+c[0], c[1], c[2], c[3]]); }
const F = 'reports/Accounts-Validation/Accounts-Validation-23Dec2026.xlsx'; await wb.xlsx.writeFile(F); console.log('written', F);
